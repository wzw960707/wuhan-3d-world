import * as T from 'three'
import {Batch,V,clamp} from './build.js'
import {portrait,relaxedHand} from './portrait.js'
import {reach} from './kinematics.js'

const smooth=T.MathUtils.smoothstep
const turn=(a,b,t)=>a+t*Math.atan2(Math.sin(b-a),Math.cos(b-a))
const kneePole=V(0,0,1)
export function passenger(parent,lit,coat=0xff6318,explorer=false,luggage=null){
  const b=new Batch(parent,explorer?'乘客 · 橙色冲锋衣':'同车乘客')
  const navy=0x253147,skin=0xe9b083,hair=coat%2?0x281f22:0x4b3527
  b.cyl(0,.27,0,.219,.174,.57,12,coat,.08)
  b.cyl(0,.572,0,.09,.09,.15,10,skin,.06)
  if(explorer)b.cyl(0,.706,0,.124,.094,.236,12,navy,.1)
  else portrait(b,0,.706,0,skin,hair,coat)
  b.cyl(0,.81,-.019,.087,.151,.118,12,explorer?coat:hair)
  b.box(0,.717,-.084,.22,.19,.105,explorer?coat:hair)
  if(explorer){
    b.box(0,.731,.101,.222,.07,.069,0x2a7394,.34)
    b.box(0,.284,.197,.016,.48,.012,navy)
  }else{
    if(coat%2)b.box(0,.534,.143,.285,.089,.08,0xebbd75,.13)
    else b.box(0,.839,.051,.253,.047,.286,coat,.1)
  }
  // Keep bags on the coat so their straps lean with the passenger.
  // A commuter's slim pack fits between the shoulders in a door lane.
  if(luggage==='pack'){
    for(const s of [-1,1]){
      b.beam(V(s*.108,.31,-.221),V(s*.122,.55,-.094),.035,navy)
      b.beam(V(s*.122,.55,-.094),V(s*.122,.56,.096),.035,navy)
      b.beam(V(s*.122,.56,.096),V(s*.131,.198,.15),.033,navy)
    }
    b.box(0,.297,-.219,.284,.33,.121,0x255063)
    b.box(0,.241,-.287,.247,.164,.042,0x193742)
    b.box(0,.303,-.31,.229,.011,.008,0xffd58a,.43)
    b.box(.056,.277,-.318,.021,.049,.009,0xc6712a)
  }else if(luggage==='satchel'){
    b.box(0,.135,.274,.26,.202,.14,0x955531,.09)
    b.box(0,.181,.351,.267,.116,.02,0xb47043,.14)
    b.box(0,.127,.366,.042,.043,.012,0xffd481,.48)
    for(const s of [-1,1])b.beam(V(s*.095,.227,.265),V(s*.062,.282,.264),.018,0x542e22)
    b.box(0,.282,.265,.131,.018,.018,0x542e22)
  }else if(luggage==='book'){
    for(const s of [-1,1]){
      b.box(s*.066,.127,.279,.137,.025,.167,0x344354,.12,s*.17)
      b.box(s*.066,.147,.279,.128,.017,.152,0xe8d4a3,.32,s*.17)
      for(let i=0;i<5;i++)b.box(s*.066,.156,.24+i*.019,.081,.002,.007,0x864533,.04,s*.17)
    }
  }
  const root=b.finish(lit)
  if(luggage)root.userData.luggage=luggage
  const limbs=[-1,1].map(side=>{
    const thigh=new Batch(root,'大腿')
    thigh.cyl(0,-.2,0,.103,.079,.422,9,navy)
    const hip=thigh.finish(lit)
    hip.position.x=side*.095
    const shin=new Batch(hip,'小腿')
    shin.cyl(0,-.2,0,.08,.056,.412,8,navy)
    const knee=shin.finish(lit)
    knee.position.y=-.4
    const shoe=new Batch(knee,'鞋底')
    shoe.box(0,0,.038,.142,.116,.234,0x1c2028)
    shoe.box(0,-.05,.038,.143,.016,.235,0x45454a)
    const foot=shoe.finish(lit)
    foot.position.y=-.405
    const sleeve=new Batch(root,'上臂')
    sleeve.cyl(0,-.146,0,.077,.058,.328,8,coat)
    const arm=sleeve.finish(lit)
    arm.position.set(.176*side,.5,0)
    const forearm=new Batch(arm,'前臂')
    forearm.cyl(0,-.14,0,.061,.046,.298,8,coat)
    const elbow=forearm.finish(lit)
    elbow.position.y=-.304
    const palm=new Batch(elbow,'手掌')
    relaxedHand(palm,side,explorer?navy:skin)
    const hand=palm.finish(lit)
    hand.position.y=-.326
    let grip
    if(explorer){
      // Local Y follows the actual rail. Leave a clear bore through
      // the glove, with the thumb opposing four curled fingertips.
      const fingers=new Batch(elbow,'扶握')
      fingers.box(.057,0,0,.036,.098,.089,navy)
      for(let j=0;j<4;j++){
        const y=(j-1.5)*.023
        const at=t=>V(.049*Math.cos(t),y,side*.049*Math.sin(t))
        for(let k=0;k<5;k++)fingers.beam(at(k*.61),at((k+1)*.61),.018,navy)
      }
      fingers.beam(V(.05,.017,0),V(.024,.043,-side*.05),.022,0x405568)
      fingers.beam(V(.024,.043,-side*.05),V(-.024,.038,-side*.05),.021,navy)
      grip=fingers.finish(lit)
      grip.position.copy(hand.position)
      grip.visible=false
    }
    return {side,hip,knee,foot,arm,elbow,hand,grip,shoulder:arm.position.clone(),rest:arm.quaternion.clone(),pole:V(.54*side,-.65,-.83)}
  })
  const target=V(),grip=V(),inverse=new T.Quaternion(),incline=new T.Quaternion()
  const across=V(1,0,0),vertical=V(0,1,0)
  const basis=new T.Matrix4(),tangent=V(),radial=V(),normal=V(),frame=new T.Quaternion()
  function pose(x,y,z,yaw,sit=1,stride=0,support=null,surface=null,axis=null,steering=null,feet=null){
    upper.rotation.set(0,0,0)
    for(const {arm,shoulder} of limbs)arm.position.copy(shoulder)
    let hipY=y+.858-.032*Math.abs(stride)+(.595-.858)*sit
    // Solve the planted leg first. Lower the pelvis a little on the
    // downhill stride rather than requesting an unreachable ankle pose.
    const c=Math.cos(yaw),s=Math.sin(yaw)
    for(const limb of limbs){
      const step=limb.side*stride
      const foot=feet?.[limb.side]
      const offset=limb.hip.position.x
      const lateral=foot?(foot.x-x)*c-(foot.z-z)*s:offset
      const advance=foot?(foot.z-z)*c+(foot.x-x)*s:.17*step+.34*sit
      const ankleZ=foot?.z??z+c*advance-s*offset
      const ankleX=foot?.x??x+s*advance+c*offset
      const contact=surface?.(ankleZ,foot?.yaw??yaw,ankleX)
      const lift=foot?.lift??.081*Math.max(0,step)*(1-sit)
      limb.ankle=(contact?.height??y+.058)+lift
      if(lift&&contact?.swingHeight){
        const clearance=contact.swingHeight-contact.height
        limb.ankle+=clearance*smooth(lift,0,.036)
      }
      limb.pitch=contact?.pitch??0
      limb.turn=(foot?.yaw??yaw)-yaw
      limb.advance=advance
      limb.lateral=lateral
      hipY=Math.min(hipY,limb.ankle+Math.sqrt(.8049**2-advance**2-(lateral-offset)**2))
    }
    root.position.set(x,hipY,z)
    root.rotation.y=yaw
    inverse.copy(root.quaternion).invert()
    let hand=0,weight=0
    if(support){
      grip.copy(support).sub(root.position).applyQuaternion(inverse)
      hand=Math.sign(grip.x)
      weight=(1-sit)*(1-smooth(grip.distanceTo(limbs[hand>0?1:0].arm.position),.554,.693))
    }
    for(const {side,hip,knee,foot,arm,elbow,rest,pole,ankle,pitch,advance,lateral,turn,hand:palm,grip:fingers} of limbs){
      const step=feet?clamp(advance/.21,-1,1):side*stride
      target.set(lateral,ankle-hipY,advance)
      reach(hip,knee,.405,target,kneePole)
      foot.quaternion.copy(hip.quaternion).multiply(knee.quaternion).invert()
      if(pitch)foot.quaternion.multiply(inverse).multiply(incline.setFromAxisAngle(across,-pitch)).multiply(root.quaternion)
      if(turn)foot.quaternion.multiply(incline.setFromAxisAngle(vertical,turn))
      target.set(side*(.242-.078*sit),-.033+.13*sit,.084+.18*sit-.152*step)
      // Once the fingers close, pin the palm exactly to the support.
      // A residual fraction of the arm swing can miss a narrow pole.
      if(hand===side)target.lerp(grip,weight>.995?1:weight)
      if(steering)target.copy(steering(side)).sub(root.position).applyQuaternion(inverse)
      reach(arm,elbow,.326,target,pole)
      rest.copy(arm.quaternion)
      if(!fingers)continue
      fingers.visible=hand===side&&weight>.995
      palm.visible=!fingers.visible
      if(!fingers.visible)continue
      frame.copy(root.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion)
      if(axis)tangent.copy(axis).normalize()
      else tangent.set(0,1,0)
      radial.set(0,1,0).applyQuaternion(frame)
      normal.crossVectors(radial,tangent)
      if(normal.lengthSq()<1e-8)normal.crossVectors(across,tangent)
      normal.normalize()
      radial.crossVectors(tangent,normal)
      fingers.quaternion.setFromRotationMatrix(basis.makeBasis(radial,tangent,normal))
        .premultiply(frame.invert())
    }
  }
  // Lean the coat, head and arms around the seated pelvis. Feet and seat
  // stay in vehicle space. Convert vehicle acceleration to the seat yaw.
  const upper=root.children.find(n=>n.isMesh)
  upper.name='乘客 · 上身'
  if(explorer){
    const pack=new Batch(upper,'乘客 · 双肩包')
    // Both straps pass over the coat. The high-visibility piping stays
    // with the pack during the seat turn and braking sway.
    for(const s of [-1,1]){
      pack.beam(V(s*.097,.44,-.207),V(s*.126,.566,-.081),.038,navy)
      pack.beam(V(s*.126,.566,-.081),V(s*.129,.566,.102),.039,navy)
      pack.beam(V(s*.129,.566,.102),V(s*.123,.411,.176),.038,navy)
      pack.beam(V(s*.123,.411,.176),V(s*.126,.155,.148),.035,navy)
      pack.box(s*.125,.36,.176,.04,.045,.013,0xd9ba83,.25)
    }
    pack.box(0,.29,-.203,.306,.373,.106,0x273f50)
    pack.box(0,.218,-.268,.281,.161,.039,0x1c3041)
    pack.box(0,.273,-.291,.241,.016,.009,0xdde8e1,.63)
    pack.box(.072,.245,-.298,.014,.052,.01,0xffac48,.29)
    pack.finish(lit)
  }
  function sway(fore,lateral=0){
    const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y)
    upper.rotation.set(fore*c+lateral*s,0,fore*s-lateral*c)
    for(const {arm,shoulder,rest} of limbs){
      arm.position.copy(shoulder).applyQuaternion(upper.quaternion)
      arm.quaternion.copy(rest).premultiply(upper.quaternion)
    }
  }
  return {root,pose,sway}
}

// Arc length, rather than the index of a waypoint, drives both feet and
// heading. Ease around a corner before reaching it, then turn into the seat.
export function sampleTransfer(points,t,end,seatYaw){
  let total=0
  const lengths=[],headings=[]
  for(let i=1;i<points.length;i++){
    const [x,y,z]=points[i-1],[u,v,w]=points[i]
    const d=Math.hypot(u-x,v-y,w-z)
    lengths.push(d)
    headings.push(Math.atan2(u-x,w-z)+(end?Math.PI:0))
    total+=d
  }
  const distance=total*clamp(t/.89,0,1)
  let i=0,d=distance
  while(i<lengths.length-1&&d>lengths[i])d-=lengths[i++]
  const f=d/lengths[i]
  const [x,y,z]=points[i],[u,v,w]=points[i+1]
  let angle=headings[i]
  const edge=Math.min(.29,lengths[i]*.5)
  // The final approach has no outgoing bend. Give the shoulders the
  // full available arc to turn before sitting down with a backpack.
  const entry=i===lengths.length-1?Math.min(.29,lengths[i]):edge
  if(i>0)angle=turn(angle,headings[i-1],.5*(1-smooth(d,0,entry)))
  if(i<headings.length-1)angle=turn(angle,headings[i+1],.5*smooth(d,lengths[i]-edge,lengths[i]))
  const sit=smooth(t,.878,1)
  // Resolve the 180° seat turn once against the last segment. Recomputing
  // the shortest angle mid-corner can flip its sign in the metro aisle.
  const last=headings.at(-1)
  const yaw=t<.78?angle:T.MathUtils.lerp(turn(last,angle,1),turn(last,seatYaw,1),smooth(t,.78,.947))
  const stride=Math.sin(distance*Math.PI/.61)*smooth(t,0,.065)*(1-smooth(t,.6764,.7832))*(end?-1:1)
  return {x:x+(u-x)*f,y:y+(v-y)*f,z:z+(w-z)*f,yaw,sit,stride,distance,total}
}

// At the midpoint of each stance the pelvis passes the planted ankle.
// Sample that anchor in platform or vehicle space, including its heading.
// Both shoes are still at a stop. No dependence on a previous frame, so
// reverse trips, skipped frames and resuming after a pause use the same pose.
export function footfalls(path,sample,end,seatYaw,side=1,offset=0,seating=false){
  const {distance,total}=sample
  const progress=distance/total
  if(seating&&progress>=.88)return null
  const count=Math.max(2,Math.ceil(total/.47))
  const q=progress*count,j=Math.round(q)
  const start=Math.max(0,j-.5),stop=Math.min(count,j+.5)
  const t=clamp((q-start)/(stop-start),0,1),f=smooth(t,0,1)
  const plant=j%2?1:-1
  const anchor=(index,leg)=>{
    const p=sampleTransfer(path,.89*clamp(index/count,0,1),end,seatYaw)
    const yaw=side*p.yaw
    return {x:side*p.x+leg*.095*Math.cos(yaw),z:offset+p.z-leg*.095*Math.sin(yaw),yaw}
  }
  const a=anchor(j-1,-plant),b=anchor(j+1,-plant)
  const feet={}
  feet[plant]={...anchor(j,plant),lift:0}
  feet[-plant]={x:T.MathUtils.lerp(a.x,b.x,f),z:T.MathUtils.lerp(a.z,b.z,f),
    yaw:turn(a.yaw,b.yaw,f),lift:.089*Math.sin(Math.PI*t)**2}
  // Release the stance smoothly to turn and sit, before the pelvis drops.
  if(seating&&progress>.76){
    const u=smooth(progress,.76,.88)
    for(const leg of [-1,1]){
      const foot=feet[leg],d=leg*sample.stride
      const x=sample.x+leg*.095*Math.cos(sample.yaw)+.17*d*Math.sin(sample.yaw)
      const z=sample.z-leg*.095*Math.sin(sample.yaw)+.17*d*Math.cos(sample.yaw)
      foot.x=T.MathUtils.lerp(foot.x,x,u)
      foot.z=T.MathUtils.lerp(foot.z,z,u)
      foot.lift*=1-u
      foot.yaw=turn(foot.yaw,sample.yaw,u)
    }
  }
  return feet
}

export function transfer(actor,{passenger:t,end},points,seatYaw,rail,surface,axis){
  const sample=sampleTransfer(points,t,end,seatYaw)
  const {x,y,z,yaw,sit,stride}=sample
  actor.pose(x,y,z,yaw,sit,stride,rail?.(sample),surface,axis?.(sample),null,
    footfalls(points,sample,end,seatYaw,1,0,true))
}
