import {teacup,teaSurface,teaDuration,teaPose} from './tea.js'
import {cruller,pastry,dipDuration} from './cruller.js'
import {sesame,broth,stirDuration} from './breakfast.js'
import {orangeSoda,bottleCap,capPose} from './soda.js'
import {snacks,pinch,fingerFood} from './snack.js'
import {brushDuration,cuts,duckCuts,peppers} from './duck.js'
import {noodleBite} from './noodle-bite.js'
import {Batch,V,tau,clamp,mainViewOnly} from './build.js'

const porcelain=0xeae5d6,blue=0x2c5676,leaf=0x548536,crust=0xc67827
function loop(b,x,y,z,r,width,color,n=24){
  const p=i=>V(x+Math.cos(i*tau/n)*r,y,z+Math.sin(i*tau/n)*r)
  for(let i=0;i<n;i++)b.beam(p(i),p(i+1),width,color,.12)
}
function bowl(b){
  b.cyl(0,.014,0,.1,.086,.028,24,blue)
  // A continuous glazed inside wall remains visible as the serving drops.
  const profile=[[.093,.018],[.183,.1225],[.195,.1395],[.201,.151],
    [.197,.159],[.185,.159],[.178,.146],[.096,.037]]
  const p=(i,j)=>V(Math.sin(i*tau/32)*profile[j][0],profile[j][1],Math.cos(i*tau/32)*profile[j][0])
  for(let j=1;j<profile.length;j++)for(let i=0;i<32;i++)
    b.face(p(i,j-1),p(i+1,j-1),p(i+1,j),p(i,j),j===2?blue:porcelain,j===5?.31:.17)
  b.cyl(0,.033,0,.096,.096,.009,24,porcelain,.1)
}
function noodles(b,soup,held){
  if(!soup)b.cyl(0,.158,0,.18,.18,.012,28,0x9c4a15,.19)
  const begin=b.vertices.length/3
  // Continuous hexagonal strands with a curved tangent at each ring.
  // The finer rice noodles sit just below the surface of the broth.
  for(let j=0;j<8;j++){
    const color=soup?0xf6e9ce:j%2?0xf6b951:0xe9912d
    const radius=soup?.0046:.0065
    let prior
    for(let i=0;i<=28;i++){
      const a=i*.246+j
      const r=.046+.011*j+.013*Math.sin(a*2.7+j)
      const h=(soup?.164:.17)+.006*Math.cos(a*4)+j*.0026
      const ring=Array.from({length:6},(_,k)=>{
        const t=tau*k/6,d=r+radius*Math.cos(t)
        return V(d*Math.cos(a)+.028*Math.sin(j),h+radius*Math.sin(t),d*Math.sin(a))
      })
      if(prior)for(let k=0;k<6;k++){
        const q=(k+1)%6
        b.face(prior[k],prior[q],ring[q],ring[k],color,.23)
      }
      prior=ring
    }
  }
  for(let j=0;j<24;j++){
    const x=.123*Math.sin(j*4),z=.094*Math.cos(j*3)
    b.box(x,soup?.181:.19,z,.021,.014,.015,j%4?leaf:0xcb5925,.16,j)
    if(j%3===0)b.box(x+.012,.185,z-.014,.011,.009,.006,0xffdf88,.19,j)
  }
  if(soup){
    for(let i=0;i<19;i++){
      const a=i*2.4,r=.12+.032*Math.cos(i*1.71)
      b.cyl(r*Math.cos(a),.165,r*Math.sin(a),.007,.007,.002,7,0xffce76,.45)
    }
  }
  const end=b.vertices.length/3
  if(!held&&soup)restingSticks(b)
  return {begin,end}
}
function restingSticks(b){
  for(const x of [.032,.059])b.beam(V(x,.186,.04),V(x+.168,.331,-.162),.012,0xb68d66,.11)
}

// The open neck has an actual bore. Stop the liquid below the glass bead
// so that the rim, rather than the whole cap, meets the lower lip.
function bottleNeck(b,held){
  if(!held){
    b.cyl(0,.364,0,.024,.032,.068,20,0xffcb74,.21)
    b.cyl(0,.404,0,.028,.028,.012,20,0xffe5ab,.29)
    bottleCap(b,.419)
    return
  }
  const ring=(i,r,h)=>V(r*Math.sin(i*tau/20),h,r*Math.cos(i*tau/20))
  for(let i=0;i<20;i++){
    const edge=(r,h,u,y,c,l)=>b.face(ring(i,r,h),ring(i+1,r,h),ring(i+1,u,y),ring(i,u,y),c,l)
    edge(.032,.33,.024,.398,0xffc362,.26)
    edge(.024,.398,.028,.402,0xffe5ab,.39)
    edge(.028,.402,.028,.409,0xffe9ac,.41)
    edge(.028,.409,.019,.409,0xffedd2,.46)
    edge(.019,.409,.019,.394,0x945223,.15)
  }
  b.cyl(0,.393,0,.019,.019,.002,20,0x874114)
}

// One small batch per serving. The same model is used at the counter and
// when taking a packed breakfast out of the bag.
export function dish(parent,lit,id,held=false){
  const b=new Batch(parent,'出餐 · '+id)
  let mix,stock,glaze
  if(id==='soda'){
    b.cyl(0,.009,0,.077,.072,.014,24,0xffae42,.24)
    bottleNeck(b,held)
    b.cyl(0,.157,0,.08,.08,.119,24,porcelain,.3)
    for(let j=0;j<8;j++)b.box(.081*Math.sin(j*tau/8),.156,.081*Math.cos(j*tau/8),.04,.051,.005,blue,.24,j*tau/8)
    // Printed orange segments on the curved front label.
    const label=(a,r)=>V(Math.cos(a)*r,.154+Math.sin(a)*r,.087-r*r*Math.cos(a)**2*4)
    for(let j=0;j<8;j++){
      const a=j*tau/8,t=a+.704
      b.face(label(a,.004),label(a,.034),label(t,.034),label(t,.004),j%2?0xffae25:0xff761a,.32)
    }
    b.beam(V(0,.189,.081),V(.021,.201,.08),.011,leaf,.24)
    b.box(-.021,.245,.074,.008,.052,.008,0xfffacc,.68)
    for(let i=0;i<18;i++){
      const a=i*2.4,r=.002+(i%4)*.0009
      b.box(.078*Math.sin(a),.226+.038*((i*.37)%1),.078*Math.cos(a),r,r*1.5,.003,0xffefbb,.8,a)
    }
  }else if(['hotdry','noodles','soup'].includes(id)){
    bowl(b)
    const food=held?new Batch(b.group,'碗内余量'):b
    const {begin,end}=noodles(food,id==='soup',held)
    if(held)food.finish(lit)
    if(id==='soup')stock=food.group
    else mix={food,begin,end}
  }
  else{
    b.cyl(0,.019,0,.235,.183,.036,28,porcelain,.21)
    loop(b,0,.038,0,.218,.014,blue)
    if(id==='wowo'){
      for(const s of held?[-1]:[-1,1]){
        loop(b,.09*s,.063,.022*s,.083,.048,crust)
        loop(b,.09*s,.087,.022*s,.077,.037,0xe3a339)
      }
    }else if(id==='doupi'){
      for(const x of [-.073,.073])for(const z of [-.071,.071]){
        if(held&&x>0&&z>0)continue
        b.box(x,.074,z,.139,.065,.134,0xf1c991,.19)
        b.box(x,.113,z,.141,.022,.136,0xe19225,.22)
        for(let j=0;j<9;j++)b.box(x+.046*Math.sin(j*5),.126,z+.053*Math.sin(j*3),.025,.013,.017,j%2?leaf:0x8c4b25,.14,j)
      }
    }else if(id==='duck'){
      glaze=duckCuts(b,held)
    }else{
      teacup(b)
      if(!held)flower(b,.106,.084)
    }
  }
  const plate=b.finish(lit)
  if(glaze)plate.userData.glaze=glaze(plate.children[0])
  if(id==='cherry'){
    plate.userData.tea=teaSurface(plate)
    plate.userData.tea(teaPose(null),null)
  }
  if(stock){
    plate.userData.broth=broth(stock)
    plate.userData.dip=cruller(plate,lit)
  }
  if(mix){
    const {food,begin,end}=mix
    const geometry=food.group.children[0].geometry
    const sticks=held?null:new Batch(plate,'拌面 · 竹筷')
    if(sticks)restingSticks(sticks)
    plate.userData.stir=sesame(geometry,begin,end,sticks?.finish(lit))
  }
  if(id==='soda')plate.userData.fill=orangeSoda(plate)
  return plate
}

function flower(b,x,y){
  for(let j=0;j<5;j++)b.cyl(x+.045*Math.sin(j*tau/5),y,.045*Math.cos(j*tau/5),.044,.046,.084,12,0xf39da0,.23)
  b.cyl(x,y+.036,0,.035,.039,.022,10,0xffcf6f,.19)
}

// Keep toppings in dish space, so the same order can be handed over,
// packed and lifted to the mouth without losing its individual garnish.
export function garnish(parent,lit,id,held=false){
  const b=new Batch(parent,'加料 · '+id)
  if(id==='soda'){
    // Keep the wedge tangent to the glass, clear of the cap and fingers.
    const point=(t,r,z)=>V(.0754+Math.cos(t*tau/12)*r,.352+Math.sin(t*tau/12)*r,z)
    for(let i=0;i<12;i++){
      for(const z of [-.005,.005]){
        b.face(point(i,.004,z),point(i,.043,z),point(i+.94,.043,z),point(i+.94,.004,z),i%2?0xffc735:0xffaa29,.37)
        b.beam(point(i,.043,z),point(i+1,.043,z),.004,0xffe390,.31)
      }
      b.face(point(i,.045,-.006),point(i+1,.045,-.006),point(i+1,.045,.006),point(i,.045,.006),0xef7215,.26)
    }
  }else if(id==='soup'){
    // Leave the centre and the approach of the chopsticks clear.
    pastry(b,p=>V(-.058+p.z*.799,.213+p.y-.052*p.z,.127-p.x*.9))
  }else if(id==='duck'){
    for(const [j,{x,z,index,angle}] of peppers.entries()){
      if(held&&index===cuts.length-1)continue
      b.box(x,.1275,z,.018,.009,.011,j%3?0xf23919:0xff8832,.32,angle)
    }
  }else for(let j=0;j<23;j++){
    const t=j*2.4,r=.031+.098*Math.sqrt(j/23)
    let x=Math.sin(t)*r,z=Math.cos(t)*r
    let w=.023,h=.021,y=.202,c=j%2?0xffbe72:0xd5622f
    if(id==='doupi'){y=.135;c=0x79ac44;w=.031;h=.013}
    if(id==='cherry'){x=.106+x*.53;z*=.53;y=.14;c=0xffc628;w=h=.012}
    if(id==='wowo'){const s=j%2?1:-1;x=s*.09+.078*Math.sin(t);z=s*.022+.078*Math.cos(t);y=.108;c=0xffda8e;w=.017;h=.009}
    b.box(x,y,z,w,h,w*.72,c,.32,t)
  }
  return b.finish(lit)
}

// Slide the cruller or citrus into place. Scatter loose toppings
// with a brief stagger, using the exact plate-space coordinates when
// payment commits (even if the player confirms on the first frame).
export function season(topping,id,age){
  const geometry=topping.children[0].geometry
  const p=geometry.attributes.position
  const loose=id!=='soup'&&id!=='soda'
  const t=age==null?1:clamp(age/.54,0,1)
  if(t===1&&!topping.userData.falling)return
  topping.userData.falling=t<1
  if(!loose){
    const weight=1-t*t*(3-2*t)
    topping.position.set(.205*weight,.119*weight+.087*Math.sin(Math.PI*t),.072*weight)
    topping.rotation.z=-.43*weight
    return
  }
  // One box per sprinkle. Every vertex in a piece translates together.
  const flat=topping.userData.flat??=p.array.slice()
  for(let i=0;i<p.count;i++){
    const j=Math.floor(i/24)
    const u=clamp((t-.047*(j%7))/.714,0,1)
    const height=(.21+.036*Math.cos(j*2.4))*(1-u*u)
    p.setXYZ(i,flat[3*i]+.126*(1-u),flat[3*i+1]+height,flat[3*i+2]+.053*(1-u))
  }
  p.needsUpdate=true
  geometry.computeBoundingSphere()
}

// The food, fingers and utensil share local coordinates with the explorer.
// A cup pivots around its lip. Noodle tips lift independently of the bowl.
// Hold the sip at the mouth long enough to take a drink and look around.
export const biteLift=age=>Math.sin(Math.PI*.5*clamp(Math.min(age/.71,(1.8-age)/.56),0,1))**2
// At full lift the torso steadies and the head faces the food. The
// standalone food pose must use the same lip socket as the character rig.
// Each part of the action must occupy at least one slow simulation step.
// In particular the last strand is gone before the wrist starts to drop.
export function biteStage(age){
  const lift=biteLift(age)
  if(age<.71)return lift<.17?'ready':'lift'
  return lift>.75?'taste':'lower'
}
export const bitePitch=lift=>.074+.105*lift
const contact=V(0,-.016,.2).applyAxisAngle(V(1,0,0),bitePitch(1)).add(V(0,1.511,.012))
export function servingPose(id,age,rim=contact){
  const lift=biteLift(age)
  const sip=id==='soda'
  const noodles=['soup','noodles','hotdry'].includes(id)
  const bowl=V(-.074,1.134+.143*lift,.423-.06*lift)
  const raise=sip&&age<.71?Math.sin(Math.PI*.5*clamp((age-.21)/.5,0,1))**2:lift
  const tilt=-1.63*raise
  const piece=snacks[id]
  const angle=piece ? .42*lift : 0
  const tip=V(-.033,1.284,.42).lerp(rim,lift)
  if(piece){
    // Lift clear of the other portions before drawing the bite inward.
    // On the return stroke keep it in the fingers, above the plate.
    bowl.x-=.051*lift
    bowl.y-=.059*lift
    const retreat=clamp((age-.96)/.25,0,1)
    tip.copy(bowl).addScaledVector(V(...piece.seat),.78)
    tip.z-=piece.depth
    tip.y+=.029+retreat*.034
    tip.lerp(rim,lift)
    tip.y+=.052*Math.sin(Math.PI*lift)
    tip.z+=.051*retreat*retreat*(3-2*retreat)
  }
  if(noodles){
    // Let the tips close below the surface before lifting. Follow the
    // bowl while pinching, then follow the moving lip socket.
    const pinch=clamp((age-.22)/.49,0,1)
    const raised=age<.71?pinch*pinch*(3-2*pinch):lift
    tip.copy(bowl).add(V(.041,.12,-.032)).lerp(rim,raised)
  }
  const cap=sip?capPose(age):null
  if(sip){
    const lip=V(.073,1.46,.442).lerp(rim,raise)
    tip.copy(lip)
    bowl.copy(lip).sub(V(0,.409*.78*Math.cos(tilt),.409*.78*Math.sin(tilt)))
  }
  const left=sip?cap.wrist:bowl.clone().add(V(noodles?-.144:-.17,noodles?.059:.005,.013))
  const right=sip?bowl.clone().add(V(.087,.135*Math.cos(tilt),.135*Math.sin(tilt))):
    tip.clone().add(noodles?V(.187,.11,.082).applyAxisAngle(V(0,0,1),-.36*lift):pinch(id).applyAxisAngle(V(1,0,0),angle))
  return {bowl,left,right,tip,angle,cap,tilt:sip?tilt:0,lift}
}

export function meal(parent,lit,id,extra=false,mixed=false,dipped=false,topped=false,glazed=false){
  const plate=dish(parent,lit,id,true)
  plate.scale.setScalar(.78)
  const sipping=id==='soda',noodles=['soup','noodles','hotdry'].includes(id)
  let bite,liftNoodles,mouthful
  const contents=plate.getObjectByName('碗内余量')
  if(sipping){
    const b=new Batch(parent,'汽水 · 瓶盖')
    bottleCap(b,0)
    bite=b.finish(lit)
    bite.scale.setScalar(.78)
  }else if(noodles){
    bite=new Batch(parent,'挑面 · 竹筷').group
    liftNoodles=noodleBite(bite,lit,id==='soup')
  }else{
    const food=fingerFood(parent,lit,id,extra,glazed)
    bite=food.piece
    mouthful=food.mouthful
  }
  if(extra&&(sipping||noodles||id==='duck'))garnish(plate,lit,id,true)
  const topping=plate.getObjectByName('加料 · '+id)
  if(topped)plate.userData.tea?.(teaPose(teaDuration),teaDuration)
  if(glazed)plate.userData.glaze?.(brushDuration)
  if(dipped)plate.userData.dip?.(dipDuration)
  if(mixed&&plate.userData.stir){
    const turn=plate.userData.stir(stirDuration)
    if(topping)topping.rotation.y=turn
  }
  for(const mesh of [plate,bite])if(mesh)mainViewOnly(mesh)
  return {
    sipping,plate,cap:sipping?bite:null,chopsticks:noodles?bite:null,piece:mouthful?bite:null,id,
    show(visible){plate.visible=visible;if(bite)bite.visible=visible},
    pose(age,rim){
      const result=servingPose(id,age,rim)
      plate.position.copy(result.bowl)
      plate.rotation.x=result.tilt
      if(sipping){
        bite.position.copy(result.cap.position)
        bite.rotation.y=result.cap.turn
        plate.userData.fill(result.tilt,age,age)
      }else if(bite){
        bite.position.copy(result.tip)
        if(mouthful){
          bite.rotation.x=result.angle
          mouthful.visible=age<.96
        }else bite.rotation.z=-.36*result.lift
        if(liftNoodles){
          const portion=clamp((age-.22)/.84,0,1)
          const eaten=portion*portion*(3-2*portion)
          const level=eaten*(id==='soup'?.018:.026)
          contents.position.y=-level
          contents.scale.set(1-level*3.9,1,1-level*3.9)
          if(topping)topping.position.y=-level
          plate.userData.broth?.(age,1-eaten)
          liftNoodles(age,result.bowl,result.tip,level*.78)
        }
      }
      return result
    }
  }
}
