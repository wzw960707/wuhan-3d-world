import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {duration,shots} from '../src/cinema.js'

import {monitorFrames,distribution} from './probe.mjs'

const synchronized=process.env.PROFILE==='1'
const output=process.env.SHOTS||'test-results/playback'
const server=await preview({build:{outDir:process.env.PREVIEW_DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  await mkdir(output,{recursive:true})
  const page=await browser.newPage({viewport:{width:960,height:640},reducedMotion:'no-preference'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>errors.push(r.failure().errorText))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.status())})
  page.setDefaultTimeout(180000)
  await page.addInitScript(monitorFrames,synchronized)
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'})
  await page.waitForSelector('[data-ready=true]')
  const result=await page.evaluate(async duration=>{
    const stage=document.getElementById('stage'),control=document.querySelector('[data-action=watch]')
    const canvas=stage.querySelector('canvas.world-canvas')
    const initialSize=[canvas.width,canvas.height]
    const frames=[],start=performance.now()
    framesRendered.length=0
    control.click()
    const clickMs=performance.now()-start
    const immediate=control.getAttribute('aria-pressed')==='true'
    // Observe completed renders. Never advance the game clock from the test.
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('playback timeout')),duration*1000+150000)
      const observer=new MutationObserver(()=>{
        const ms=performance.now()-start
        const submitted=framesRendered.at(-1)
        frames.push({ms,width:canvas.width,height:canvas.height,calls:submitted.calls,triangles:submitted.triangles,passes:submitted.passes,resources:submitted.resources,shot:Number(document.querySelector('[aria-current=true][data-shot]').dataset.shot)})
        if(control.getAttribute('aria-pressed')==='false'){
          clearTimeout(timeout)
          observer.disconnect()
          resolve({renderer:stage.dataset.renderer,initialSize,clickMs,immediate,elapsed:ms,stamp:document.getElementById('timecode').textContent,frames})
        }
      })
      observer.observe(stage,{attributes:true,attributeFilter:['data-frame']})
    })
  },duration)
  // The animation ends at the moving tier. Check the next settled render
  // independently so it is never counted as an extra film frame.
  await page.waitForFunction(([w,h])=>{
    const canvas=document.querySelector('canvas.world-canvas')
    return canvas.width===w&&canvas.height===h
  },result.initialSize)
  // Run these only after the timed film. Exercise an already cached view,
  // a moving frame, a pause, two rapid clicks and a real lighting change.
  const resume=await page.evaluate(async ()=>{
    const stage=document.getElementById('stage'),canvas=stage.querySelector('canvas.world-canvas')
    const play='[data-action=watch]'
    function next(...selectors){
      return new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('film redraw timeout')),60000)
        const observer=new MutationObserver(()=>{
          observer.disconnect()
          clearTimeout(timeout)
          const {passes}=framesRendered.at(-1)
          resolve({size:[canvas.width,canvas.height],playing:document.querySelector(play).getAttribute('aria-pressed')==='true',
            shadow:!!passes.shadow,mirror:!!passes.mirror,triangles:passes.scene.triangles})
        })
        observer.observe(stage,{attributeFilter:['data-frame']})
        for(const selector of selectors)document.querySelector(selector).click()
      })
    }
    const reset=await next('[data-shot="0"]')
    await next()
    const still=await next(),start=await next(play),moving=await next()
    const pause=await next(play),twice=await next(play,play)
    const night=await next('[data-time="night"]')
    return {reset,still,start,moving,pause,twice,night}
  })
  const counts=shots.map((_,i)=>result.frames.filter(f=>f.shot===i).length)
  const times=result.frames.slice(1).map((f,i)=>f.ms-result.frames[i].ms).sort((a,b)=>a-b)
  // Include click latency separately from the inter-submission intervals.
  const perShot=shots.map(({place},i)=>{
    const frames=result.frames.filter(f=>f.shot===i)
    const intervals=frames.map(f=>result.frames[result.frames.indexOf(f)+1]?.ms-f.ms).filter(Number.isFinite)
    const passes={}
    for(const name of ['shadow','mirror','scene','post']){
      const samples=frames.map(f=>f.passes[name]).filter(Boolean)
      if(samples.length)passes[name]={count:samples.length,calls:distribution(samples.map(p=>p.calls)),
        triangles:distribution(samples.map(p=>p.triangles)),...(synchronized?{ms:distribution(samples.map(p=>p.ms))}:{})}
    }
    return {name:place.name,frames:frames.length,intervalMs:distribution(intervals),passes}
  })
  const [first,second]=result.frames
  const round=value=>Number(value.toFixed(1))
  const stats={seconds:result.elapsed/1000,frameCount:result.frames.length,counts,
    startup:{clickMs:round(result.clickMs),firstMs:round(first.ms),firstToSecondMs:round(second.ms-first.ms),
      secondMs:round(second.ms),shadow:!!first.passes.shadow,mirror:!!first.passes.mirror,sceneTriangles:first.passes.scene.triangles},
    median:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],
    resolutions:[...new Set(result.frames.map(f=>f.width+'×'+f.height))],
    max:times.at(-1),mirrorFrames:result.frames.filter(f=>f.passes.mirror).length,
    cuts:result.frames.slice(1).flatMap((f,i)=>f.shot===result.frames[i].shot?[]:
      [{to:f.shot,intervalMs:round(f.ms-result.frames[i].ms),nextMs:result.frames[i+2]?round(result.frames[i+2].ms-f.ms):null}])}
  await writeFile(output+'/playback.json',JSON.stringify({stats,resume,synchronized,browser:browser.version(),perShot,result,errors},null,2))
  console.log(stats)
  console.table(perShot.map(({name,frames,intervalMs,passes})=>({name,frames,...intervalMs,
    mirror:passes.mirror?.count||0,shadow:passes.shadow?.count||0,triangles:passes.scene?.triangles.median})))
  assert.equal(result.stamp,'02:38')
  assert.ok(result.immediate,'the play button should acknowledge input inside the click handler')
  assert.equal(stats.cuts.length,shots.length-1)
  assert.ok(first.passes.scene.calls>0&&first.passes.post.calls>0)
  assert.equal(stats.startup.shadow,false,'an unchanged camera should retain the full scene shadow')
  assert.equal(stats.startup.mirror,false,'an unchanged camera should retain its reflection')
  assert.ok(resume.start.playing&&resume.moving.playing&&!resume.pause.playing&&!resume.twice.playing)
  assert.equal(resume.start.shadow||resume.start.mirror,false)
  assert.ok(resume.night.shadow&&resume.night.mirror,'night needs fresh lighting')
  assert.deepEqual(resume.pause.size,result.initialSize)
  if(result.renderer==='software'){
    assert.deepEqual(resume.start.size,result.initialSize)
    assert.ok(resume.moving.size[0]<result.initialSize[0])
    assert.ok(resume.start.triangles<resume.reset.triangles,'a warm start should reuse the still layer')
  }
  assert.ok(stats.seconds>=duration-.1)
  assert.deepEqual(errors,[])
  assert.equal(await page.locator('#failure').isVisible(),false)
  assert.ok(counts.every(n=>n>0),'a shot was skipped')
  console.log('PASS complete playback, zero console/page/HTTP/network errors')
}finally{
  await browser.close()
  server.httpServer.close()
}
