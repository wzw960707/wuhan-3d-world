import {capGlove} from './soda.js'
import {foodKey} from './life.js'
import {snackGlove} from './snack.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {Batch,V,tau,clamp,mainViewOnly,movingGroup} from './build.js'
import {trails,cityHeight} from './routes.js'
import {clearStep,directions} from './walk.js'
import {reach} from './kinematics.js'
import {noodleGlove} from './noodle-bite.js'
import {biteLift,bitePitch,meal} from './cuisine.js'
import {bicycle,bikeLane} from './streetscape.js'
import {terrain} from './ground.js'

function mount(parent,x,y,z,geometry,material){
  const node=geometry?new T.Mesh(geometry,material):new T.Group()
  node.position.set(x,y,z);parent.add(node)
  if(geometry)node.castShadow=node.receiveShadow=true
  return node
}
// Elliptical sections with offset seams, compressed fabric around the joints.
function garment(parent,mat,profile,wrinkle=.004){
  const pos=[],index=[],N=32
  profile.forEach(([y,w,d,z=0],j)=>{
    for(let i=0;i<N;i++){
      const a=tau*i/N,fold=wrinkle*(Math.cos(a*5+j*.42)+Math.sin(3*a+j*2))
      pos.push((w+fold)*Math.sin(a),y+fold,(d+fold)*Math.cos(a)+z)
      const l=j*N+i,r=j*N+(i+1)%N
      if(j)index.push(l-N,r-N,l,r-N,r,l)
      if(i>1&&(j===0||j===profile.length-1))index.push(...(j?[j*N,l-1,l]:[0,l,l-1]))
    }
  })
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals()
  return mount(parent,0,0,0,g,mat)
}
// A handlebar and a bottle have different axes and grip diameters. Build
// the four curled fingers in the contact frame, leaving the bore empty.
function glove(parent,lit,s,drink){
  const b=new Batch(parent,drink?'手套 · 瓶身':'手套 · 握把')
  const r=drink?.076:.035
  const point=(u,t)=>drink?V(r*Math.cos(t)-.087,u,r*Math.sin(t)):
    V(u,r*Math.cos(t),r*Math.sin(t))
  for(let i=0;i<4;i++){
    const u=(i-1.5)*.023
    for(let j=0;j<7;j++)b.beam(point(u,-.54+j*.51),point(u,-.54+(j+1)*.51),.021,0x273442)
  }
  b.beam(point(-s*.039,-.26),point(-s*.048,-1.37),.027,0x384657)
  b.beam(point(-s*.048,-1.37),point(-s*.018,-2.04),.024,0x273442)
  if(drink)b.box(.012,0,0,.046,.102,.081,0x1b2735)
  else b.box(0,.044,-.026,.101,.04,.074,0x1b2735)
  const node=b.finish(lit)
  node.position.y=-.355
  return node
}
function figure(scene,lit){
  const root=mount(scene,0,0,0);root.name='江城探索者'
  const cloth=(color,roughness=.78,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
  const shell=cloth(0xff5b06),bright=cloth(0xff8414),trim=cloth(0xb63c0d),pants=cloth(0x253244),black=cloth(0x141a20),pack=cloth(0x364044),edge=cloth(0x596268),stripe=cloth(0xe3ded0,.44,.32),glass=cloth(0x45b9e7,.07,.87)
  glass.envMapIntensity=2.6
  const soft=(p,m,x,y,z,w,h,d,r=.015)=>mount(p,x,y,z,new RoundedBoxGeometry(w,h,d,r>.02?2:1,r),m)
  const ball=(p,m,x,y,z,w,h,d)=>{const mesh=mount(p,x,y,z,new T.SphereGeometry(1,20,12),m);mesh.scale.set(w,h,d);return mesh}
  const cord=(p,m,r,...pts)=>mount(p,0,0,0,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),16,r,6),m)
  const hips=mount(root,0,.925,0),torso=mount(hips,0,0,0),limbs=[]
  garment(torso,shell,[[-.095,.196,.142],[-.08,.209,.151],[-.026,.218,.162],[.004,.216,.145],[.062,.198,.151],[.101,.204,.142],[.196,.193,.137],[.309,.214,.158],[.38,.217,.145],[.481,.238,.133],[.528,.189,.119],[.568,.092,.089]],.006)
  garment(torso,trim,[[-.096,.203,.149],[-.078,.213,.155]])
  soft(torso,black,0,.221,.152,.014,.57,.013)
  const head=mount(torso,0,.586,.012)
  // Storm hood, fleece mask, wrapped lens and contrasting headband
  garment(head,bright,[[-.084,.135,.137],[-.05,.159,.166],[-.004,.14,.16,-.016],[.039,.138,.15,-.016],[.09,.133,.153,-.021],[.156,.128,.136,-.019],[.198,.101,.107,-.012],[.221,.065,.078],[.231,.024,.033]],.0028)
  ball(head,black,0,.073,.078,.113,.136,.102)
  soft(head,black,0,.103,.162,.223,.095,.078,.038)
  soft(head,glass,0,.104,.183,.207,.072,.052,.026).name='探索者 · 护目镜'
  garment(head,black,[[.078,.141,.158,-.022],[.109,.14,.156,-.023]],.0003)
  cord(head,trim,.003,[0,-.04,-.182],[0,.11,-.175],[0,.213,-.1],[0,.231,.03])
  const bag=mount(torso,0,.257,-.18)
  soft(bag,black,0,0,0,.343,.472,.156,.066)
  soft(bag,pack,0,.025,-.047,.322,.398,.157,.062)
  soft(bag,black,0,.118,-.077,.314,.133,.123,.032)
  soft(bag,edge,0,.142,-.137,.223,.008,.008)
  soft(bag,pack,0,-.098,-.11,.248,.175,.062,.033)
  soft(bag,black,0,-.15,-.142,.216,.029,.008)
  for(const s of [-1,1]){
    cord(torso,black,.028,[s*.11,.398,-.22],[s*.147,.529,-.074],[s*.154,.528,.055],[s*.153,.367,.118],[s*.135,.138,.116])
    soft(bag,black,s*.108,0,-.141,.028,.375,.012)
    soft(bag,edge,s*.108,.032,-.149,.038,.047,.013,.005)
    soft(bag,black,s*.108,.032,-.157,.022,.026,.004)
    soft(bag,stripe,s*.07,.091,-.143,.047,.01,.008).rotation.z=s*-.74
    soft(bag,black,s*.172,-.061,-.034,.049,.178,.116)
    soft(bag,trim,s*.172,-.018,-.036,.05,.024,.117)
    const arm=mount(torso,s*.227,.45,0)
    garment(arm,shell,[[-.32,.073,.081],[-.28,.088,.09],[-.226,.077,.084],[-.144,.087,.09],[-.052,.097,.099],[.011,.093,.089],[.055,.071,.066],[.07,.029,.041]])
    soft(arm,black,s*.091,-.121,0,.014,.087,.102)
    soft(arm,stripe,s*.099,-.114,0,.01,.017,.086)
    const elbow=mount(arm,0,-.298,0)
    garment(elbow,shell,[[-.272,.055,.056],[-.249,.071,.074],[-.217,.067,.068],[-.166,.072,.071],[-.138,.08,.076],[-.078,.077,.085],[-.02,.088,.09],[.025,.071,.072]])
    garment(elbow,black,[[-.306,.052,.055],[-.266,.06,.062]])
    const palm=mount(elbow,0,-.355,0)
    ball(palm,black,0,0,0,.045,.09,.053);ball(palm,black,-s*.026,.009,.048,.024,.052,.023)
    for(let i=0;i<4;i++){
      const finger=soft(palm,pack,-s*.014,-.05,(i-1.5)*.022,.067,.044,.019,.008)
      finger.rotation.z=-s*.52
    }
    const thigh=mount(hips,s*.103,0,0)
    garment(thigh,pants,[[-.458,.067,.071],[-.418,.081,.09],[-.38,.084,.087],[-.345,.079,.091],[-.26,.092,.102],[-.167,.096,.115],[-.104,.109,.129],[.014,.103,.116]])
    soft(thigh,pants,s*.087,-.219,-.008,.032,.163,.145,.018)
    soft(thigh,black,s*.101,-.166,-.008,.012,.025,.141)
    const knee=mount(thigh,0,-.412,0)
    garment(knee,pants,[[-.411,.057,.062],[-.369,.07,.078],[-.329,.067,.067],[-.277,.065,.072],[-.192,.069,.082,-.015],[-.132,.079,.087,-.018],[-.064,.078,.08],[0,.076,.086],[.032,.071,.068]])
    const boot=mount(knee,0,-.408,0)
    boot.name='探索者 · 鞋底'
    soft(boot,black,0,-.031,.048,.143,.107,.269,.043)
    soft(boot,pack,0,.02,-.005,.141,.126,.176,.025)
    soft(boot,trim,0,-.064,.048,.145,.016,.265)
    soft(boot,black,0,-.085,.048,.147,.034,.27)
    soft(boot,stripe,0,.009,-.094,.044,.014,.006)
    limbs.push({s,arm,elbow,thigh,knee,boot,palm,grip:glove(elbow,lit,s,false),bottle:s===1?glove(elbow,lit,s,true):null,pole:V(s*.75,-.94,-.5)})
  }
  // Merge the fixed pieces at each joint, keeping independent pivots and
  // the reflective visor. Fabric colours become vertex attributes.
  const textile=new T.MeshStandardMaterial({vertexColors:true,roughness:.78})
  function sew(joint){
    const pieces=joint.children.filter(n=>n.isMesh&&n.material!==glass)
    for(const n of joint.children)if(n.isGroup)sew(n)
    if(pieces.length<2)return
    const parts=pieces.map(node=>{
      node.updateMatrix()
      const g=node.geometry.index?node.geometry.toNonIndexed():node.geometry
      g.applyMatrix4(node.matrix)
      g.deleteAttribute('uv')
      const colors=new Float32Array(g.attributes.position.count*3)
      for(let i=0;i<colors.length;i+=3)node.material.color.toArray(colors,i)
      g.setAttribute('color',new T.BufferAttribute(colors,3))
      return g
    })
    joint.remove(...pieces)
    mount(joint,0,0,0,mergeGeometries(parts),textile)
    for(const g of parts)g.dispose()
  }
  sew(root)
  for(const limb of limbs){
    if(limb.s<0)limb.cap=mainViewOnly(capGlove(limb.elbow,lit))
    limb.noodle=noodleGlove(limb.elbow,lit,limb.s)
    limb.portions=new Map()
  }
  // Reveal the lower face inside the hood only while eating. A socket
  // on the jaw follows both the head tilt and the breathing animation.
  const face=mount(head,0,0,0),skin=cloth(0xd7996c)
  face.name='进食 · 下颌'
  const jaw=ball(face,skin,0,.005,.114,.103,.079,.077)
  ball(face,skin,0,.026,.19,.021,.014,.017)
  const mouth=ball(face,cloth(0x692a24),0,-.016,.193,.029,.012,.006)
  mouth.name='唇口'
  face.visible=false
  movingGroup(mainViewOnly(root))
  let phase=0
  const wrist=V(),inverse=new T.Quaternion(),kneePole=V(0,0,1)
  function animate(t,dt,speed,slide,cycling,turn,food,age,parked){
    const amount=Math.min(speed/2,1),run=Math.max(0,speed-2)/4
    phase+=dt*(cycling?speed*1.51:(6+run*5)*amount)
    hips.position.z=cycling?-.142:0
    const swing=Math.sin(phase)*amount
    hips.position.y=.925-.043*amount+Math.cos(phase*2)*amount*.026-slide*.405
    torso.rotation.set(.032+run*.18+slide*.49+.01*Math.sin(t*2),-.13*swing,-.038*swing)
    head.rotation.x=-torso.rotation.x*.6;head.rotation.y=.045*Math.sin(t*.73)
    face.visible=!!food
    let bite
    if(food){
      // Straddle the stopped bicycle just forward of the saddle. The
      // frame stays between the boots and the handlebars clear the bowl.
      if(parked)hips.position.y=.912
      const lift=biteLift(age)
      torso.rotation.x*=1-lift
      head.rotation.y*=1-lift
      head.rotation.x=bitePitch(lift)
      const swallow=food.sipping?0:lift*T.MathUtils.smoothstep(age,.83,1.18)
      jaw.position.y=.005-.009*lift+.004*swallow*Math.cos((age-1.18)*31)
      mouth.scale.y=.005+(food.sipping?.004:.01)*lift-.007*swallow
      const lip=mouth.position.clone().add(V(0,0,.007))
      for(const joint of [head,torso,hips])lip.applyQuaternion(joint.quaternion).add(joint.position)
      bite=food.pose(age,lip)
    }
    if(cycling){
      hips.position.y=1
      torso.rotation.set(.32,0,.09*turn)
      head.rotation.x=-.22
    }
    for(const {s,arm,elbow,thigh,knee,boot,pole,palm,grip,bottle,cap,noodle,portions} of limbs){
      const sip=bottle&&food?.sipping
      noodle.visible=!!food?.chopsticks
      const key=s<0?'plate':food?.id
      if(food?.piece&&!portions.has(key))portions.set(key,mainViewOnly(snackGlove(elbow,lit,s>0?key:null)))
      const holding=food?.piece&&portions.get(key)
      for(const hand of portions.values())hand.visible=hand===holding
      if(cap)cap.visible=!!food?.sipping
      palm.visible=!cycling&&!food?.sipping&&!noodle.visible&&!holding
      grip.visible=!!cycling
      if(bottle)bottle.visible=!!sip
      if(cycling){
        const i=s===1?1:0
        wrist.copy(cycling.hands[i]).sub(hips.position).applyQuaternion(inverse.copy(torso.quaternion).invert())
        reach(arm,elbow,.355,wrist,pole)
        grip.quaternion.copy(torso.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion)
          .invert().multiply(cycling.bars.quaternion)
        wrist.copy(cycling.pedals[i].position).sub(hips.position)
        wrist.y+=.119
        wrist.z-=.076
        reach(thigh,knee,.408,wrist,kneePole)
        boot.quaternion.copy(thigh.quaternion).multiply(knee.quaternion).invert()
        continue
      }
      if(bite){
        wrist.copy(s<0?bite.left:bite.right).sub(hips.position).applyQuaternion(inverse.copy(torso.quaternion).invert())
        reach(arm,elbow,.355,wrist,pole)
        const glove=food.sipping?(sip?bottle:cap):noodle.visible?noodle:holding
        const object=s>0?food.chopsticks||food.piece||food.plate:food.cap||food.plate
        if(glove)glove.quaternion.copy(torso.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion)
          .invert().multiply(object.quaternion)
        if(parked){
          reach(thigh,knee,.408,wrist.set(.203*s,.102-hips.position.y,.034),kneePole)
          boot.quaternion.copy(thigh.quaternion).multiply(knee.quaternion).invert()
        }else{
          thigh.rotation.set(-.081,0,s*.07)
          knee.rotation.set(.137,0,0)
          boot.rotation.set(-.049,0,0)
        }
        continue
      }
      arm.rotation.set(s*swing*(.42+run*.36)+.12+slide*.83,0,s*(.157+.04*amount))
      elbow.rotation.set(-.28-run*.9-slide*.6,0,0)
      const lift=Math.max(0,-s*Math.cos(phase))*amount
      thigh.rotation.set(-.06-s*swing*(.4+.34*run)-lift*.28-slide*(s>0?1.3:1.1),0,s*(.058+.11*slide))
      knee.rotation.set(.105+lift*(.62+run*.76)+slide*(s>0?.27:1.65),0,0)
      boot.rotation.set(-(thigh.rotation.x+knee.rotation.x)*.75,0,0)
    }
  }
  return {root,animate}
}
export function explorer(scene,camera,keys,obstacles,lit){
  const {root,animate}=figure(scene,lit)
  const cycle=bicycle(root,lit,true)
  const snacks=new Map()
  let held,turn=0,travelSpeed=0
  function bite(state){
    held?.show(false)
    if(!state?.snack||speed>.1)return null
    const {id,extra,mixed,dipped,topped,glazed}=state.snack,key=foodKey(state.snack)
    if(!snacks.has(key))snacks.set(key,meal(root,lit,id,extra,mixed,dipped,topped,glazed))
    held=snacks.get(key)
    held.show(true)
    return held
  }
  cycle.visible=false
  let path=null,destination=null
  let route,yaw,pitch,distance,speed=0,slide=0,facing,coast=0,lock=false,mobility='walk'
  let targetYaw,targetPitch,targetDistance,arm,shoulder=1,side=1
  const pivot=V(0,0,0),spring=V(0,0,0),goal=V(0,0,0),offset=V(0,0,0)
  // A closed-form, critically damped spring stays stable through dropped frames.
  function follow(dt){
    const k=16,decay=Math.exp(-k*dt)
    for(const axis of ['x','y','z']){
      const error=pivot[axis]-goal[axis]
      const impulse=(spring[axis]+k*error)*dt
      pivot[axis]=goal[axis]+(error+impulse)*decay
      spring[axis]=(spring[axis]-k*impulse)*decay
    }
  }
  const shade=document.createElement('canvas')
  shade.width=shade.height=64
  const ctx=shade.getContext('2d'),fade=ctx.createRadialGradient(32,32,1,32,32,31)
  fade.addColorStop(0,'#08090abf');fade.addColorStop(1,'#08090a00')
  ctx.fillStyle=fade;ctx.fillRect(0,0,64,64)
  const contact=mount(root,0,.018,0,new T.PlaneGeometry(1.08,.75),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shade),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }))
  contact.castShadow=false;contact.rotation.x=-Math.PI/2
  const vel=V(0,0,0),move=V(0,0,0),f=V(0,0,0),r=V(0,0,0),pos=root.position
  function halt(){
    vel.setScalar(0);speed=coast=slide=turn=travelSpeed=0
    path=destination=null
  }
  function aim(angle){
    targetYaw=yaw+Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))
  }
  function spawn(id,place){
    const start=trails[id]
    // Trail buttons set a starting point. Every route continues onto the same streets.
    route=trails.city
    yaw=facing=place?.yaw??start.yaw;pitch=start.pitch;distance=4.1
    const [x,z]=place?.approach??start.spawn
    pos.set(x,cityHeight(x,z),z);root.rotation.y=yaw
    halt()
    targetYaw=yaw;targetPitch=pitch;arm=targetDistance=distance
    side=shoulder;spring.setScalar(0);pivot.copy(pos);pivot.y+=1.43
    lock=false
  }
  function place(x,z){
    const clear=(u,v)=>clearStep(pos.x,pos.z,u,v,obstacles)
    if(clear(x,z)){pos.x=x;pos.z=z}
    else if(clear(pos.x,z))pos.z=z
    else if(clear(x,pos.z))pos.x=x
  }
  function walkTo(item,planned){
    halt()
    path=planned?.slice()??directions(pos,item.approach,obstacles)
    if(!path)return false
    destination=item
    return true
  }
  function advance(dt){
    let left=dt*(mobility==='bike'?8:5)
    while(path&&left>0){
      const [x,z]=path[0],dx=x-pos.x,dz=z-pos.z,len=Math.hypot(dx,dz)
      const [u,v]=path[Math.min(path.length-1,3)]
      if(len>.01)aim(Math.atan2(u-pos.x,v-pos.z))
      if(len<=left){
        pos.x=x;pos.z=z;left-=len
        path.shift()
        if(!path.length){
          aim(destination.yaw)
          facing=destination.yaw
          halt()
        }
      }else{
        pos.x+=dx*left/len;pos.z+=dz*left/len
        break
      }
    }
  }
  spawn('city')
  const down=(...codes)=>codes.some(c=>keys.has(c))?1:0
  function update(t,dt,state){
    const lateral=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
    const throttle=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
    const parked=mobility==='bike'&&!!state?.snack&&!throttle&&!lateral&&!path
    const cycling=mobility==='bike'&&!parked
    const braking=cycling&&down('Space')
    if(path&&(lateral||throttle||down('Space')))halt()
    turn=T.MathUtils.damp(turn,cycling?-lateral:0,9,dt)
    if(cycling&&!path)targetYaw+=turn*(throttle<0?-1:1)*dt*(2.28-.073*speed)
    yaw=T.MathUtils.damp(yaw,targetYaw,23,dt)
    pitch=T.MathUtils.damp(pitch,targetPitch,21,dt)
    side=T.MathUtils.damp(side,shoulder,11,dt)
    distance=T.MathUtils.damp(distance,targetDistance,12,dt)
    f.set(Math.sin(yaw),0,Math.cos(yaw));r.set(-f.z,0,f.x)
    move.copy(f).multiplyScalar(throttle).addScaledVector(r,cycling?0:lateral).normalize()
    if(!down('Space'))lock=false
    if(mobility!=='bike'&&!lock&&down('Space')&&coast<=0){lock=true;coast=.82;vel.copy(move.lengthSq()?move:f).multiplyScalar(7)}
    coast=Math.max(0,coast-dt)
    if(coast>0)vel.multiplyScalar(Math.exp(-dt*1.28))
    else {
      const sprint=mobility==='bike'?10:6
      const walk=mobility==='bike'?4.8:2.08
      const rate=cycling?(braking?23:throttle?6:4.5):13
      const pace=braking?0:cycling&&throttle<0?2.2:down('ShiftLeft','ShiftRight')?sprint:walk
      vel.lerp(move.multiplyScalar(pace),1-Math.exp(-dt*rate))
    }
    const [x0,x1,z0,z1]=route.bounds,x=pos.x,z=pos.z
    const navigating=!!path
    if(path)advance(dt)
    else place(x+vel.x*dt,z+vel.z*dt)
    pos.y=cityHeight(pos.x,pos.z)
    speed=Math.hypot(pos.x-x,pos.z-z)/Math.max(.0001,dt)
    if(cycling&&!navigating)facing=yaw
    else if(speed>.1&&(!navigating||path))facing=Math.atan2(pos.x-x,pos.z-z)
    const angle=facing-root.rotation.y
    root.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*14))
    slide=T.MathUtils.damp(slide,coast>0?1:0,14,dt)
    cycle.visible=mobility==='bike'
    travelSpeed=speed*(throttle<0?-1:1)
    if(cycle.visible){
      if(navigating)turn=T.MathUtils.damp(turn,clamp(Math.sin(angle)*1.9,-1,1),15,dt)
      cycle.roll(travelSpeed*dt,turn)
    }
    const food=bite(cycling?null:state),eating=food?biteLift(state.age):0
    animate(t,dt,speed*(1-slide),slide,cycling?cycle.controls:null,turn*clamp(speed/3,0,1),food,state?.age,parked)
    const sprint=clamp((speed-2)/4,0,1)
    goal.copy(pos).addScaledVector(vel,.058)
    goal.y+=1.43-slide*.28+sprint*.06
    follow(dt)
    const shoulderOffset=(Math.min(camera.aspect*.44,.62)+.22*eating)*side
    goal.copy(pivot).addScaledVector(r,shoulderOffset)
    offset.copy(f).multiplyScalar(-Math.cos(pitch));offset.y=-Math.sin(pitch)
    if(eating){
      // Arc around the free shoulder to keep the hands and face in view.
      const a=root.rotation.y+side*(Math.PI-2.05)
      offset.lerp(move.set(Math.sin(a),.21,Math.cos(a)),eating).normalize()
      goal.lerp(move.copy(pos).add(V(0,1.356,.0)).addScaledVector(f,.18),eating)
    }
    let extension=T.MathUtils.lerp(distance+.38*sprint,1.47,eating)
    // Retract quickly at a bank, rail or hillside and recover gently.
    for(let i=1;i<=15;i++){
      const t=extension*i/15
      const x=goal.x+offset.x*t,z=goal.z+offset.z*t
      let floor=terrain(x,z)
      if(x>=x0-.25&&x<=x1+.25&&z>=z0&&z<=z1)floor=Math.max(floor,route.height(x,z))
      floor=Math.max(floor,obstacles.height(x,z,.14))
      if(Math.abs(x)<55&&z>2.22&&z<4.62)
        floor=Math.max(floor,9.33+((z<2.62||z>4.28)?1.05:0))
      if(goal.y+offset.y*t<floor+.25){
        extension=Math.max(.72,t-.32)
        break
      }
    }
    arm=Math.min(extension,T.MathUtils.damp(arm,extension,7,dt))
    camera.position.copy(goal).addScaledVector(offset,arm)
    camera.position.y=Math.max(camera.position.y,terrain(camera.position.x,camera.position.z)+.34,pos.y+.43)
    camera.lookAt(goal)
    const lens=T.MathUtils.damp(camera.fov,(camera.aspect<1?69:54)+sprint*5,7,dt)
    if(Math.abs(camera.fov-lens)>.002){camera.fov=lens;camera.updateProjectionMatrix()}
    return eating?camera.position.distanceTo(goal):camera.position.distanceTo(pos)
  }
  return {root,spawn,update,walkTo,halt,
    position(){return pos},
    get speed(){return speed},
    get rider(){return cycle.visible?bikeLane(pos,root.rotation.y,travelSpeed):null},
    get destination(){return destination},
    get path(){return path},
    setMobility(value){mobility=value==='bike'?'bike':'walk'},
    setVisible(value){root.visible=value},
    swap(){shoulder*=-1},
    drag(dx,dy){targetYaw-=dx*.004;targetPitch=clamp(targetPitch-dy*.003,-1.03,.32)},
    zoom(delta){targetDistance=clamp(targetDistance+delta,2.15,6.6)}
  }
}
