import {clamp,V} from './build.js'

// All measurements are in the boat frame. The ramp rotates around the lip
// and the two end gates are mirror images of one another.
export const gangway={lip:4.53,length:2.46,deck:.99,pier:1.84,rail:.94,side:.885}
const {length,deck,pier,lip,rail,side}=gangway
const angle=Math.asin((pier-deck)/length)
export const gangwayAngle=angle
export const landing=lip+length*Math.cos(angle)
const rise=Math.tan(angle)
export function plankHeight(z){
  return deck+clamp(Math.abs(z)-lip,0,landing-lip)*rise
}

// A rigid sole on a convex break touches the break, rather than floating
// on a line between its heel and toe. At the concave end both edges touch.
export function plankShoe(z,yaw=0){
  const sign=z<0?-1:1
  // Project all four corners onto the slope axis while turning.
  const c=Math.cos(yaw),span=.1175*Math.abs(c)+.0715*Math.abs(Math.sin(yaw))
  const heel=.038*c-span,toe=.038*c+span
  let pitch=0,height=0
  for(let i=0;i<4;i++){
    const a=z+.058*Math.sin(pitch)+heel*Math.cos(pitch)
    const b=z+.058*Math.sin(pitch)+toe*Math.cos(pitch)
    pitch=Math.atan2(plankHeight(b)-plankHeight(a),b-a)
  }
  const slope=Math.tan(pitch)
  const a=z+.058*Math.sin(pitch)+heel*Math.cos(pitch)
  const b=z+.058*Math.sin(pitch)+toe*Math.cos(pitch)
  for(const u of [a,b,clamp(sign*landing,a,b),clamp(sign*lip,a,b)]){
    height=Math.max(height,plankHeight(u)-(u-z)*slope+.058/Math.cos(pitch))
  }
  return {height,pitch}
}

export function plankGrip({z}){
  const d=Math.abs(z)-lip
  // The rail is offset along the ramp normal, including at both ends.
  const along=clamp((d+rail*Math.sin(angle))/Math.cos(angle),0,length)
  if(d>-.18)return V(side,deck+rail*Math.cos(angle)+along*Math.sin(angle),
    Math.sign(z)*(lip-rail*Math.sin(angle)+along*Math.cos(angle)))
  if(Math.abs(z)<3.55)return V(2.12,1.94,z)
}

export function plankAxis({z}){
  return Math.abs(z)>lip-.18?V(0,Math.sign(z)*Math.sin(angle),Math.cos(angle)):V(0,0,1)
}
