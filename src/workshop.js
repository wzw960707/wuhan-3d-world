import * as T from 'three'
import {Batch,V,tau,movingGroup} from './build.js'
import {portrait} from './portrait.js'
import {reach} from './kinematics.js'
import {workByShop,craftCycle} from './crafts.js'
import {workpiece} from './craft-detail.js'
export {workByShop}

const brass=0xffc774,ink=0x233945,wood=0x965134,red=0xb93923,
  ivory=0xffe8c4,skin=0xe6a774,jade=0x438b81
// The centre bay lies between two solid partitions. Its left half opens
// inwards. Keep the worktop, shopkeeper and tools on the right of the door.
// The still parts share the existing near facade, including its shadow map.
export function workshop(b,lit,name,inkColor,index){
  const job=workByShop.get(name)
  if(!job)return
  const pos=V(.338,1.018,-.775)
  const x=pos.x,z=pos.z-(['校表','调焦'].includes(job)?.127:0),coat=[jade,wood,ink,red][index%4]
  b.box(x,.554,z,.704,.869,.414,wood,.21)
  b.box(x, .998,z,.741,.04,.459,brass,.37)
  for(const v of [.29,.57,.85]){
    b.box(x,v,z+.215,.651,.237,.02,inkColor,.28)
    b.box(x,v+.042,z+.235,.118,.019,.025,ivory,.56)
  }
  for(const s of [-1,1]){
    b.box(x+s*.092,.524,-1.29,.144,.809,.169,ink)
    b.box(x+s*.092,.17,-1.241,.151,.102,.246,ink)
  }
  b.cyl(x,1.209,-1.291,.198,.166,.602,10,coat,.27)
  b.box(x,1.246,-1.106,.289,.425,.035,ivory,.27)
  b.box(x,1.359,-1.085,.14,.047,.014,inkColor,.24)
  b.cyl(x,1.523,-1.291,.072,.088,.118,8,skin,.24)
  portrait(b,x,1.657,-1.291,skin,ink,index)
  b.cyl(x,1.767,-1.308,.084,.145,.103,10,ink,.16)
  b.box(x,1.648,-1.393,.223,.188,.084,ink,.14)
  if(['掌勺','揭笼','斟茶'].includes(job)){
    b.cyl(x,1.799,-1.296,.123,.145,.11,10,ivory,.43)
    b.cyl(x,1.762,-1.296,.147,.147,.029,10,inkColor,.43)
  }
  b.beam(V(x-.159,1.451,-1.269),V(.096,1.207,-1.113),.111,coat,.29)
  b.beam(V(.096,1.207,-1.113),V(.113,1.112,-.865),.092,coat,.36)
  b.cyl(.113,1.097,-.829,.047,.051,.092,8,skin,.38)
  // A local pivot on the actual tool drives the hand via two-bone IK.
  const rig=movingGroup(new T.Group())
  rig.name='店内 · '+name
  b.group.parent.add(rig)
  const tool=new Batch(rig,job)
  const pivot=tool.group.position
  pivot.copy(pos)
  let grip,animate
  if(job==='揭笼'){
    for(let j=0;j<3;j++){
      b.cyl(x,1.061+j*.077,z,.171,.171,.075,16,0xd99c57,.31)
      b.cyl(x,1.085+j*.077,z,.174,.174,.012,16,wood,.24)
    }
    for(let j=0;j<5;j++)b.cyl(x+.09*Math.sin(j*tau/5),1.253,z+.09*Math.cos(j*tau/5),.034,.045,.044,8,ivory,.54)
    tool.cyl(0,0,0,.158,.182,.033,16,0xd5a461,.4)
    for(const s of [-1,1])tool.box(s*.041,.034,0,.016,.051,.028,wood)
    tool.box(0,.061,0,.104,.022,.031,wood)
    grip=V(.013,.061,0)
    animate=(node,t,k)=>{pivot.y=1.292+.185*k;node.rotation.z=-.24*k}
  }else if(job==='掌勺'){
    b.cyl(x,1.057,z,.168,.166,.077,12,ink,.13)
    b.cyl(x,1.135,z,.192,.126,.091,16,ink,.21)
    b.cyl(x,1.18,z,.165,.161,.008,16,0x973510,.44)
    for(let j=0;j<10;j++)b.box(x+.124*Math.sin(j*2.4),1.191,z+.124*Math.cos(j*2.4),.035,.026,.019,j%3?red:jade,.54,j)
    tool.cyl(0,0,0,.051,.027,.039,9,ivory,.45)
    tool.beam(V(),V(.096,.263,-.048),.021,brass,.48)
    grip=V(.085,.226,-.042)
    animate=(node,t)=>pivot.set(x+.088*Math.sin(t*2),1.203+.023*Math.sin(t*4),z+.076*Math.cos(t*2))
  }else if(job==='斟茶'){
    b.cyl(.244,1.072,z,.078,.054,.105,12,ivory,.54)
    b.cyl(.244,1.126,z,.068,.068,.006,12,wood,.58)
    // Pour about the spout. Only the stream changes length.
    tool.cyl(.166,0,0,.074,.109,.161,12,jade,.51)
    tool.cyl(.166,.083,0,.052,.079,.025,12,brass,.57)
    tool.beam(V(.112,0,0),V(),.045,jade,.38)
    for(const v of [-.054,.054])tool.box(.265,v,0,.072,.018,.021,brass,.41)
    tool.box(.305,0,0,.019,.119,.024,brass,.45)
    grip=V(.305,0,0)
    const water=new Batch(rig,'茶汤')
    water.cyl(0,-.5,0,.009,.006,1,6,0xffbb55,.88)
    const stream=water.finish(lit)
    animate=(node,t,k)=>{
      pivot.set(.244,1.184+.152*k,z)
      node.rotation.z=k*.695
      stream.position.copy(pivot)
      stream.visible=k>.43
      stream.scale.y=(pivot.y-1.126)*T.MathUtils.smoothstep(k,.43,.68)
    }
  }else if(job==='翻页'){
    b.box(x,1.072,z,.44,.099,.252,ink,.29)
    b.box(x,1.131,z,.425,.027,.241,ivory,.53)
    tool.box(.005,0,0,.01,.01,.221,brass,.4)
    grip=V(.171,.018,-.075)
    pivot.y=1.176
    animate=(node,t,k)=>{node.rotation.z=2.94*k}
  }else if(job==='调焦'){
    b.box(x,1.156,z,.273,.253,.207,ink,.18)
    b.box(x,1.324,z,.191,.082,.125,ink,.12)
    b.box(x,1.325,z+.078,.134,.042,.033,ivory,1.37)
    for(let j=0;j<16;j++){
      const at=n=>V(.107*Math.cos(n*tau/16),.107*Math.sin(n*tau/16),0)
      tool.beam(at(j),at(j+1),.029,j%4?ink:brass,.36,.08)
    }
    tool.box(0,0,-.01,.151,.15,.055,0x499ac3,.8)
    pivot.set(x,1.16,z+.145)
    grip=V(.095,.046,0)
    animate=(node,t,k)=>{node.rotation.z=1.44*k-.72}
  }else if(job==='校表'){
    b.box(x,1.188,z,.349,.342,.137,wood,.28)
    b.box(x,1.193,z+.076,.317,.303,.023,ivory,.63)
    for(let j=0;j<12;j++)b.box(x+.126*Math.cos(tau*j/12),1.193+.126*Math.sin(tau*j/12),z+.092,.016,.016,.01,ink)
    pivot.set(x,1.193,z+.106)
    tool.box(0,.052,0,.02,.136,.021,red,.21)
    tool.box(.033,-.025,0,.083,.019,.022,ink)
    grip=V(0,.111,0)
    animate=(node,t,k)=>{node.rotation.z=-k*2.36}
  }else if(job==='拨弦'){
    b.box(x,1.091,z,.551,.133,.242,wood,.32)
    for(const s of [-1,1])b.box(x+s*.274,1.164,z,.016,.023,.236,brass,.53)
    tool.box(0,0,0,.021,.049,.018,brass,.59)
    grip=V(0,.036,0)
    animate=(node,t)=>pivot.set(x+.112,1.202+.016*Math.sin(t*6),z+.091*Math.cos(t*3))
  }else{
    b.box(x,1.099,z,.367,.16,.263,0xd89d5b,.34)
    for(const u of [-.136,.136])b.box(x+u,1.099,z,.022,.166,.269,ivory,.47)
    b.box(x,1.184,z,.221,.009,.154,ivory,.46)
    tool.box(0,0,0,.088,.036,.082,red,.29)
    tool.cyl(0,.069,0,.041,.025,.113,8,wood,.27)
    grip=V(0,.067,0)
    animate=(node,t,k)=>{pivot.y=1.208+.184*k}
  }
  const prop=tool.finish(lit)
  const socket=new T.Object3D()
  socket.name='握点'
  socket.position.copy(grip)
  prop.add(socket)
  const upper=new Batch(rig,'店员 · 上臂')
  upper.cyl(0,-.152,0,.072,.059,.323,8,coat,.26)
  const shoulder=upper.finish(lit)
  shoulder.position.set(.504,1.463,-1.254)
  const lower=new Batch(shoulder,'店员 · 小臂')
  lower.cyl(0,-.138,0,.057,.045,.292,8,coat,.34)
  lower.cyl(0,-.262,0,.047,.05,.042,8,ivory,.37)
  lower.cyl(0,-.321,0,.043,.045,.09,8,skin,.38)
  const elbow=lower.finish(lit)
  elbow.position.y=-.305
  const target=V(),pole=V(.49,-.78,-.51)
  const respond=workpiece(rig,prop,job,lit,x,z)
  return (now,near,stroke)=>{
    rig.visible=near
    if(!near)return
    const t=((stroke??craftCycle(index,now))-.25)*tau
    const k=T.MathUtils.smoothstep(Math.sin(t),-.8,.8)
    animate(prop,t,k)
    respond(t,k)
    target.copy(socket.position).applyQuaternion(prop.quaternion).add(pivot)
    reach(shoulder,elbow,.321,target,pole)
  }
}
