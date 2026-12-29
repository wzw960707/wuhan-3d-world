import {guidePanels} from './guide-panels.js'
import {Group,MeshBasicMaterial} from 'three'
import {Batch,V,clamp} from './build.js'

// Keep the observer attached to the seat. Angles are measured in the
// carriage frame so steering, bridge gradients and the tide still apply.
const limits={bus:[-1.17,1.24],metro:[-1.09,.69],ferry:[-1.47,1.47]}
export function glance(eye,target,look){
  if(!look||!look.x&&!look.y)return
  target.sub(eye)
  const length=target.length(),yaw=Math.atan2(target.x,target.z)+look.x
  const pitch=Math.asin(target.y/length)+look.y
  target.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    .multiplyScalar(length).add(eye)
}

export function passengerView(){
  const goal=V(),angle=V()
  let enabled=false
  function reset(){angle.setScalar(0);goal.setScalar(0)}
  return {
    get enabled(){return enabled},
    set(value){enabled=value;reset()},
    centre(){goal.setScalar(0)},
    turn(kind,x,y){
      if(!enabled)return
      goal.x=clamp(goal.x+x,...limits[kind])
      goal.y=clamp(goal.y+y,-.38,.41)
    },
    update(dt,reduced){
      angle.lerp(goal,reduced?1:1-Math.exp(-13*dt))
      if(angle.distanceToSquared(goal)<1e-8)angle.copy(goal)
      return angle
    }
  }
}

// Each mounting faces into the cabin. Put the lens on the same side
// as the lettering, inside the nearest rail or row of hanging straps.
const displays={
  bus:[0,2.586,3.654,Math.PI,1.6,.235,1.68],
  ferry:[0,3.54,-4.162,Math.PI,2.24,.346,1.54],
  metro:[-1.558,2.369,0,Math.PI/2,2.45,.32,.801]
}

export function screenView(kind,aspect,eye,target){
  const [x,y,z,yaw,w,,distance]=displays[kind]
  target.set(x,y-.164*w,z)
  eye.set(distance*Math.sin(yaw),-.105,distance*Math.cos(yaw)).add(target)
  return 2*Math.atan(w*Math.max(.345,.604/aspect)/distance)*180/Math.PI
}

// The opt-in boarding shot stays on the lit validator until the fare
// registers. Cut inside the door for the handrail, without interpolating
// the camera through the bodywork. All poses are in vehicle coordinates.
export function gateView(item,passenger,aspect,eye,target){
  const side=item.reverse?-1:1
  const ticket=passenger<.28
  if(item.kind==='metro'){
    if(ticket){
      eye.set(.84,2.24,-1.25)
      target.set(1.57,2.42,-1.69)
    }else{
      eye.set(-.34,1.58,-.78)
      target.set(.855,1.214,-1.555)
    }
  }else if(item.kind==='ferry'){
    if(ticket){
      eye.set(1.86,2.37,-5.485)
      target.set(1.52,2.644,-4.166)
    }else{
      const track=clamp((passenger-.32)/.53,0,1)
      eye.set(2.95+track,2.79,-5.94+5.1*track)
      target.set(.64,2.03,-4.42+4.03*track)
      target.x+=1.18*clamp(track*2.6,0,1)
    }
  }else if(ticket){
    eye.set(2.29*side,2.35,-.207)
    target.set(1.19*side,2.728,0)
  }else{
    eye.set(-.37*side,1.99,1.862)
    target.set(.646*side,1.603,.718)
  }
  const width=item.kind==='metro'?.797:.543
  const tangent=ticket?width/eye.distanceTo(target):.508
  return 2*Math.atan(tangent*Math.max(1,1/aspect))*180/Math.PI
}

export function announcement(stop,{end,doors,speed,move,paid}){
  const destination=stop.destinationName
  if(!paid)return stop.line+' → '+destination+' · ¥'+stop.fare
  if(!end){
    if(doors>0)return (stop.kind==='ferry'?'即将离岸':'即将发车')+' · '+destination
    return (stop.kind==='ferry'?'下一码头':'下一站')+' · '+destination
  }
  if(move===1)return (stop.kind==='ferry'?'靠岸':'到站')+' · '+destination
  if(speed<1){
    const side=stop.kind==='ferry'?'船头离船':stop.kind==='metro'||stop.reverse?'右侧开门':'左侧开门'
    return destination+' · '+side
  }
  return stop.line+' → '+destination
}

// Illuminate each segment as it is passed, keeping the marker still
// during boarding. Redraw the enamel text only at a change of message.
export function routeDisplay(parent,board,kind){
  const [x,y,z,yaw,w,h]=displays[kind]
  const root=new Group()
  root.name='车船 · 报站屏'
  root.position.set(x,y,z)
  root.rotation.y=yaw
  parent.add(root)
  const rail=new Batch(root,'线路 · 灯带')
  rail.box(0,0,-.032,w+.06,h+.115,.044,0x101e2b)
  // Keep the display above people turning off the gangway, mounted to
  // the aft canopy instead of the cabin wall behind the boarding queue.
  if(kind==='ferry')for(const side of [-1,1]){
    rail.box(side*.934,-.31,-.07,.055,.649,.044,0x495b5f)
    rail.box(side*.934,-.555,-.144,.145,.055,.228,0x486363)
  }
  rail.box(0,-h/2-.023,0,w*.91,.012,.012,0x657682)
  for(let i=-6;i<=6;i++)rail.box(w*.075*i,-h/2-.023,.004,.017,.022,.018,0x9bb6ae)
  rail.finish(new MeshBasicMaterial({vertexColors:true}))
  const marker=new Batch(root,'线路 · 位置')
  marker.box(0,0,0,.076,.032,.015,0xffba5c)
  const lights=new MeshBasicMaterial({color:0xffc15a})
  const pin=marker.finish(lights)
  pin.children[0].castShadow=false
  const strip=new Batch(root,'线路 · 已行驶')
  strip.box(.45*w,0,0,.9*w,.013,.008,0x81fcda)
  const trail=strip.finish(new MeshBasicMaterial({color:0x54efca}))
  trail.children[0].castShadow=false
  trail.position.set(-.45*w,-h/2-.023,.017)
  const transfers=guidePanels(root,w,-h/2-.126*w,.055)
  let sign
  return (stop,motion,state)=>{
    transfers.update(state?.screen?state.walks:null,null,state?.connection)
    const message=announcement(stop,motion)
    if(root.userData.message!==message){
      root.userData.message=message
      sign=board(root,message,0,.022,0,w,h,'#102634',0,kind==='ferry'?'#ffdc9e':'#affbec',sign)
      sign.name=stop.line+' → '+stop.destinationName
    }
    trail.visible=motion.move>0
    trail.scale.x=motion.move
    pin.position.set((motion.move-.5)*w*.90,-h/2-.023,.025)
    lights.color.setHex(motion.clear?0x5affad:0xffb755).multiplyScalar(2.2)
  }
}

// Guide lights sit on the actual threshold, including the pitch of the
// gangway. Keep amber arrows pointing out while people are alighting.
export function thresholdLights(parent,kind){
  const ferry=kind==='ferry'
  const root=new Group()
  root.name='通道 · 地面导向'
  parent.add(root)
  const paint=new MeshBasicMaterial()
  const marks=new Batch(root,'通道 · 箭头')
  for(const side of [-1,1]){
    const x=side*(ferry?.46:kind==='bus'?.33:.57)
    const n=ferry?4:1
    for(let i=0;i<n;i++){
      const z=ferry?(i-1.5)*.48:0
      for(const s of [-1,1])marks.beam(V(x+.081*s,0,z-.046),V(x,0,z+.046),.038,0xffffff,0,.006)
    }
  }
  marks.finish(paint).children[0].castShadow=false
  return (motion,side=1)=>{
    const outward=motion.end||!motion.clear
    root.visible=motion.doors===1
    if(!root.visible)return
    root.position.set(kind==='metro'?1.59:0,ferry?.014:kind==='bus'?.422:.022,ferry?1.21:0)
    root.rotation.y=(ferry?0:Math.PI/2*side)+(outward?0:Math.PI)
    paint.color.setHex(motion.clear?0x53ffbd:0xffa72f).multiplyScalar(1.75)
  }
}

// A reader mounted above the opening (under the aft canopy on the ferry).
// Fare and approval share the same location. An open door is not proof
// of payment, only a paid departure may light the tick.
export function fareDisplay(parent,board,kind){
  const metro=kind==='metro',ferry=kind==='ferry'
  const reader=new Group()
  reader.name='检票 · 票价'
  parent.add(reader)
  const panel=new Batch(reader,'检票 · 灯箱')
  const size=metro?.952:ferry?.738:.775
  const height=metro?.247:ferry?.264:.172
  panel.box(0,0,-.042,size+.041,height+.032,.067,0x142431)
  if(metro)for(const x of [-.32,.32])panel.box(x,.152,-.045,.033,.174,.046,0x52606c)
  if(ferry)for(const x of [-.24,.24])panel.box(x,.168,-.049,.048,.104,.079,0x647785)
  const casing=new MeshBasicMaterial({vertexColors:true})
  panel.finish(casing).children[0].castShadow=false
  const check=new Batch(reader,'检票 · 已付')
  check.beam(V(-.097,.002,.006),V(-.036,-.058,.006),.029,0xffffff)
  check.beam(V(-.036,-.058,.006),V(.088,.058,.006),.029,0xffffff)
  const green=new MeshBasicMaterial({color:0x56ffad})
  green.color.multiplyScalar(2)
  const paid=check.finish(green)
  paid.children[0].castShadow=false
  let fare,price
  return (stop,motion,side=1)=>{
    reader.visible=!motion.end
    if(!reader.visible)return
    // Hang beside the entrance, leaving the landing and the rider's turn
    // unobstructed. The brackets overlap the underside of the actual roof.
    if(ferry)reader.position.set(1.52,2.644,-4.166)
    // Mount beside the destination board, on the carriage side of the
    // doorway. A platform mounting is hidden behind that board.
    else if(metro)reader.position.set(1.57,2.42,-1.69)
    else reader.position.set(side*1.19,2.728,0)
    reader.rotation.y=ferry?Math.PI:metro?-Math.PI/2:side*Math.PI/2
    if(fare!==stop.fare){
      fare=stop.fare
      price=board(reader,'票价 ¥'+fare,0,0,0,size,height,'#0b232d',0,'#ffdb87',price)
    }
    // Keep the price legible alongside the green confirmation. Reuse
    // the physical sign and undo both transforms for the next departure.
    paid.visible=motion.paid
    paid.scale.setScalar(.78)
    paid.position.x=-size*.333
    price.scale.x=motion.paid?.662:1
    price.position.x=motion.paid?size*.15:0
  }
}
