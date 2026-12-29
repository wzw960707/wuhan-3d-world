import {bank,han,inLake,lake} from './ground.js'

// The water shader blends completely to the horizon at 370 m. Enclose the
// shore strips, including the linear chords between the ground vertices.
// A cell which contains no edge of the lake is entirely inside or outside.
const strips=[]
const step=12
for(let z=-960;z<960;z+=step){
  const mid=z+step/2
  // |bank'| < .29 and |han'| < .59, shores are sampled every 3 m.
  strips.push([bank(mid,-1)-3,z,bank(mid,1)+3,z+step])
}
for(let x=-960;x< -24;x+=step){
  const y=han(x+step/2)
  strips.push([x,y-19,x+step,y+19])
}
for(let x=156;x<372;x+=step)for(let z=-348;z< -96;z+=step){
  const edge=lake.some((a,i)=>{
    if(!i)return false
    const b=lake[i-1]
    return Math.max(a.x,b.x)>=x&&Math.min(a.x,b.x)<=x+step&&
      Math.max(a.y,b.y)>=z&&Math.min(a.y,b.y)<=z+step
  })
  if(edge||inLake(x+step/2,z+step/2))strips.push([x,z,x+step,z+step])
}

// The mirror looks up through the two-sided land surface at y=1.2.
// Project the whole box back onto that plane. Reject only if the full
// footprint is inside the terrain and misses every padded water strip.
// A crest protruding above a quay must still appear in the reflection.
export function behindBank({min,max},eye){
  if(min.y<=1.2||eye.y>=0)return false
  const near=(1.2-eye.y)/(min.y-eye.y),far=(1.2-eye.y)/(max.y-eye.y)
  const x=eye.x+(min.x-eye.x)*(min.x<eye.x?near:far)
  const z=eye.z+(min.z-eye.z)*(min.z<eye.z?near:far)
  const u=eye.x+(max.x-eye.x)*(max.x>eye.x?near:far)
  const v=eye.z+(max.z-eye.z)*(max.z>eye.z?near:far)
  if(x< -949||z< -949||u>949||v>949)return false
  for(const [l,b,r,t] of strips)if(l<=u&&r>=x&&b<=v&&t>=z)return false
  return true
}

// Mirror texture coordinates are the main projection with Y reversed.
// Bound a rectangle in homogeneous clip space. When a tile straddles the
// eye, never divide by a negative w or incorrectly reject part of a bank.
export function waterBounds(vp,eye){
  let left=1,right=0,bottom=1,top=0
  const m=vp.elements
  for(const [x,z,u,v] of strips){
    const dx=Math.max(x-eye.x,eye.x-u,0),dz=Math.max(z-eye.z,eye.z-v,0)
    if(dx*dx+dz*dz+eye.y*eye.y>370**2)continue
    let l=1,r=-1,b=1,t=-1,behind=false,mask=15
    for(let i=0;i<4;i++){
      const a=i&1?u:x,c=i&2?v:z
      const w=m[3]*a+m[11]*c+m[15]
      const h=m[0]*a+m[8]*c+m[12],k=-(m[1]*a+m[9]*c+m[13])
      mask&=(h< -w?1:0)|(h>w?2:0)|(k< -w?4:0)|(k>w?8:0)
      if(w<=0){behind=true;continue}
      l=Math.min(l,h/w);r=Math.max(r,h/w);b=Math.min(b,k/w);t=Math.max(t,k/w)
    }
    if(mask)continue
    if(behind)return [0,0,1,1]
    left=Math.min(left,.5+.5*l);right=Math.max(right,.5+.5*r)
    bottom=Math.min(bottom,.5+.5*b);top=Math.max(top,.5+.5*t)
  }
  if(right<=left||top<=bottom)return null
  return [Math.max(0,left),Math.max(0,bottom),Math.min(1,right),Math.min(1,top)]
}
