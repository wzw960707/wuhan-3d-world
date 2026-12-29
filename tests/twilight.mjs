// Observe the actual day/night cycle. A queued frame can be held after a
// target minute is shown, but no test writes to the simulation clock.
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {preview} from 'vite'

const out=process.env.SHOTS||'test-results/twilight'
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
let browser
try{
  await mkdir(out,{recursive:true})
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  const page=await browser.newPage({viewport:{width:960,height:640},reducedMotion:'reduce'})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.status())})
  page.on('requestfailed',r=>errors.push(r.failure().errorText))
  page.setDefaultTimeout(240000)
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window),held=[]
    let at=null
    window.resumeUntil=minute=>{
      at=minute
      window.reached=null
      for(const fn of held.splice(0))window.requestAnimationFrame(fn)
    }
    window.requestAnimationFrame=fn=>raf(ms=>{
      if(window.reached){
        held.push(fn)
        return
      }
      fn(ms)
      if(at!==null){
        const stamp=document.getElementById('clock').textContent
        const [h,m]=stamp.split(':').map(Number)
        if(h*60+m>=at)window.reached=stamp
      }
    })
  })
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'})
  await page.waitForSelector('[data-ready=true]')
  await page.keyboard.press('h')
  const minutes=[17*60+32,17*60+45,17*60+51,17*60+59,18*60+23,19*60+19]
  const samples=[]
  for(const minute of minutes){
    await page.evaluate(({minute,start})=>{
      window.resumeUntil(minute)
      if(start)document.querySelector('button[data-time=cycle]').click()
    },{minute,start:!samples.length})
    const stamp=await page.waitForFunction(()=>window.reached,null,{polling:100}).then(h=>h.jsonValue())
    const [h,m]=stamp.split(':').map(Number)
    assert.ok(h*60+m>=minute&&h*60+m<=minute+1,stamp)
    const file='crane-'+stamp.replace(':','')+'.png'
    const png=await page.screenshot({path:out+'/'+file})
    const stats=await page.evaluate(async encoded=>{
      const img=new Image()
      img.src='data:image/png;base64,'+encoded
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=img.width;canvas.height=img.height
      const c=canvas.getContext('2d')
      c.drawImage(img,0,0)
      const {data}=c.getImageData(0,0,img.width,Math.floor(img.height*.23))
      let luma=0,bright=0,sq=0
      for(let i=0;i<data.length;i+=4){
        const y=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
        luma+=y;sq+=y*y
        if(y>=245)bright++
      }
      const mean=luma*4/data.length
      return {mean,contrast:Math.sqrt(sq*4/data.length-mean*mean),bright}
    },png.toString('base64'))
    samples.push({stamp,file,...stats})
    assert.deepEqual(errors,[])
    assert.equal(await page.locator('#failure').isVisible(),false)
    assert.ok(stats.mean>1&&stats.contrast>1,stamp+' empty sky')
  }
  await writeFile(out+'/twilight.json',JSON.stringify({browser:browser.version(),samples,errors},null,2))
  console.table(samples)
  assert.ok(samples[0].mean>samples.at(-1).mean+20,'sky failed to darken')
  console.log('PASS twilight, zero console/page/HTTP/network errors')
}finally{
  await browser?.close()
  server.httpServer.close()
}
