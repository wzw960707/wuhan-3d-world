import {MathUtils} from 'three'
import {Batch,V,movingGroup} from './build.js'

// Counter coordinates, in metres. The hand on each side and the receiving
// glove at the front share the radius of the vessel at the contact height.
export function vessel(id){
  if(id==='soda')return {radius:.08,height:.137}
  if(['hotdry','noodles','soup'].includes(id))return {radius:.156,height:.099}
  return {radius:.23,height:.038}
}

export function exchangePose(id,age){
  const {radius,height}=vessel(id)
  const slide=MathUtils.smoothstep(age,.13,.82)
  const collect=MathUtils.smoothstep(age,.39,.89)
  const withdraw=MathUtils.smoothstep(age,.21,.66)
  const z=.36+.506*slide,y=1.013+.071*Math.sin(slide*Math.PI)
  return {slide,collect,withdraw,y,z,receive:V(-.18*(1-collect),y+height+.043-.24*(1-collect),
    z+radius+.036+.79*(1-collect))}
}

// Radial profile of the counter meshes in cuisine.js. Place the last
// phalanx below the lip, including on the much narrower bottle.
export function contactRing(id){
  const {height,radius}=vessel(id)
  const bottle=id==='soda',tray=height<.05
  const y=tray?.024:height
  const surface=bottle?.08:tray?.183+.052*(y-.001)/.036:.093+.1*(y-.018)/.128
  const point=a=>V(Math.sin(a)*(surface+.011),y-height-.043,Math.cos(a)*(surface+.011)-radius-.036)
  return {surface,points:[-1.5,-.5,.5,1.5].map(j=>point(.027*j/surface)),thumb:point(-.082/surface)}
}

// A simulated countertop reader. The price is taken from the very same
// order as the HUD. Only show the green tick after the wallet has committed.
export function checkout(parent,lit,item,board){
  const graphite=0x17212f,glove=0x233143,orange=0xf66013
  const terminal=new Batch(parent,'收款台')
  terminal.box(.438,1.037,.804,.267,.046,.201,graphite)
  terminal.box(.438,1.148,.771,.241,.22,.096,0x285b62,.1)
  terminal.box(.438,1.19,.824,.217,.093,.017,graphite)
  for(let i=-1;i<=1;i++)terminal.box(.438+.041*i,1.102,.824,.022,.022,.013,0x69dad7,.66)
  terminal.finish(lit)
  board(parent,'¥'+item.price,.438,1.19,.835,.196,.08,'#112832',0,'#f2ffe0')
  const mobile=new Batch(parent,'扫码付款')
  mobile.box(0,0,0,.146,.261,.019,graphite)
  mobile.box(0,0,.012,.132,.241,.009,0x18474d,.32)
  mobile.box(0,.102,.019,.041,.005,.005,graphite)
  mobile.box(0,-.103,.019,.05,.005,.005,0xc5e3dd,.5)
  // Palm behind the phone, curled fingertips on the bezel and thumb
  // along the near edge. All pieces move with the same wrist transform.
  mobile.box(.037,-.042,-.039,.146,.141,.056,glove)
  for(let j=0;j<4;j++){
    const y=.027-j*.032
    mobile.beam(V(-.009,y,-.045),V(-.077,y,-.019),.026,glove)
    mobile.beam(V(-.077,y,-.019),V(-.072,y,.012),.025,graphite)
  }
  mobile.beam(V(.102,-.076,-.021),V(.076,-.04,.028),.041,glove)
  mobile.beam(V(.076,-.04,.028),V(.055,-.002,.026),.034,graphite)
  mobile.beam(V(.078,-.105,-.014),V(.347,-.48,.418),.143,orange,.1)
  mobile.beam(V(.084,-.105,-.014),V(.117,-.16,.042),.136,graphite)
  const phone=movingGroup(mobile.finish(lit))
  board(phone,'¥'+item.price,0,.052,.019,.115,.071,'#18474d',0,'#e8fff8')
  const ok=new Batch(phone,'到账')
  ok.beam(V(-.029,-.031,.023),V(-.009,-.052,.023),.012,0x77ffb1,2)
  ok.beam(V(-.009,-.052,.023),V(.032,-.007,.023),.012,0x77ffb1,2)
  const paid=ok.finish(lit)
  const scan=new Batch(phone,'支付确认')
  for(let j=-3;j<=3;j++)scan.box(.012*j,-.034,.022,j%2?.007:.003,.052,.005,0x93e8fa,.7)
  const code=scan.finish(lit)
  const palm=new Batch(parent,'接餐手套')
  const {points,thumb}=contactRing(item.id)
  palm.box(-.023,-.009,.056,.131,.079,.094,glove)
  // A box centred on the contact point cuts through a widening dish.
  // Align the pad tangent to the vessel, with its knuckle farther out.
  const {radius,height}=vessel(item.id)
  function fingertip(joint,tip){
    const angle=Math.atan2(tip.x,tip.z+radius+.036)
    const outer=tip.clone().add(V(.012*Math.sin(angle),-.004,.012*Math.cos(angle)))
    palm.beam(joint,outer,.018,graphite)
    palm.box(tip.x+.004*Math.sin(angle),tip.y,tip.z+.004*Math.cos(angle),
      .019,height<.05?.008:.013,height>.115?.028:.017,0x415265,.1,angle)
  }
  for(const tip of points){
    const joint=V(tip.x,tip.y-.008,.012)
    palm.beam(V(tip.x,-.023,.064),joint,.023,glove)
    fingertip(joint,tip)
  }
  const knuckle=V(-.092,-.009,.005)
  palm.beam(V(-.077,.003,.056),knuckle,.034,glove)
  fingertip(knuckle,thumb)
  palm.beam(V(-.056,-.027,.069),V(-.352,-.245,.871),.15,orange,.08)
  palm.beam(V(-.056,-.027,.069),V(-.087,-.046,.155),.135,graphite)
  palm.beam(V(-.098,-.058,.189),V(-.105,-.063,.208),.155,0xe1dcca,.24)
  const hand=movingGroup(palm.finish(lit))
  return (active,served,pose)=>{
    const {withdraw,collect,receive}=pose
    phone.visible=active&&withdraw<1
    paid.visible=served
    code.visible=!served
    phone.rotation.set(-.32-.48*withdraw,-.18,.06,'YXZ')
    phone.position.set(.454+.32*withdraw,1.335-.46*withdraw,1.285+.52*withdraw)
    hand.visible=served&&collect>0
    hand.rotation.set(-.22*(1-collect),-.34*(1-collect),.18*(1-collect))
    hand.position.copy(receive)
  }
}

// Orbit the actual serving from the customer's side. The vendor, lintel
// and payment reader stay beyond the arc. Leave room for falling garnish.
export function dishView(item,aspect,yaw,pitch){
  const [x,z]=item.point
  const soda=item.id==='soda'
  const target=V(x-.36,2.873+(soda?.246:.164),z)
  const radius=1.04
  const a=MathUtils.clamp(yaw,-.76,.76)
  const b=MathUtils.clamp(pitch,soda?.23:.42,soda?.81:1.14)
  const eye=V(-Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
    .multiplyScalar(radius).add(target)
  const fov=2*Math.atan(Math.max(.354,(soda?.237:.375)/aspect)/radius)*180/Math.PI
  return {eye,target,fov}
}
