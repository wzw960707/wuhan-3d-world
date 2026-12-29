import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {locations} from '../src/data.js'
import {duration,shots,sampleFilm,startOf} from '../src/cinema.js'
import {Vector3} from 'three'
import {journey,touch,links,corners,breakfastTour,craftTour} from './journey.mjs'

const output=process.env.SHOTS||'test-results'
const scenarios=process.argv.slice(2)
if(scenarios[0]==='full')scenarios.splice(0,1,'start','playing',...shots.map((_,i)=>'shot'+i),
  'night',...locations.map(l=>l.id),'gallery','orbit','day','mist','petals','clear','dof','rays','bloom','dof','rays','bloom',
  'roam','explore','walking','trail-bund','trail-bridge','trail-snake','trail-lake','journey','connections','mobile')
if(!scenarios.length)scenarios.push('start','playing','shot2','night','parrot','customs','lake','optics','day','explore','walking','mobile')
for(let i=0;i<shots.length;i++){
  const a=new Vector3(),b=new Vector3()
  const pose=sampleFilm(startOf(i),a,b)
  assert.equal(pose.index,i)
  assert.ok(a.distanceTo(b)>3)
  for(let j=0;j<40;j++){
    const t=startOf(i)+j/40*shots[i].seconds
    const sample=sampleFilm(t,a,b)
    assert.equal(sample.index,i)
    assert.ok(a.distanceTo(b)>3&&a.y>5&&sample.fov>30)
  }
}
assert.equal(sampleFilm(duration,new Vector3(),new Vector3()).index,shots.length-1)
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})
const errors=[]
const stamp=Date.now()
const log=(...args)=>console.log(((Date.now()-stamp)/1000).toFixed(1)+'s',...args)
const page=await browser.newPage({hasTouch:scenarios.includes('touch')||scenarios.includes('links'),viewport:{width:Number(process.env.WIDTH)||1152,height:Number(process.env.HEIGHT)||720},reducedMotion:'reduce'})
page.setDefaultTimeout(120000)
// Only the close pagoda submits a single mesh above 100k triangles.
// Observe that draw in the main pass, independently of image similarity.
if(scenarios.includes('gallery'))await page.addInitScript(()=>{
  const gl=WebGL2RenderingContext.prototype,draw=gl.drawElements,viewport=gl.viewport
  let main=false
  gl.viewport=function(x,y,w,h){
    main=w===this.drawingBufferWidth&&h===this.drawingBufferHeight
    return viewport.apply(this,arguments)
  }
  gl.drawElements=function(mode,count){
    if(main&&mode===this.TRIANGLES&&count>300000)window.nearTower=true
    return draw.apply(this,arguments)
  }
})
// Hold the *next* animation frame after a requested position is rendered.
// SwiftShader may otherwise travel several stops between polling the HUD and
// copying the compositor surface. No trip clock or wallet writes are made.
if(scenarios.some(s=>s==='journey'||s==='connections'||s==='meals'))await page.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window)
  const held=[]
  let pouring=false,dipping=false,requested=null,bite=null,biteStage=null,handoff=null,opening=false,route=null
  let brushing=false
  window.captureBrush=on=>{brushing=on;window.brushReady=false;window.captureAt(null)}
  window.capturePour=on=>{pouring=on;window.pourReady=false;window.captureAt(null)}
  window.captureDip=on=>{dipping=on;window.dipReady=false;window.captureAt(null)}
  window.captureRoute=on=>{
    route=on?document.querySelector('#map-camera').getAttribute('transform').split('rotate')[0]:null
    window.routeReady=false
    window.captureAt(null)
  }
  window.captureOpening=on=>{opening=on;window.openingReady=false;window.captureAt(null)}
  window.captureExchange=step=>{handoff=step;window.exchangeReady=false;window.captureAt(null)}
  window.captureMeal=(id,step=null)=>{bite=id;biteStage=step;window.mealReady=false;window.captureAt(null)}
  window.captureAt=progress=>{
    requested=progress
    for(const fn of held.splice(0))window.requestAnimationFrame(fn)
  }
  window.requestAnimationFrame=fn=>raf(ms=>{
    if(requested!==null&&document.querySelector('.life-hud')?.dataset.phase==='riding'&&
      document.getElementById('ride-progress').value>=requested){
      held.push(fn)
      return
    }
    if(handoff&&window.exchangeReady){
      held.push(fn)
      return
    }
    if(brushing&&window.brushReady||pouring&&window.pourReady||dipping&&window.dipReady||bite&&window.mealReady){
      held.push(fn)
      return
    }
    const prior=document.getElementById('stage')?.dataset.frame
    if(route&&window.routeReady||opening&&window.openingReady){
      held.push(fn)
      return
    }
    fn(ms)
    if(brushing&&document.querySelector('#life-prompt')?.textContent.includes('刷上卤汁')&&
      document.getElementById('stage')?.dataset.frame!==prior)window.brushReady=true
    if(route&&document.querySelector('.life-hud[data-navigation]')&&
      document.querySelector('#map-camera').getAttribute('transform').split('rotate')[0]!==route)window.routeReady=true
    const target=opening==='alight'?'data-alighting':'data-opening'
    if(opening&&document.querySelector('.life-hud['+target+']')&&document.getElementById('stage')?.dataset.frame!==prior)window.openingReady=true
    if(handoff&&document.querySelector('.life-hud')?.dataset.exchange===handoff&&
      document.getElementById('stage')?.dataset.frame!==prior)window.exchangeReady=true
    if(pouring&&document.querySelector('#life-prompt')?.textContent.includes('茶汤入杯')&&
      document.getElementById('stage')?.dataset.frame!==prior)window.pourReady=true
    if(dipping&&document.querySelector('#life-prompt')?.textContent.includes('蘸进鱼汤')&&
      document.getElementById('stage')?.dataset.frame!==prior)window.dipReady=true
    const hud=document.querySelector('.life-hud')?.dataset
    if(bite&&(biteStage?hud?.bite===biteStage:hud?.snack===bite)&&
      document.getElementById('stage')?.dataset.frame!==prior)window.mealReady=true
  })
})
page.on('console',m=>{
  if(['warning','error'].includes(m.type()))log(m.type(),m.text().slice(-2400))
  if(m.type()==='error')errors.push(m.text())
})
page.once('pageerror',e=>{
  errors.push(e.message)
  log(e.stack)
  void page.close().catch(()=>{})
})
page.on('requestfailed',r=>errors.push(r.failure().errorText+' '+new URL(r.url()).pathname))
page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.status()+' '+new URL(r.url()).pathname)})
const captures=new Map()
const reference=JSON.parse(await readFile(new URL('./regions.json',import.meta.url),'utf8'))
const checked=[]
// Reference values are mean luminance on a 12×8 grid in fixed 960×640
// round-four views. Correlating the pattern tolerates global exposure shifts.
function correlation(a,b){
  const mean=v=>v.reduce((x,y)=>x+y,0)/v.length
  const am=mean(a),bm=mean(b)
  let aa=0,ab=0,bb=0
  for(let i=0;i<a.length;i++){
    const x=a[i]-am,y=b[i]-bm
    aa+=x*x;ab+=x*y;bb+=y*y
  }
  return ab/Math.max(1,Math.sqrt(aa*bb))
}
const crops=new Map(),differences=[]
function compareFrames(before,after,minimum,maximum=255){
  if(!crops.has(before)||!crops.has(after))return
  const a=crops.get(before),b=crops.get(after)
  const difference=a.reduce((sum,x,i)=>sum+Math.abs(x-b[i]),0)/a.length
  differences.push({before,after,meanAbsoluteLuma:Number(difference.toFixed(2))})
  assert.ok(difference>=minimum&&difference<=maximum,before+' / '+after+' central frame delta '+difference)
}
const frame=()=>page.locator('#stage').getAttribute('data-frame')
const after=async n=>page.waitForFunction(prev=>Number(document.querySelector('#stage').dataset.frame)>Number(prev),n)
async function click(selector,render=true){
  const n=await page.locator(selector).evaluate(b=>{
    const value=document.querySelector('#stage').dataset.frame
    b.click()
    return value
  })
  if(render)await after(n)
}
async function snapshot(id){
  const count=(captures.get(id)||0)+1
  captures.set(id,count)
  if(count>1)id+='-'+count
  const png=await page.screenshot({path:output+'/'+id+'.png',timeout:120000})
  // Read the final composited frame. WebGL's back buffer can be discarded
  // before a test gets to it, so direct canvas.readPixels is unreliable.
  const {contrast,crop,detail,regions}=await page.evaluate(async ({data,reference})=>{
    const image=new Image()
    image.src='data:image/png;base64,'+data
    await image.decode()
    const sample=document.createElement('canvas')
    sample.width=96;sample.height=60
    const context=sample.getContext('2d',{willReadFrequently:true})
    context.drawImage(image,0,0,96,60)
    const pixels=context.getImageData(19,15,58,30).data
    let total=0,squares=0
    const crop=[]
    for(let i=0;i<pixels.length;i+=4){
      const y=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
      total+=y;squares+=y*y
      if((i/4)%58>=8&&(i/4)%58<50&&i/4<58*23&&i/4>=58*3)crop.push(Math.round(y))
    }
    const n=pixels.length/4
    // The striped pier canopy can be high-contrast while filling the
    // entire frame. Also measure resolved detail at a standard pixel size.
    sample.width=440;sample.height=204
    context.drawImage(image,image.width*.27,image.height*.30,image.width*.46,image.height*.32,0,0,440,204)
    const area=context.getImageData(0,0,440,204).data
    const luminance=i=>.2126*area[i]+.7152*area[i+1]+.0722*area[i+2]
    let edges=0
    for(let i=440*4;i<area.length;i+=4)edges+=Math.abs(luminance(i)-luminance(i-440*4))
    const regions=[]
    if(image.width===960&&image.height===640)for(const {box} of reference){
      const [x,y,w,h]=box
      sample.width=w;sample.height=h
      context.drawImage(image,x,y,w,h,0,0,w,h)
      const pixels=context.getImageData(0,0,w,h).data
      const blocks=Array(96).fill(0)
      for(let v=0;v<h;v++)for(let u=0;u<w;u++){
        const i=4*(v*w+u)
        blocks[Math.floor(v*8/h)*12+Math.floor(u*12/w)]+=
          (.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])*96/(w*h)
      }
      regions.push(blocks)
    }
    return {regions,contrast:Math.round(Math.sqrt(squares/n-(total/n)**2)),crop,detail:edges/(440*203)}
  },{data:png.toString('base64'),reference:reference[id]||[]})
  for(const [i,blocks] of regions.entries()){
    const {name,luma,minimum}=reference[id][i]
    const score=Number(correlation(luma,blocks).toFixed(3))
    checked.push({id,name,score,minimum})
    log('reference',name,score)
    assert.ok(score>=minimum,name+' image correlation '+score+' < '+minimum)
  }
  if(id==='ferry-step'||id==='ferry-return-step'){
    log('gangway detail',id,detail.toFixed(2))
    assert.ok(detail>1.7,id+' is obscured by the pier canopy')
  }
  crops.set(id,crop)
  assert.ok(contrast>=5,id+' rendered a flat central frame')
  const state=await page.evaluate(()=>{
    const {mode,frame}=document.querySelector('#stage').dataset
    const clipped=[...document.querySelectorAll('.top button,.transport button,.trails button,.life-hud button')].filter(b=>{
      const r=b.getBoundingClientRect()
      return r.width&&(r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)
    }).map(b=>b.textContent||b.title)
    return {mode,frame,clipped}
  })
  log(id,{...state,contrast})
  assert.deepEqual(state.clipped,[])
  assert.equal(await page.locator('#failure').isVisible(),false)
  assert.deepEqual(errors,[])
}
try{
  await mkdir(output,{recursive:true})
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'})
  await page.waitForSelector('[data-ready]')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('#app').getAttribute('data-ready'),'true')
  log('ready',await page.locator('#stage').evaluate(node=>({...node.dataset})))
  assert.equal(await page.locator('button.stop').count(),locations.length)
  assert.equal(await page.locator('.timeline button').count(),shots.length)
  assert.equal(await page.locator('canvas.world-canvas').count(),1)
  for(const id of scenarios){
    if(id==='pier'){
      await click('button[data-mode=explore]')
      await click('[data-action=guide]',false)
      await click('[data-walkto=ferry-zhonghua]',false)
      await page.locator('.life-hud[data-phase=walk][data-nearby=ferry-zhonghua]:not([data-navigation])').waitFor()
      await page.keyboard.press('e')
      await page.locator('.life-hud[data-phase=boarding]').waitFor()
      await after(await frame())
      await snapshot('ferry-boarding')
      await click('[data-action=ride-view]')
      await snapshot('pier-validator')
      await click('[data-action=screen]')
      await snapshot('ferry-preview')
      await page.keyboard.press('2')
      await after(await frame())
      await snapshot('ferry-preview-selected')
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#life-wallet').textContent(),'¥100')
      assert.equal(await page.locator('.life-hud').getAttribute('data-phase'),'walk')
      continue
    }
    if(id==='links'){
      await links({page,after,frame,snapshot,log})
      continue
    }
    if(id==='meals'){
      await breakfastTour({page,click,frame,after,snapshot})
      compareFrames('garnish-duck','brushing-duck',1)
      compareFrames('brushing-duck','glazed-duck',1)
      compareFrames('garnish-cherry','pouring-tea',1)
      compareFrames('pouring-tea','filled-tea',1)
      compareFrames('garnish-soup','dipping-soup',1)
      compareFrames('dipping-soup','dipped-soup',1)
      for(const dish of ['hotdry','noodles','soup','duck','wowo','doupi','cherry','soda']){
        compareFrames('dish-'+dish,'garnish-'+dish,1)
        if(dish==='hotdry'||dish==='noodles')compareFrames('plain-'+dish,'mixed-'+dish,1)
        if(dish==='hotdry'||dish==='soda')compareFrames('garnish-'+dish,'dish-turn-'+dish,3)
        compareFrames('lift-'+dish,'taste-'+dish,3)
        compareFrames('taste-'+dish,'lower-'+dish,1)
      }
      continue
    }
    if(id==='crafts'){
      await craftTour({page,click,frame,after,snapshot})
      for(let i=1;i<=8;i++)compareFrames('stroke-'+i+'-start','stroke-'+i+'-finish',.15)
      compareFrames('craft-hubu-0','craft-jianghan-0',3)
      compareFrames('craft-zhong-0','craft-eastlake-5',3)
      compareFrames('craft-eastlake-5','craft-night',3)
      continue
    }
    if(id==='corners'){
      await corners({page,click,frame,after,snapshot})
      for(const d of ['hubu','liangdao','jianghan','jiqing','zhong','optics','eastlake']){
        compareFrames('sign-'+d,'shops-'+d,.12)
        compareFrames('shops-'+d,'plan-'+d,1)
      }
      for(const [a,b] of [['hubu','liangdao'],['jianghan','zhong'],['jiqing','optics'],['liangdao','eastlake']])
        compareFrames('corner-'+a,'corner-'+b,3)
      for(const d of ['hubu','liangdao','jianghan','jiqing','zhong','optics','eastlake'])compareFrames('corner-'+d,'sign-'+d,3)
      continue
    }
    if(['journey','connections','touch'].includes(id)){
      const task=id==='touch'?touch:journey
      await task({page,snapshot,click,after,frame,log},id==='connections')
      continue
    }else if(id==='gallery'){
      await click('button.stop[data-select=crane]')
      // Use the actual OrbitControls dolly. Reach the same eye position
      // first from outside and then from inside the hysteresis band.
      const place=locations.find(l=>l.id==='crane')
      const arm=new Vector3(...place.eye).sub(new Vector3(...place.focus))
      let length=arm.length()
      const offset=place.focus[1]-14,projected=offset*arm.normalize().y
      for(const [radius,label,near] of [[44.5,'gallery-in',false],[41,'gallery-close',true],
        [44.5,'gallery-out',true],[47,'gallery-wide',false]]){
        const next=Math.sqrt(radius**2-offset**2+projected**2)-projected
        const deltaY=-100*Math.log(next/length)/(.77*Math.log(.95))
        const prior=await page.evaluate(deltaY=>{
          const frame=document.querySelector('#stage').dataset.frame
          window.nearTower=false
          document.querySelector('canvas.world-canvas').dispatchEvent(new WheelEvent('wheel',{deltaY,cancelable:true}))
          return frame
        },deltaY)
        await after(prior)
        assert.equal(await page.evaluate(()=>window.nearTower),near,label)
        await snapshot(label)
        length=next
      }
      compareFrames('gallery-in','gallery-out',0,12)
      continue
    }else if(id==='walking'){
      assert.equal(await page.locator('#stage').getAttribute('data-mode'),'explore')
      const point=()=>page.locator('#map-camera').getAttribute('transform')
      const origin=await point()
      await page.keyboard.down('Shift')
      await page.keyboard.down('w')
      try{
        await page.waitForFunction(value=>document.querySelector('#map-camera').getAttribute('transform')!==value,origin)
      }finally{
        await page.keyboard.up('w')
        await page.keyboard.up('Shift')
      }
      assert.notEqual(await point(),origin)
      await page.keyboard.press('v')
      await after(await frame())
    }else if(id==='playing'){
      await page.locator('[data-action=watch]').click()
      await page.waitForFunction(()=>document.querySelector('[data-action=watch]').getAttribute('aria-pressed')==='true')
      await after(await frame())
      await page.keyboard.press('Space')
      await page.waitForFunction(()=>document.querySelector('[data-action=watch]').getAttribute('aria-pressed')==='false')
      assert.equal(await page.locator('[data-action=watch]').getAttribute('aria-pressed'),'false')
    }else if(id==='mobile'){
      if(await page.locator('#app').evaluate(root=>root.classList.contains('clean')))await page.keyboard.press('h')
      await page.setViewportSize({width:390,height:844})
      if(await page.locator('#stage').getAttribute('data-mode')!=='cinema'){
        await click('button[data-mode=cinema]')
      }
      if(await page.locator('[data-action=watch]').getAttribute('aria-pressed')==='true')await click('[data-action=watch]')
      await click('[data-shot="0"]')
    }else if(id==='clean'){
      await page.keyboard.press('h')
    }else if(id==='settings'){
      await click('.settings-toggle',false)
      assert.equal(await page.locator('#setting-body').isVisible(),true)
    }else if(id==='start'){
      assert.equal(await page.locator('#stage').getAttribute('data-mode'),'cinema')
    }else if(id.startsWith('shot')){
      await click('[data-shot="'+Number(id.slice(4))+'"]')
      assert.equal(await page.locator('#scene-title').textContent(),shots[Number(id.slice(4))].place.name)
    }else if(locations.some(l=>l.id===id)){
      if(await page.locator('#stage').getAttribute('data-mode')!=='tour')await click('button[data-mode=tour]')
      await click('button.stop[data-select="'+id+'"]')
      assert.equal(await page.locator('#landmark-title').textContent(),locations.find(l=>l.id===id).name)
    }else if(id.startsWith('trail-')){
      if(await page.locator('#stage').getAttribute('data-mode')!=='explore')await click('button[data-mode=explore]')
      await click('button[data-trail="'+id.slice(6)+'"]')
    }else{
      await click('button[data-mode="'+id+'"],button[data-effect="'+id+'"],button[data-time="'+id+'"],button[data-weather="'+id+'"]')
    }
    await snapshot(id)
  }
  assert.deepEqual(errors,[])
  for(const pair of [['shot0','shot1'],['shot2','shot3'],['day','mist'],['order','breakfast'],['breakfast','tasting'],
    ['ferry-boarding','ferry'],['ferry-bridge','ferry-deck'],['metro-boarding','metro'],['metro','metro-seat'],
    ['401-ramp','401-bridge'],['401-bridge','401-front'],['mobile-served','mobile-life'],['mobile-life','mobile-platform']])compareFrames(...pair,3)
  for(const shot of ['ferry-deck','401-front','metro-seat'])compareFrames(shot,shot+'-look',3)
  compareFrames('start','shot0',0,38)
  compareFrames('mobile-order-320','mobile-dish-320',3)
  compareFrames('mobile-shops-320','mobile-plan-320',1)
  compareFrames('mobile-platform','mobile-validator',3)
  compareFrames('paid','passing',.18)
  compareFrames('passing','breakfast',.18)
  compareFrames('bus-boarding','bus-step',.6)
  for(const mode of ['bus','ferry','metro']){
    compareFrames(mode+'-validator',mode+'-accepted',.25)
    compareFrames(mode+'-accepted',mode+'-grip',3)
    compareFrames(mode+'-preview',mode+'-preview-selected',.25)
    compareFrames(mode+'-screen',mode+'-boarding',3)
    compareFrames(mode+'-opening',mode+'-boarding',.25)
    compareFrames(mode+'-alight',mode+'-boarding',.15)
  }
  compareFrames('parked-soda','orange-soda',3)
  compareFrames('parked-soda','remounted',3)
  compareFrames('cycling-route','parked-soda',3)
  compareFrames('parked-soda','parked-swap',3)
  compareFrames('parked-swap','cycling-restart',3)
  if(checked.length)await writeFile(output+'/regions.json',JSON.stringify(checked,null,2))
  if(differences.length){
    await writeFile(output+'/'+(scenarios.includes('touch')?'touch':'desktop')+'-visual.json',JSON.stringify(differences,null,2))
    log('image comparisons',differences.length)
  }
  log([...captures.values()].reduce((a,b)=>a+b,0),'screenshots')
  log('PASS, zero console/page/HTTP/network errors')
}finally{
  await browser.close()
  server.httpServer.close()
}
