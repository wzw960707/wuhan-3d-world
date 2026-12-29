import {Color,MathUtils} from 'three'
import {Batch,V,tau} from './build.js'

export const dipDuration=1.6
const smooth=MathUtils.smoothstep
const length=.302
const brothHeight=.164

// Two joined lobes. Vary the crust along the length of the cruller,
// leaving small pale pores in the torn ends and a darker central seam.
export function pastry(batch,place=p=>p){
  for(const side of [-1,1]){
    const point=(j,k,radius=1)=>{
      const a=k*tau/12+.071*Math.sin(j*1.13),z=j*length/17
      const r=(.023+.0017*Math.cos(j*2.7+side)+.0013*Math.sin(j*4.31+k*1.54))*radius
      return place(V(.019*side+.0024*Math.sin(27*z)+r*Math.cos(a),r*Math.sin(a),z))
    }
    for(let j=0;j<17;j++)for(let k=0;k<12;k++){
      const ridge=Math.cos((k+.5)*tau/12)*side
      const crust=ridge<-.65?0xab5417:(j*7+k*3)%5===1?0xf4b357:0xdd882a
      batch.face(point(j,k),point(j,k+1),point(j+1,k+1),point(j+1,k),crust,.17)
    }
    for(const j of [0,17])for(let k=0;k<12;k++){
      const p=(i,r)=>point(j,i,r)
      batch.face(p(k,1),p(k+1,1),p(k+1,.69),p(k,.69),0xffc365,.21)
      batch.face(p(k,.69),p(k+1,.69),p(k,0),null,k%3?0xf5cf84:0xc88937,.19)
    }
  }
}

// The leading end first swings in over the clear side of the bowl. Lift
// it back out before crossing the rim. Compute the fluid intersection on
// the sloping centreline in dish space, independently of render cadence.
export function dippingPose(age,repeated=false){
  const t=age==null?0:MathUtils.clamp(age/dipDuration,0,1)
  const over=smooth(t,.115,.36)-smooth(t,.71,.895)
  const down=smooth(t,.316,.493)-smooth(t,.564,.74)
  const angle=.022+.405*over+.596*down
  const tip=V(-.122+.047*over,.188+.08*over-.142*down,.144-.111*over)
  const axis=V(0,-Math.sin(angle),Math.cos(angle))
  const origin=tip.clone().addScaledVector(axis,-length)
  const wave=tip.clone().addScaledVector(axis,-Math.max(0,brothHeight-tip.y)/Math.sin(angle))
  const contact=smooth(brothHeight-tip.y,-.023,.009)
  const wet=repeated?1:smooth(t,.41,.503)
  const weight=smooth(Math.min(t,1-t),0,.125)
  return {angle,origin,tip,wave,contact,wet,weight}
}

export function cruller(parent,lit){
  const b=new Batch(parent,'糊汤粉 · 油条')
  pastry(b)
  const bread=b.finish(lit)
  const {position,color}=bread.children[0].geometry.attributes
  const dry=color.array.slice()
  const stock=new Color(0x994613)
  let last=0
  const grip=V(-.025,.003,.031)
  function pose(age,repeated){
    const state=dippingPose(age,repeated)
    const {origin,angle,wet}=state
    bread.rotation.x=angle
    bread.position.copy(origin)
    if(last!==wet){
      for(let i=0;i<position.count;i++){
        const z=position.getZ(i),x=position.getX(i)
        const w=.79*wet*smooth(z+.005*Math.sin(132*x),.219,.269)
        color.setXYZ(i,MathUtils.lerp(dry[i*3],stock.r,w),
          MathUtils.lerp(dry[i*3+1],stock.g,w),MathUtils.lerp(dry[i*3+2],stock.b,w))
      }
      color.needsUpdate=true
      last=wet
    }
    return {...state,grip:grip.clone().applyQuaternion(bread.quaternion).add(origin)}
  }
  pose(null)
  return pose
}
