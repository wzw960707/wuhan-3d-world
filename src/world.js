import {pickPanel} from './guide-panels.js'
import {signWalks,signView} from './lane-theatre.js'
import {routeMarks} from './wayfinding.js'
import {egrets} from './egrets.js'
import { landmarks } from './landmarks.js'
import { duration, sampleFilm, shadowLead } from './cinema.js'
import { surfaces } from './materials.js'
import { film } from './film.js'
import { buildRoutes } from './routes.js'
import { explorer } from './explorer.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { ground, terrain, land, han } from './ground.js'
import { city } from './city.js'
import { tower } from './pagoda.js'
import { bridge, ships } from './bridge.js'
import { environment } from './environment.js'
import { V, solids, clamp, finishTexture } from './build.js'
import { locations, initialView, panorama, timePresets } from './data.js'
import {passengerView} from './ride-view.js'
import {transferSeconds} from './passage.js'
import {crafts,craftPlayer,frameCraft} from './crafts.js'
import {dishView} from './exchange.js'
import {exitWalks} from './walk.js'
import {createLife} from './life.js'
import {footprints,byId} from './streets.js'
import {streetscape} from './streetscape.js'
import {backdrop} from './backdrop.js'
import {streetVisibility} from './visibility.js'
import {transport} from './transit.js'

export function createWorld(stage, hooks) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const mobile=matchMedia('(max-width: 760px), (pointer: coarse)').matches
  const renderer=new T.WebGLRenderer({antialias:false, alpha:false, powerPreference:'high-performance'})
  const gl=renderer.getContext()
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  const software=!!info&&/swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  stage.dataset.renderer=software?'software':'gpu'
  const compact=mobile||software
  const pixelRatio=Math.min(window.devicePixelRatio,mobile?1.4:1.65)
  let lens=initialView.fov,moving=false,slowFilm=false,lateFrames=0
  renderer.setClearColor(0x152338)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  // On a tile-less software rasterizer, avoid shading hidden street and
  // skyline pixels before the nearest opaque buildings and character.
  if(software)renderer.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id)
  const mats=surfaces(renderer,software)
  const canvas=renderer.domElement
  canvas.className='world-canvas';canvas.tabIndex=0
  canvas.setAttribute('aria-label','可交互的武汉三维城市模型')
  stage.prepend(canvas)
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(48,1,.09,2900)
  camera.layers.enable(1)
  camera.position.fromArray(initialView.eye)
  const controls=new OrbitControls(camera,canvas)
  controls.target.fromArray(initialView.focus)
  controls.enableDamping=!reduced
  controls.dampingFactor=.085
  controls.minPolarAngle=.14
  controls.maxPolarAngle=Math.PI/2-.022
  controls.minDistance=10
  controls.maxDistance=570
  controls.zoomSpeed=.77
  controls.update()
  function project(fov){
    lens=fov
    const portrait=camera.aspect<1
    const frame=portrait?Math.min(1.48,1/Math.pow(camera.aspect,.48)):1
    const angle=2*Math.atan(Math.tan(fov*Math.PI/360)*frame)*180/Math.PI
    camera.fov=angle
    camera.updateProjectionMatrix()
  }
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight
    if(!w||!h) return
    const area=software?(moving?(slowFilm?320000:480000):1340000):mobile?1600000:3950000
    // setPixelRatio also calls setSize. A single resize avoids clearing
    // the browser's drawing buffer twice when playback changes tier.
    const ratio=Math.min(pixelRatio,Math.sqrt(area/(w*h)))
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)||renderer.getPixelRatio()!==ratio)
      renderer.setDrawingBufferSize(w,h,ratio)
    camera.userData.bufferHeight=renderer.domElement.height
    camera.aspect=w/h
    project(lens)
  }
  resize()
  const uniforms={hour:{value:17.5},lamps:{value:0},clock:{value:0},night:{value:0},dusk:{value:0},mist:{value:0},daylight:{value:1},
    solarDirection:{value:V(-.86,.24,-.42).normalize()},sunDirection:{value:V(-1,.1,-1)}}
  const post=film(renderer,uniforms,mobile,software)
  stage.dataset.hdr=String(post.hdr)
  const lit=solids(uniforms,{},software)
  const metal=solids(uniforms,{metalness:.38,roughness:.55,...finishTexture(mats.stone,.11)},software)
  const glaze=solids(uniforms,{roughness:.57,metalness:.16,...finishTexture(mats.wood,.17)},software)
  const obstacles=footprints()
  ground(scene,lit,mats,uniforms,obstacles,software)
  const cityDetail=city(scene,lit,uniforms,metal,obstacles,software)
  landmarks(scene,lit,metal,uniforms)
  tower(scene,glaze);tower(scene,glaze,true)
  const traffic=bridge(scene,metal,uniforms), vessels=ships(scene,lit,uniforms), effects=environment(scene,renderer,uniforms,compact,software)
  const birds=egrets(scene,lit)
  const keys=new Set(), look=new T.Euler(0,0,0,'YXZ'), forward=V(0,0,0), right=V(0,0,0), delta=V(0,0,0)
  const routeDetail=buildRoutes(scene,mats,lit,compact,obstacles)
  const streetDetail=streetscape(scene,lit,obstacles,uniforms,glaze)
  const travel=transport(scene,lit,uniforms)
  const player=explorer(scene,camera,keys,obstacles,lit)
  const life=createLife()
  const drawRoute=routeMarks(scene)
  const visibility=streetVisibility(scene)
  const background=software&&!reduced?backdrop(renderer,scene,post.hdr?T.HalfFloatType:T.UnsignedByteType):null
  let detail=null
  const passenger=passengerView(),demonstration=craftPlayer()
  let focus=4,staticShadows=false,counterMoving=false
  const navKeys=new Set(['Space','KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
  let mode='orbit',weather='clear',time='dusk',hour=17.5,transition=null,drag=null,stopped=false,paused=false
  let now=0,last=0,frame=0,lastMinute=-1,refresh=true,needsReflection=true
  let playhead=0,playing=false,settle=0,shotIndex=-1,resuming=false
  new ResizeObserver(()=>{resize();refresh=needsReflection=true}).observe(stage)
  function playback(on){
    // Only the first unchanged pose may inherit a paused film's lighting.
    resuming=on&&!playing&&mode==='cinema'&&!refresh&&!needsReflection&&playhead<duration
    last=0
    playing=on
    hooks.playback(on)
    if(playing&&playhead>=duration)playhead=0
    refresh=true
  }
  function seek(seconds){
    playhead=clamp(seconds,0,duration)
    needsReflection=refresh=true
  }
  const pins=locations.map(l=>({id:l.id,point:new T.Vector3(...l.anchor)}))
  const projected=new T.Vector3(),lead=V()

  function go(view,modeName=mode){
    if(modeName==='roam')modeName='orbit'
    setMode(modeName)
    const end=new T.Vector3(...view.eye), target=new T.Vector3(...view.focus)
    const fov=view.fov??46
    if(reduced){
      project(fov)
      camera.position.copy(end);controls.target.copy(target)
      controls.update();transition=null
    }
    else transition={start:camera.position.clone(),focus:controls.target.clone(),end,target,age:0,fov,startFov:lens}
    needsReflection=true;refresh=true
  }
  function setMode(next){
    if(next===mode)return
    if(mode==='explore'){
      detail=null
      life.cancel();player.halt()
      demonstration.read(null,now)
    }
    if(mode==='cinema')playback(false)
    if(next==='explore'||next==='roam')project(55)
    transition=null;drag=null;keys.clear()
    if(next==='explore'){
      camera.rotation.z=0
      canvas.focus({preventScroll:true});publish()
    }else if(next==='roam'){
      look.setFromQuaternion(camera.quaternion)
      canvas.focus({preventScroll:true})
    }else if(mode==='roam'||mode==='explore'){
      camera.getWorldDirection(forward)
      controls.target.copy(camera.position).addScaledVector(forward,55)
      controls.target.y=Math.max(2,controls.target.y)
    }
    mode=next;player.root.visible=next==='explore'
    controls.enabled=mode==='orbit'||mode==='tour'
    stage.dataset.mode=mode
    needsReflection=true;refresh=true
  }
  controls.addEventListener('change',()=>{needsReflection=true;refresh=true})
  controls.addEventListener('start',()=>{ transition=null })
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return
    if(mode==='explore'){
      if(e.code==='Escape'){cancel();return}
      if(e.code==='KeyE'){e.preventDefault();if(!e.repeat)interact();return}
      if(e.code==='KeyN'&&canReadScreen()&&!e.repeat){screen();e.preventDefault();return}
      if((reading||life.phase==='sign')&&['Digit1','Digit2'].includes(e.code)){
        const walk=streetState().walks?.[e.code==='Digit1'?0:1]
        if(!e.repeat&&walk)leaveFor(walk.item.id)
        e.preventDefault()
        return
      }
      if(e.code==='KeyL'&&!e.repeat){readSign();e.preventDefault();return}
      if(e.code==='KeyR'&&!e.repeat&&life.phase==='sign'){nextSign();e.preventDefault();return}
      if(e.code==='KeyR'&&!e.repeat&&life.phase==='order'){stir();e.preventDefault();return}
      if(e.code==='KeyG'&&!e.repeat&&life.phase==='order'){garnish();e.preventDefault();return}
      if(e.code==='KeyV'&&!e.repeat){swap();e.preventDefault();return}
      if(detail&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.code)){
        const delta={ArrowLeft:[-32,0],ArrowRight:[32,0],ArrowUp:[0,-25],ArrowDown:[0,25],Home:[0,0]}
        if(e.code==='Home')detail=defaultView()
        turnDish(...delta[e.code])
        e.preventDefault()
        return
      }
      if(life.phase==='riding'&&passenger.enabled){
        if(e.code==='Home'){passenger.centre();refresh=true;e.preventDefault()}
        if(e.code.startsWith('Arrow')){keys.add(e.code);refresh=true;e.preventDefault()}
      }
      if(life.phase!=='walk')return
    }
    if(mode==='cinema'||(controls.enabled&&mode!=='explore'&&mode!=='roam')||!navKeys.has(e.code)||document.querySelector('dialog[open]'))return
    if(document.activeElement!==canvas&&e.code==='Space'&&document.activeElement?.tagName==='BUTTON')return
    keys.add(e.code);e.preventDefault()
  })
  window.addEventListener('keyup', e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear());canvas.addEventListener('blur',()=>keys.clear())
  function mobileMove(code,on){
    if(on&&(mode==='roam'||life.phase==='walk'))keys.add(code)
    else keys.delete(code)
    refresh=true
  }
  let viewed=null,press=null
  function hitPanel(e){
    if(!viewed||mode!=='explore'||paused||!(life.phase==='sign'||reading&&canReadScreen()))return
    const r=canvas.getBoundingClientRect()
    return pickPanel(viewed,camera,(e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height)
  }
  canvas.addEventListener('pointerdown', e=>{
    if(viewed&&e.button===0&&e.isPrimary){
      const id=hitPanel(e)
      if(id){
        press={id,pointer:e.pointerId,x:e.clientX,y:e.clientY}
        canvas.setPointerCapture(e.pointerId)
        return
      }
    }
    if(mode==='cinema'||mode==='explore'&&life.phase!=='walk'&&!passenger.enabled&&!detail||controls.enabled||(e.pointerType==='mouse'&&e.button!==0))return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', e=>{
    if(viewed)canvas.style.cursor=hitPanel(e)?'pointer':''
    if(press?.pointer===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>9)press=null
    if(!drag||drag.id!==e.pointerId)return
    if(mode==='explore'){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y
      if(detail)turnDish(dx,dy)
      else if(passenger.enabled)passenger.turn(life.state(player.position()).item.kind,.005*dx,.004*dy)
      else player.drag(dx,dy)
      drag.x=e.clientX;drag.y=e.clientY
      refresh=needsReflection=true
      return
    }
    look.y-=(e.clientX-drag.x)*.004;look.x=clamp(look.x-(e.clientY-drag.y)*.0035,-1.47,1.47)
    drag.x=e.clientX;drag.y=e.clientY;camera.quaternion.setFromEuler(look);needsReflection=true;refresh=true
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{
    if(press?.pointer===e.pointerId){
      const {id}=press
      press=null
      if(name==='pointerup'&&hitPanel(e)===id)leaveFor(id)
    }
    if(drag?.id===e.pointerId)drag=null
  })
  canvas.addEventListener('wheel',e=>{if(mode==='explore'&&life.phase==='walk'){e.preventDefault();player.zoom(Math.sign(e.deltaY)*.35);refresh=needsReflection=true}},{passive:false})
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stopped=true;hooks.failure('WebGL 连接已中断，请刷新页面。')})
  function move(dt){
    if(!keys.size)return
    const has=(...codes)=>codes.some(k=>keys.has(k))
    camera.getWorldDirection(forward);forward.y=0;forward.normalize();right.set(-forward.z,0,forward.x)
    delta.set(0,0,0)
    delta.addScaledVector(forward,Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown')))
    delta.addScaledVector(right,Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft')))
    delta.y=Number(has('KeyE'))-Number(has('KeyQ'))
    camera.position.addScaledVector(delta.normalize(),dt*(has('ShiftLeft','ShiftRight')?78:35))
    const p=camera.position
    p.x=clamp(p.x,-510,525);p.z=clamp(p.z,-560,400)
    p.y=clamp(p.y,(land(p.x,p.z)?terrain(p.x,p.z):0)+2.2,275)
    needsReflection=true;refresh=true
  }
  function defaultView(){
    const soda=life.state(player.position()).item.id==='soda'
    return {soda,yaw:.13,pitch:soda?.39:.78}
  }
  function turnDish(dx,dy){
    detail.yaw=clamp(detail.yaw+.005*dx,-.76,.76)
    detail.pitch=clamp(detail.pitch-.004*dy,detail.soda?.23:.42,detail.soda?.81:1.14)
    needsReflection=refresh=true
  }
  let reading=false,checking=false
  const canReadScreen=()=>life.phase==='boarding'||life.phase==='riding'
  function screen(){
    if(mode!=='explore'||paused||!canReadScreen())return
    reading=!reading
    checking=false
    viewed=press=null
    passenger.set(false)
    focusStreet()
  }
  function swap(){
    if(mode!=='explore'||paused)return
    if(life.phase==='sign'){
      reverseSign=!reverseSign
      showSignPage(signPage)
      return
    }
    if(life.phase==='order'){
      detail=detail?null:defaultView()
      focusStreet()
      return
    }
    if(life.phase==='boarding'){
      reading=false
      viewed=press=null
      checking=!checking
      focusStreet()
      return
    }
    if(life.phase==='riding'){
      reading=false
      passenger.set(!checking&&!passenger.enabled)
      checking=false
      drag=null;keys.clear()
    }
    else if(life.phase==='walk')player.swap()
    needsReflection=refresh=true
    publish()
  }
  // Routes use the same collision grid as the controls. Cache only
  // after all scenery has registered its fixed obstacles.
  const exits=new Map()
  let planning=false,connection=null,localWalks=null,signPage=0,reverseSign=false
  function readSign(){
    if(mode!=='explore'||paused||player.destination)return
    if(life.phase==='sign'){cancel();return}
    if(!life.readSign(player.position()))return
    player.halt()
    reverseSign=false
    showSignPage(0)
  }
  function nextSign(){
    if(mode!=='explore'||paused||life.phase!=='sign')return
    showSignPage(signPage+1)
  }
  function showSignPage(page){
    const sign=life.state(player.position()).item
    signPage=page%sign.pages.length
    localWalks=signWalks(sign,player.position(),obstacles,signPage,reverseSign)
    // Ignore a tap on the previous physical face until the repaint.
    press=viewed=null
    focusStreet()
  }
  function streetState(){
    const state=life.state(player.position())
    if(state.phase!=='order'&&detail){
      detail=null
      camera.updateProjectionMatrix()
    }
    if(state.phase==='sign'){
      state.walks=localWalks
      state.signPage=signPage
      state.reverseSign=reverseSign
    }
    state.closeDish=!!detail
    state.stroke=demonstration.read(state.phase==='craft'?state.item:null,now)
    // A preview is bound to this departure. Cancelling, including a mode
    // change on the platform, must not book a walk for a later service.
    if(!state.traveling){
      connection=null
      planning=false
    }
    if(!canReadScreen())reading=false
    if(!canReadScreen()||state.age>=transferSeconds&&state.phase==='riding')checking=false
    state.gateView=checking
    if(reading||state.ride&&(planning||state.phase==='arrived')){
      const platform=byId.get(state.item.destinationId)
      if(!exits.has(platform))exits.set(platform,exitWalks(platform,obstacles))
      state.walks=exits.get(platform)
    }
    state.planning=planning&&state.phase==='riding'
    state.connection=connection?.item
    if(state.phase==='arrived'&&connection)state.action+='并步行'
    state.screen=reading
    state.aspect=camera.aspect
    state.windowView=passenger.enabled
    return state
  }
  function publish(){
    const state=streetState()
    hooks.life({...state,path:player.path,destination:player.destination,position:player.position()})
    return state
  }
  function focusStreet(){
    keys.clear();drag=null
    canvas.focus({preventScroll:true})
    needsReflection=refresh=true
    publish()
  }
  function stir(){
    if(mode!=='explore'||paused||!(life.stir()||life.dip()||life.pour()||life.brush()))return
    last=0
    focusStreet()
  }
  function garnish(){
    if(mode!=='explore'||paused||life.phase!=='order')return
    life.garnish()
    renderer.shadowMap.needsUpdate=true
    last=0
    focusStreet()
  }
  function interact(){
    if(mode!=='explore'||paused)return
    if(player.destination){cancel();return}
    player.halt()
    const preview=life.phase==='boarding'
    const arrived=life.interact(player.position())
    if(preview&&life.phase==='riding')reading=false
    renderer.shadowMap.needsUpdate=true
    last=0
    if(arrived){
      player.spawn('city',arrived)
      hooks.trail('city')
      if(connection){
        player.walkTo(connection.item,connection.path)
        life.event('')
      }
      connection=null
      planning=false
    }
    player.setMobility(life.bike?'bike':'walk')
    focusStreet()
  }
  function cancel(){
    if(mode!=='explore')return
    life.cancel();player.halt()
    focusStreet()
  }
  function trail(id,item){
    if(life.phase==='riding'||life.phase==='arrived')return
    life.cancel()
    setMode('explore')
    player.spawn(id,item)
    hooks.trail(id)
    focusStreet()
  }
  function walk(id){
    if(life.phase!=='walk')return
    const item=byId.get(id)??crafts.find(c=>c.id===id)
    if(!item)return
    if(!player.walkTo(item))life.event('这里没有连续步道，请选择交通或切换街区。')
    else life.event('')
    focusStreet()
  }
  function leaveFor(id){
    if(mode!=='explore'||paused)return
    if(life.phase==='sign'){
      const walk=localWalks.find(w=>w.item.id===id)
      if(!walk)return
      life.cancel()
      player.walkTo(walk.item,walk.path)
      focusStreet()
      return
    }
    if(!(life.phase==='arrived'||canReadScreen()&&(planning||reading)))return
    const walk=streetState().walks.find(w=>w.item.id===id)
    if(!walk)return
    // A selection aboard only reserves the walking directions. E at
    // arrival (or an explicit exit) is still required before moving.
    if(canReadScreen()){
      connection=connection===walk?null:walk
      planning=false
      refresh=true
      publish()
    }else{
      connection=walk
      interact()
    }
  }
  const clockLabel=()=>{
    const m=Math.floor(hour*60)%1440
    if(m===lastMinute)return
    lastMinute=m
    hooks.clock(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'))
  }
  // A CPU renderer may queue several heavy city views at a cut. Poll a
  // single fence without blocking input, keeping the film on wall time.
  let pendingFrame=null
  function tick(ms){
    if(stopped)return
    requestAnimationFrame(tick)
    if(pendingFrame){
      if(mode==='cinema'&&!refresh&&!paused&&gl.clientWaitSync(pendingFrame,0,0)===gl.TIMEOUT_EXPIRED)return
      gl.deleteSync(pendingFrame)
      pendingFrame=null
    }
    const interval=ms-last
    if(interval<(mobile?30:15)&&!refresh&&last)return
    const elapsed=last&&interval>0?interval/1000:0
    const dt=Math.min(.12,elapsed);last=ms
    const exploring=mode==='explore'
    const active=exploring&&(life.busy||player.destination)
    if(refresh||keys.size||drag||player.destination)settle=software&&reduced?.28:.85
    else settle=Math.max(0,settle-dt)
    const still=!refresh&&!playing&&!transition&&!drag&&!keys.size&&!active&&time!=='cycle'&&!moving
    if(reduced&&still&&(mode!=='explore'||settle<=0))return
    const samePose=resuming&&!needsReflection&&!elapsed&&time!=='cycle'
    resuming=false
    // A warm full-size colour/depth layer can serve the identical first
    // pose. Actors, sky, water and post-processing are still drawn live.
    const keepStill=samePose&&background?.valid
    const dynamic=!!(playing&&!keepStill||transition||drag||keys.size||exploring&&(player.destination||life.phase==='riding'||life.phase==='waiting'))
    if(software){
      // Avoid reallocating targets on individual cuts. Only long-running
      // software playback can enter this lower tier. Pausing immediately
      // restores the full still buffer, even on the last frame.
      if(!playing)lateFrames=0
      else if(elapsed>.85)lateFrames++
      else if(elapsed>0)lateFrames=Math.max(0,lateFrames-1)
      const constrained=playing&&(slowFilm||lateFrames>=2)
      if(dynamic!==moving||slowFilm!==constrained){
        moving=dynamic;slowFilm=constrained;resize();needsReflection=true
      }
    }
    if(paused&&!transition&&!refresh&&!keys.size&&mode!=='roam')return
    if(!paused)now+=Math.min(.45,elapsed)
    let journey=null,state=null,cut=false
    frame++
    if(transition){
      const a=transition;a.age+=Math.min(.55,elapsed)
      const t=clamp(a.age/1.1,0,1),blend=t*t*(3-2*t)
      project(T.MathUtils.lerp(a.startFov,a.fov,blend))
      camera.position.lerpVectors(a.start,a.end,blend)
      controls.target.lerpVectors(a.focus,a.target,blend)
      camera.position.y+=Math.sin(Math.PI*t)*Math.min(107,a.start.distanceTo(a.end)*.43)
      if(t===1)transition=null
      needsReflection=true
    }
    if(mode==='cinema'){
      if(playing&&!paused){
        playhead=Math.min(duration,playhead+elapsed)
        if(playhead===duration)playback(false)
        needsReflection=true
      }
      const pose=sampleFilm(playhead,camera.position,controls.target)
      cut=pose.index!==shotIndex
      shotIndex=pose.index
      if(camera.aspect<1&&pose.index===0){
        controls.target.lerp(V(89,28,7),.96)
      }
      project(pose.fov)
      camera.lookAt(controls.target)
      camera.rotateZ(pose.roll)
      focus=pose.focus??camera.position.distanceTo(controls.target)
      hooks.film?.(playhead,pose)
    }else if(exploring){
      // Keep simulation time independent of the render cost on software GPUs.
      // Bound movement substeps to keep railings and thin obstacles solid.
      const elapsedGame=paused?0:life.frameStep(elapsed,checking)
      life.update(elapsedGame,player.speed)
      if(life.phase!=='riding'&&passenger.enabled){
        passenger.set(false);drag=null;keys.clear()
      }
      state=streetState()
      if(state.windowView){
        const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
        passenger.turn(state.item.kind,dt*1.64*axis('ArrowLeft','ArrowRight'),dt*axis('ArrowUp','ArrowDown'))
        state.look=passenger.update(dt,reduced)
      }
      journey=travel(state,now)
      const atCounter=state.phase==='order'||state.phase==='served'
      const atShop=state.phase==='craft'||state.phase==='sign'
      player.setVisible(!journey&&!atCounter&&!atShop)
      if(journey){
        hooks.life({...state,position:player.position()})
        camera.position.copy(journey.eye);controls.target.copy(journey.target)
        if(journey.fov){
          camera.fov=journey.fov
          camera.updateProjectionMatrix()
        }else project(state.windowView?65:journey.scene===scene?52:64)
        camera.lookAt(journey.target)
        focus=camera.position.distanceTo(journey.target)
        needsReflection=true
      }else if(state.phase==='sign'){
        const view=signView(state.item,camera.aspect,state.reverseSign)
        camera.position.copy(view.eye)
        controls.target.copy(view.target)
        camera.fov=view.fov
        camera.updateProjectionMatrix()
        camera.lookAt(view.target)
        focus=camera.position.distanceTo(view.target)
        publish()
      }else if(atShop){
        frameCraft(state.item,camera.position,controls.target)
        project(42)
        camera.lookAt(controls.target)
        focus=camera.position.distanceTo(controls.target)
        publish()
      }else if(detail){
        const view=dishView(state.item,camera.aspect,detail.yaw,detail.pitch)
        camera.position.copy(view.eye)
        controls.target.copy(view.target)
        camera.fov=view.fov
        camera.updateProjectionMatrix()
        if(camera.aspect<.9){
          // Leave room for the lower touch controls on a tall phone.
          camera.projectionMatrix.elements[9]-=.12
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
        }
        camera.lookAt(controls.target)
        focus=camera.position.distanceTo(controls.target)
        publish()
      }else if(atCounter){
        // Cut to the vendor's side of the exchange, independent of the
        // approach angle. Keep both the counter and the sign in portrait.
        const [x,z]=state.item.point
        const push=state.phase==='served'?(reduced?1:T.MathUtils.smoothstep(state.age,0,.71)):0
        camera.position.set(x-3.96+.49*push,3.67+.16*push,z+.72-.42*push)
        controls.target.set(x-.38,3.34-.24*push,z)
        // Fit the physical sign within the horizontal field on narrow phones.
        const distance=x-.645-camera.position.x
        const fit=2*Math.atan(1.76/(distance*camera.aspect))*180/Math.PI
        project(45)
        if(camera.fov<fit){camera.fov=fit;camera.updateProjectionMatrix()}
        camera.lookAt(controls.target)
        focus=camera.position.distanceTo(controls.target)-.29*push
        publish()
      }else{
        const prev=camera.position.clone()
        const step=player.destination?elapsedGame:Math.min(elapsedGame,.32)
        const slices=Math.max(1,Math.ceil(step/.06))
        for(let i=0;i<slices;i++)focus=player.update(now,step/slices,state)
        if(prev.distanceToSquared(camera.position)>1e-7)needsReflection=true
        publish()
      }
    }else if(mode==='roam'){move(dt);focus=12}
    else {controls.update();focus=camera.position.distanceTo(controls.target)}
    const p=camera.position
    const floor=1.6+(land(p.x,p.z)?terrain(p.x,p.z):0)
    if(mode!=='explore'&&p.y<floor){p.y=floor;needsReflection=true}
    if(time==='cycle'&&!paused)hour=(hour+dt*(24/100))%24
    if(!paused){traffic(dt,state?.traveling&&state.item.line==='401 路'?journey.anchor.x:null,camera);vessels(dt,now);birds(now)}
    uniforms.clock.value=now;uniforms.hour.value=hour
    const anchor=journey?.anchor??(state?.phase==='craft'?controls.target:exploring?player.position():mode==='roam'?p:controls.target)
    if(!exploring)travel(null,now)
    drawRoute(player.position(),exploring&&player.path)
    const indoor=journey&&journey.scene!==scene
    if(!indoor){
      routeDetail(camera)
      cityDetail(camera,exploring)
      streetDetail(camera,anchor,now,hour,exploring&&!journey,state,exploring&&!journey?player.rider:null)
      const tracking=software&&mode==='cinema'&&playing&&!paused
      effects.update(hour,weather,anchor,exploring||mode==='roam',tracking?shadowLead(shotIndex,anchor,lead):anchor)
      effects.petals(camera,now,weather==='petals')
      const inland=exploring&&Math.abs(p.x)>=82&&!(p.x>159&&p.z< -110)&&!(p.x<0&&Math.abs(p.z-han(p.x))<34)
      const reuse=samePose&&!cut&&!renderer.shadowMap.needsUpdate
      if(effects.reflectionDue(camera,needsReflection&&!reuse,!reuse&&!paused&&frame%(compact?5:3)===0,
        playing&&!cut&&!refresh&&time!=='cycle',inland)){
        effects.reflect(camera,playing,visibility)
      }
      needsReflection=false
    }
    // At a fixed counter neither the sun nor the camera needs to move for
    // a brush, pot or serving to cast a different shadow. Also refresh on
    // the first still frame, so a withdrawn hand leaves no silhouette.
    const handling=!!state&&(state.brushing||state.pouring||state.dipping||state.stirring||
      state.garnishAge!=null&&state.garnishAge<.54||state.phase==='served'&&state.age<.9)
    if(handling||counterMoving)renderer.shadowMap.needsUpdate=true
    counterMoving=handling
    const cache=background&&!dynamic&&!journey&&(!refresh||keepStill)&&!state?.snack&&
      (!exploring||state.phase==='walk'||state.phase==='craft'||state.phase==='sign')&&time!=='cycle'
    // A street backdrop casts shadows from its static layer only. Cinema
    // always generates shadows on the full camera layers and can retain
    // that map on pause/resume until the sun or its anchor moves.
    const staticOnly=!!cache&&mode!=='cinema'
    if(staticOnly!==staticShadows){
      renderer.shadowMap.needsUpdate=true
      staticShadows=staticOnly
    }
    const useLayer=cache&&(staticOnly||!renderer.shadowMap.needsUpdate)
    if(!useLayer)background?.reset()
    // Off-screen casters are required only on a frame rebuilding the map.
    if(!indoor)visibility.cull(camera,renderer.shadowMap.needsUpdate?effects.shadowVolume:null,exploring)
    post.draw(journey?.scene??scene,camera,focus,exploring,indoor,useLayer?background:null)
    if(software&&mode==='cinema'&&(playing||!reduced)){
      pendingFrame=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
    }
    visibility.restore()
    const panel=state?.phase==='sign'?scene.getObjectByName((state.reverseSign?'背面':'巷口')+'指路 · '+state.item.name):journey?.panel
    if(viewed!==panel){
      viewed=panel
      press=null
      canvas.style.cursor=''
    }
    camera.updateMatrixWorld()
    const w=stage.clientWidth,h=stage.clientHeight
    hooks.beginPins()
    if(mode!=='cinema'&&mode!=='explore')for(const {id,point} of pins){
      projected.copy(point).project(camera)
      hooks.pin(id,(projected.x+1)*w/2,(1-projected.y)*h/2,projected.z>=-1&&projected.z<1&&Math.abs(projected.x)<.94&&Math.abs(projected.y)<.92)
    }
    {
      camera.getWorldDirection(forward)
      if(journey)forward.copy(journey.forward)
      hooks.map(exploring?anchor.x:p.x,exploring?anchor.z:p.z,Math.atan2(forward.x,-forward.z))
      clockLabel()
    }
    stage.dataset.frame=String(frame)
    if(frame===1)hooks.ready()
    refresh=false
  }
  setMode('cinema')
  document.addEventListener('visibilitychange',()=>{last=0;keys.clear()})
  Promise.all([mats.ready,effects.ready]).then(()=>requestAnimationFrame(tick)).catch(err=>{console.error(err);hooks.failure('无法载入本地材质，请检查资源文件。')})
  return {
    trail,walk,cancel,readSign,nextSign,screen,
    plan(){
      if(mode!=='explore'||paused||life.phase!=='riding')return
      planning=!planning
      publish()
    },
    leaveFor,
    stroke(value){
      if(paused||mode!=='explore'||life.phase!=='craft')return
      demonstration.seek(life.state(player.position()).item,now,value)
      publish()
      refresh=true
    },
    inspect(id){
      if(mode==='explore'&&life.inspect(id)){
        player.halt()
        focusStreet()
      }
    },
    visit(id){trail('city',byId.get(id))},
    eat(id){
      if(life.eat(id)){
        player.halt()
        last=0
      }
      focusStreet()
    },
    effect(key,value){post.set(key,value);refresh=true},
    setMode,go,mobileMove,playback,seek,swap,
    setTime(value){time=value;if(value!=='cycle')hour=timePresets[value].hour;needsReflection=true;refresh=true},
    setWeather(value){weather=value;needsReflection=true;refresh=true},
    interact,garnish,stir,
    lifeState(){return ({...life.state(player.position()),position:player.position()})},
    pause(value){paused=value;last=0;keys.clear();refresh=true},
    zoom(inward){
      if(mode==='explore'){player.zoom(inward?-.5:.5);refresh=needsReflection=true;return}
      if(mode==='roam'){
        camera.getWorldDirection(forward);camera.position.addScaledVector(forward,inward?6:-6)
      }else{
        camera.position.sub(controls.target).multiplyScalar(inward?.8:1.25).add(controls.target)
        controls.update()
      }
      transition=null;needsReflection=true;refresh=true
    },
    reset(){go(panorama,'orbit')},
  }
}
