// Hold the camera on a shot and interleave the real UI switches. Readback
// at the pass boundaries is intentionally separate from normal playback.
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {monitorFrames,distribution} from './probe.mjs'

const shots=process.argv.length>2?process.argv.slice(2).map(Number):[0,13]
const rounds=Number(process.env.ROUNDS||4)
const output=process.env.SHOTS||'test-results/effects'
const variants=['all','rays','dof','bloom','off']
assert.ok(Number.isInteger(rounds)&&rounds>0)
const server=await preview({build:{outDir:process.env.PREVIEW_DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
let browser
try{
  await mkdir(output,{recursive:true})
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  const page=await browser.newPage({viewport:{width:960,height:640},reducedMotion:'reduce'})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.status())})
  page.on('requestfailed',r=>errors.push(r.failure().errorText))
  page.setDefaultTimeout(180000)
  await page.addInitScript(monitorFrames,true)
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'})
  await page.waitForSelector('[data-ready=true]')
  const results={browser:browser.version(),synchronized:true,views:{}}
  for(const shot of shots){
    const sample=omit=>page.evaluate(async ({omit,shot})=>{
      const stage=document.getElementById('stage')
      const frame=stage.dataset.frame
      for(const b of document.querySelectorAll('[data-effect]')){
        const enabled=omit!=='off'&&b.dataset.effect!==omit
        if((b.getAttribute('aria-pressed')==='true')!==enabled)b.click()
      }
      document.querySelector('[data-shot="'+shot+'"]').click()
      while(stage.dataset.frame===frame)await new Promise(requestAnimationFrame)
      return {omit,...framesRendered.at(-1).passes.post}
    },{shot,omit})
    await sample('all')
    const records=[]
    for(let i=0;i<rounds;i++){
      for(const omit of i%2?[...variants].reverse():variants){
        const row=await sample(omit)
        assert.ok(row.calls>0&&row.ms>0)
        if(omit==='off')assert.equal(row.calls,1)
        assert.deepEqual(errors,[])
        records.push(row)
      }
    }
    const summary=variants.map(omit=>({omit,...distribution(records.filter(r=>r.omit===omit).map(r=>r.ms))}))
    results.views[shot]={summary,records}
    console.log('shot',shot)
    console.table(summary)
    await writeFile(output+'/effects.json',JSON.stringify(results,null,2)+'\n')
  }
  console.log('PASS effects, zero console/page/HTTP/network errors')
}finally{
  await browser?.close()
  server.httpServer.close()
}
