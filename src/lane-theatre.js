import {guidePanels} from './guide-panels.js'
import {Batch,V,tau,movingGroup} from './build.js'
import {byId,districts} from './streets.js'
import {laneStops,pennants} from './alley.js'
import {directions,walkLength} from './walk.js'
import {crafts} from './crafts.js'

// The viewpoint faces the inside of the lane, towards +Z. The relief's
// local +X therefore points towards the viewer's right and +Z towards them.
export const signs=districts.map(({id,name,food,point})=>{
  const stop=byId.get(laneStops[id]),stall=byId.get(food)
  const pages=[[stop,stall]]
  // Only list real, walkable shop plots. Pair an odd last shop with the
  // local cycle rack, so neither side ever keeps an entry from a prior page.
  const shops=crafts.filter(shop=>shop.district===name)
  if(shops.length%2)shops.push(byId.get('bike-'+id))
  for(let i=0;i<shops.length;i+=2)pages.push(shops.slice(i,i+2))
  return {id:'sign-'+id,kind:'sign',name,point,food:stall,stop,pages}
})
export function nearbySign({x,z}){
  return signs.find(({point:[u,v]})=>Math.abs(x-u)<5.5&&Math.abs(z-v)<9)
}
export function signWalks(sign,position,obstacles,page=0,reverse=false){
  return sign.pages[page].flatMap(item=>{
    const [x,z]=item.approach
    const here=Math.hypot(position.x-x,position.z-z)<.01
    const path=here?[item.approach]:directions(position,item.approach,obstacles)
    // The direction describes the shopfront across the lane, independent
    // of the chosen page slot and the first turn of the walking route.
    const bearing=item.kind==='craft'?(item.side*(reverse?1:-1)<0?'左侧':'右侧'):''
    return path?[{item,path,bearing,metres:Math.ceil(walkLength(position,path))}]:[]
  })
}
export function signView({point:[x,z]},aspect,reverse=false){
  const side=reverse?1:-1
  const eye=V(x-side*.37,3.99,z+4.12+side*4.51),target=V(x,4.81,z+4.12+side*.08)
  const fov=2*Math.atan(Math.max(1.65,2.38/aspect)/eye.distanceTo(target))*180/Math.PI
  return {eye,target,fov}
}

// On the reverse, look down the lane towards -Z. Each building is on
// its own side and row. Leave real gaps in the model at cross streets.
function lanePlan(parent,lit,sign,field,trim){
  const [x,z]=sign.point
  const base=new Batch(parent,'街巷沙盘 · '+sign.name)
  base.group.position.set(x,4.02,z+4.12)
  base.box(0,0,.064,3.84,.802,.028,field,.22)
  for(const side of [-1,1]){
    base.box(0,side*.395,.085,3.87,.024,.018,trim,.71)
    base.box(side*.312,0,.087,.015,.769,.022,trim,.85)
  }
  for(let i=-2;i<=2;i++)base.box(0,i*.146,.085,.035,.085,.014,0xffeed1,.54)
  const slots=new Map()
  for(const shop of sign.pages.slice(1).flat()){
    if(shop.kind!=='craft')continue
    const u=shop.side*.912,v=(z-shop.point[1])*.042
    slots.set(shop,V(u,v,.167))
    base.box(u,v,.098,1.02,.165,.032,ink,.38)
    base.box(u,v+.084,.122,1.081,.024,.062,trim,.48)
    for(let j=-3;j<=3;j++)base.box(u+j*.133,v,.126,.074,.09,.024,j?teal:ivory,.82)
    base.box(shop.side*1.646,v,.094,.201,.018,.032,trim,.67)
  }
  base.finish(lit)
  const lights=[0x72f9ff,0xffb452].map((color,i)=>{
    const b=new Batch(base.group,'亮窗 · '+(i+1))
    for(let j=-3;j<=3;j++)b.box(j*.133,0,0,.091,.115,.021,color,2.36)
    return movingGroup(b.finish(lit))
  })
  return walks=>lights.forEach((light,i)=>{
    const item=walks?.[i]?.item
    light.visible=slots.has(item)
    if(light.visible)light.position.copy(slots.get(item))
  })
}

const ivory=0xffdf97,red=0xb13d21,gold=0xec9c39,teal=0x438681,ink=0x173449
// A small moving cutout under each enamel sign. All rigid scenery shares
// one batch, with a single independent pivot per district.
export function laneTheatre(parent,lit,{id,name,point:[x,z]}){
  const b=new Batch(parent,'走马灯 · '+name)
  const back=b.group
  back.position.set(x,4.02,z+4.12)
  back.rotation.y=Math.PI
  const a=new Batch(back,'活动剪影 · '+name)
  const cool=id==='optics'||id==='eastlake'
  const trim=cool?0x82e6ea:gold
  const field=cool?0x154759:0x632924
  b.box(0,0,0,3.88,.833,.105,ink,.16)
  b.box(0,0,.055,3.77,.768,.012,field,.21)
  for(const s of [-1,1]){
    b.box(1.86*s,.47,0,.064,.167,.07,trim,.34)
    b.box(0,s*.414,.054,3.945,.052,.294,trim,.58)
    b.box(s*1.934,0,.054,.051,.83,.282,trim,.39)
    for(const h of [-.34,.34])b.box(s*1.858,h,.099,.074,.074,.074,ivory,1.24)
    // Receding courses of shophouses with different roof lines.
    for(let j=0;j<5;j++){
      const u=s*(.84+j*.212),h=.14+.155*(1+Math.sin(j*5+x+s))
      b.box(u,h/2-.37,.081,.199,h,.037,j%2?teal:ink,.24)
      b.box(u,h-.36,.107,.214,.022,.044,trim,.42)
      for(let k=0;k<2;k++)b.box(u+.083*(k-.5),h-.43,.11,.039,.068,.024,ivory,.72+.54*k)
    }
    for(let j=0;j<3;j++)b.box(s*(1.31+j*.036),.278-j*.071,.11,.631-.119*j,.021,.028,ivory,.68)
  }
  let motion
  if(id==='hubu'||id==='zhong'){
    if(id==='hubu'){
      for(let j=0;j<5;j++){
        const h=-.22+j*.118,w=.46-.041*j
        b.box(0,h,.104,w,.11,.066,red,.43)
        for(const s of [-1,1]){
          b.beam(V(0,h+.071,.15),V(w*s*.8,h+.006,.15),.045,ivory,1.06)
          b.beam(V(w*s*.8,h+.006,.15),V(w*s*.978,h+.041,.15),.026,gold,.81)
          b.box(s*w*.25,h-.017,.147,.027,.062,.028,gold,.94)
        }
      }
      b.box(0,.318,.117,.025,.123,.045,ivory,1.13)
    }else{
      const arch=i=>V(.74*Math.cos(i*Math.PI/18),-.184+.43*Math.sin(i*Math.PI/18),.117)
      for(let i=0;i<18;i++){
        const p=arch(i)
        b.beam(p,arch(i+1),.061,ivory,.73)
        if(i%2===0)b.box(p.x,p.y+.052,p.z,.019,.127,.019,gold,1)
      }
      for(const s of [-1,1])b.box(s*.72,-.221,.117,.116,.203,.085,ivory,.52)
    }
    for(let j=0;j<7;j++)b.box(.48*(j-3),-.308-.029*(j%2),.135,.364,.022,.021,0x79bed1,1.1)
    a.box(0,0,0,.464,.087,.047,ivory,.97)
    a.box(0,.078,0,.323,.106,.045,red,.78)
    for(let j=-1;j<=1;j++)a.box(.092*j,.082,.029,.054,.055,.017,ivory,1.35)
    a.box(-.052,.164,0,.047,.066,.042,ink,.36)
    for(const s of [-1,1])a.beam(V(s*.224,0,0),V(s*.293,.055,0),.057,trim,1.07)
    motion=(part,t)=>part.position.set(1.406*Math.sin(t*.58),-.238+.023*Math.sin(3*t),.213)
  }else if(id==='liangdao'||id==='optics'){
    const high=id==='optics'
    const rim=(i,r)=>V(Math.sin(i*tau/32)*r,Math.cos(i*tau/32)*r,0)
    for(let i=0;i<32;i++){
      a.beam(rim(i,.311),rim(i+1,.311),.028,trim,1.28)
      if(i%4)continue
      const p=rim(i,.296)
      a.beam(V(),p,.018,ivory,.98)
      a.box(p.x,p.y,.024,.094,.064,.035,high?0xc9ffff:red,1.29)
    }
    if(high){
      for(const s of [-1,1])for(let j=0;j<40;j++){
        const point=i=>V(.75*Math.cos(i*tau/40),.14*Math.sin(i*tau/40)+s*.208*Math.cos(i*tau/40),.122)
        b.beam(point(j),point(j+1),.022,s>0?0xff9082:trim,1.88)
      }
    }else for(const s of [-1,1]){
      b.beam(V(s*.615,-.34,.112),V(s*.489,.241,.112),.021,ivory,1)
      for(let j=0;j<5;j++)for(const q of [-1,1]){
        const p=V(s*(.561-.017*j),-.091+j*.078,.118)
        b.beam(p,p.clone().add(V(.073*q,.091,0)),.043,gold,.92)
      }
    }
    motion=(part,t)=>{part.position.z=.182;part.rotation.z=t*(high?.67:-.49)}
  }else if(id==='jianghan'){
    for(const s of [-1,1]){
      b.box(s*.498,-.192,.108,.438,.234,.054,teal,.43)
      for(let j=0;j<4;j++)b.box(s*(.297+j*.135),-.178,.144,.035,.26,.044,ivory,.9)
      b.box(s*.486,-.037,.131,.504,.037,.041,gold,1.02)
    }
    b.box(0,-.044,.103,.461,.579,.081,ivory,.59)
    b.box(0,.249,.133,.589,.05,.062,gold,1.37)
    b.box(0,.306,.126,.359,.079,.083,ink,.38)
    for(let j=0;j<20;j++){
      const at=i=>V(.162*Math.cos(tau*i/20),.018+.162*Math.sin(tau*i/20),.162)
      b.face(at(j),at(j+1),V(0,.018,.162),null,ink,.19)
    }
    for(let j=0;j<12;j++)b.box(.139*Math.sin(j*tau/12),.018+.139*Math.cos(j*tau/12),.171,.024,.024,.012,gold,1.37)
    a.box(0,.057,0,.018,.139,.011,ivory,1.51)
    motion=(part,t,hour)=>{part.position.set(0,.018,.196);part.rotation.z=-hour*tau}
    const hand=new Batch(back,'关钟 · 时针')
    hand.box(0,.037,0,.023,.088,.012,gold,1.12)
    const hours=movingGroup(hand.finish(lit))
    hours.position.set(0,.018,.182)
    const minute=motion
    motion=(part,t,hour)=>{minute(part,t,hour);hours.rotation.z=-hour*tau/12}
  }else if(id==='jiqing'){
    for(const s of [-1,1]){
      b.box(.566*s,-.027,.115,.079,.613,.084,red,.59)
      b.beam(V(0,.33,.116),V(.709*s,.232,.116),.049,ivory,1)
      b.box(.231*s,-.178,.135,.358,.224,.087,red,.72)
      for(const h of [-.282,-.068])b.box(.231*s,h,.155,.396,.039,.088,ivory,.91)
      for(let j=-2;j<=2;j++)b.box(.231*s+j*.064,-.14,.186,.024,.024,.02,gold,1.19)
      a.beam(V(),V(s*.25,-.106,0),.034,ivory,1.31)
      a.box(.25*s,-.106,.003,.072,.045,.062,gold,1.47)
    }
    motion=(part,t)=>{part.position.set(0,.146,.209);part.rotation.z=.381*Math.sin(t*5.4)}
  }else{
    for(let j=0;j<4;j++)b.box(0,-.328+j*.048,.113,1.48-.165*j,.023,.033,teal,1.23)
    for(let j=-3;j<=3;j++){
      const p=V(j*.172,.604-.047*j*j,.036-.012*Math.abs(j))
      const foot=V(j*.041,0,p.z)
      for(const s of [-1,1]){
        const mid=p.clone().lerp(foot,.5);mid.x+=s*.118
        a.face(foot,mid,p,null,s>0?0xffb299:0xda546e,.77)
      }
    }
    motion=(part,t)=>{part.position.set(0,-.247,.154);part.rotation.z=.116*Math.sin(1.39*t)}
  }
  const sign=signs.find(s=>s.id==='sign-'+id)
  const wave=pennants(parent,lit,id,x,z,field,trim)
  // Suspend the two insets from the cable above the original theatre.
  // The moving silhouette and clock retain their own pivots.
  const panel=guidePanels(parent,3.92,5.704,z+3.994,true)
  const reverse=guidePanels(parent,3.92,5.704,z+4.246,true)
  reverse.root.position.x=x
  reverse.root.name='背面指路 · '+name
  const lightShops=lanePlan(parent,lit,sign,field,trim)
  const fascia=panel.root
  fascia.position.x=x
  fascia.rotation.y=Math.PI
  fascia.name='巷口指路 · '+name
  b.finish(lit)
  const part=movingGroup(a.finish(lit))
  return (time,hour,state)=>{
    motion(part,time,hour)
    wave(time)
    const viewing=state?.phase==='sign'&&state.item===sign
    const turned=viewing&&state.reverseSign
    panel.update(viewing&&!turned?state.walks:null,sign.pages[0],null,state?.bike)
    reverse.update(turned?state.walks:null,sign.pages[0],null,state?.bike)
    lightShops(turned?state.walks:null)
  }
}
