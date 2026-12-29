import {chromium} from 'playwright-core'
import {monitorFrames,distribution as stats} from './probe.mjs'
import {preview} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'

const output=process.env.SHOTS||'test-results/performance'
const seconds=Number(process.env.SECONDS_PER_VIEW||60)
const repaint=process.env.REPAINT==='1'
const views=process.argv.slice(2)
assert.ok(Number.isFinite(seconds)&&seconds>0)
assert.ok(views.every(v=>['shot0','shot2','shot12','shot13','shot14','hotdry','soup'].includes(v)))
assert.ok(!repaint||views.length&&views.every(v=>v.startsWith('shot')))
const server=await preview({build:{outDir:process.env.PREVIEW_DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage',...(process.env.GPU?[]:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]})
try{
  await mkdir(output,{recursive:true})
  const errors=[]
  const page=await browser.newPage({viewport:{width:Number(process.env.WIDTH||960),height:Number(process.env.HEIGHT||640)},reducedMotion:'no-preference'})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-1000));errors.push(m.text())}})
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('requestfailed',r=>errors.push(r.failure().errorText))
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.status())})
  page.setDefaultTimeout(180000)
  const synchronized=process.env.PROFILE==='1'
  await page.addInitScript(monitorFrames,synchronized)
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'})
  await page.waitForSelector('[data-ready]')
  assert.equal(await page.locator('#app').getAttribute('data-ready'),'true',errors.join('\n'))
  const results=await page.evaluate(()=>{
    const stage=document.getElementById('stage')
    const gl=stage.querySelector('.world-canvas').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    return {firstSubmitted:framesRendered[0].ms+framesRendered[0].submit,
      renderer:stage.dataset.renderer,device:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'unavailable',
      hdr:stage.dataset.hdr,width:innerWidth,height:innerHeight,views:{}}
  })
  results.synchronized=synchronized
  results.repaint=repaint
  results.browser=browser.version()
  console.log(results)
  for(const id of views.length?views:['shot2','hotdry','soup']){
    await page.evaluate(({id,repaint})=>{
      window.reselectShot?.disconnect()
      const click=selector=>document.querySelector(selector).click()
      const mode=document.getElementById('stage').dataset.mode
      if(id.startsWith('shot')){
        if(mode!=='cinema'){
          click('button[data-mode=cinema]')
          click('[data-action=watch]')
        }
        const selector='[data-shot="'+id.slice(4)+'"]'
        click(selector)
        // Selecting the exact same frame invalidates the fixed backdrop.
        // Compare full renders at identical camera poses across builds.
        if(repaint){
          window.reselectShot=new MutationObserver(()=>click(selector))
          window.reselectShot.observe(document.getElementById('stage'),{attributeFilter:['data-frame']})
        }
      }else{
        if(mode!=='explore')click('button[data-mode=explore]')
        if(id==='hotdry')click('[data-trail=city]')
        else{
          click('[data-action=guide]')
          click('[data-tab=districts]')
          click('[data-district=soup]')
        }
      }
      framesRendered.length=0
    },{id,repaint})
    await page.waitForFunction(s=>framesRendered.length>=7&&framesRendered.at(-1).ms-framesRendered[2].ms>=s*1000,seconds,{timeout:seconds*1000+240000})
    if(id.startsWith('shot'))assert.equal(await page.locator('[data-shot="'+id.slice(4)+'"]').getAttribute('aria-current'),'true')
    else assert.equal(await page.locator('.life-hud').getAttribute('data-nearby'),id)
    const recorded=await page.evaluate(()=>framesRendered)
    const frames=recorded.slice(2)
    const intervals=frames.slice(1).map((f,i)=>f.ms-frames[i].ms)
    const summary={samples:intervals.length,intervalMs:stats(intervals),submitMs:stats(frames.map(f=>f.submit)),calls:stats(frames.map(f=>f.calls)),triangles:stats(frames.map(f=>f.triangles))}
    const passes={}
    for(const name of ['shadow','mirror','scene','post']){
      const samples=recorded.map(f=>f.passes[name]).filter(Boolean)
      if(samples.length)passes[name]={count:samples.length,calls:stats(samples.map(p=>p.calls)),triangles:stats(samples.map(p=>p.triangles)),
        ...(synchronized?{ms:stats(samples.map(p=>p.ms))}:{})}
    }
    results.views[id]={summary,passes,frames,warmup:recorded.slice(0,2)}
    console.log(id,JSON.stringify(passes))
    console.log(id,summary)
    await page.screenshot({path:output+'/'+id+'.png'})
    assert.deepEqual(errors,[])
    await writeFile(output+'/timing.json',JSON.stringify(results,null,2))
  }
  console.log('PASS performance sampling, zero console/page/HTTP/network errors')
}finally{
  await browser.close()
  server.httpServer.close()
}
