import * as T from 'three'
import {Batch,V,movingGroup,tau} from './build.js'

// The brush, plate and fingertips use the same counter coordinates. Arrange
// the cuts in one layer so each can be glazed without brushing through a pile.
export const cuts=[[-.1,-.096],[0,-.096],[.1,-.096],[-.052,0],[.052,0],
  [-.1,.096],[0,.096],[.1,.096]]
const smooth=T.MathUtils.smoothstep
const rows=[-.096,0,.096]
const rim=.126,span=.163,stroke=.63
const rest=V(-.356,.077,-.068),axis=V(0,0,1)
const start=.58,finish=start+2*stroke+.44
export const brushDuration=finish+.56
const coords=(i,u)=>V((i%2?1:-1)*span*(1-2*u),rim,rows[i])

// Distribute each piece's chilli around the marrow. The same footprints
// drive the tufts, so a flake can lift one edge without tilting the handle.
export const peppers=Array.from({length:23},(_,j)=>{
  const index=j%cuts.length,[u,v]=cuts[index]
  const angle=index*2.4+Math.floor(j/cuts.length)*tau/3
  return {index,angle,x:u+.025*Math.sin(angle),z:v+.025*Math.cos(angle)}
})
export function contactHeight(x,z,extra){
  let y=.123
  for(const [u,v] of cuts){
    const d=(x-u)**2+(z-v)**2
    if(d<.021**2)y=Math.max(y,.128-.005*smooth(d,.014**2,.021**2))
  }
  if(extra)for(const pepper of peppers){
    // Radius encloses the whole flake, plus half a tuft and a soft edge.
    const d=(x-pepper.x)**2+(z-pepper.z)**2
    if(d<.021**2)y=Math.max(y,.132-.009*smooth(d,.016**2,.021**2))
  }
  return y
}

export function brushPose(age){
  const t=age??0
  let tip,pressure=0,direction=0
  if(t<start||t>=finish){
    const lift=t<start?smooth(t,.15,start):1-smooth(t,finish,finish+.41)
    tip=rest.clone().lerp(t<start?coords(0,0):coords(2,1),lift)
    tip.y+=.228*Math.sin(Math.PI*lift)
  }else{
    const i=Math.floor((t-start)/stroke),elapsed=t-start-i*stroke
    if(elapsed<.44){
      const u=smooth(elapsed,0,.44)
      tip=coords(i,u)
      pressure=smooth(elapsed,0,.07)-smooth(elapsed,.37,.44)
      direction=i%2?-1:1
    }else{
      const hop=smooth(elapsed,.44,stroke)
      tip=coords(i,1).lerp(coords(i+1,0),hop)
      tip.y+=.073*Math.sin(Math.PI*hop)
    }
  }
  const angle=.33+.15*pressure
  const grip=V(0,.219,0).applyAxisAngle(axis,angle).add(tip)
  const weight=smooth(t,0,.15)-smooth(t,finish+.41,brushDuration)
  return {tip,grip,angle,weight,pressure,direction,returning:t>=finish}
}

// The wet front follows the moving bristles, including the reversed middle
// stroke. Glaze adheres after the brush lifts and runs down the cut edge.
export function coverage(x,y,z,age){
  if(age==null)return 0
  const row=z<-.048?0:z>.048?2:1
  const u=smooth(age-(rim-y)*1.22,start+row*stroke,start+row*stroke+.44)
  return smooth(2*span*u-span,(row%2?-x:x)-.014,(row%2?-x:x)+.014)
}

export function duckCuts(b,held){
  const begin=b.vertices.length/3
  for(const [index,[x,z]] of cuts.entries()){
    if(held&&index===cuts.length-1)break
    const p=(i,r,y)=>V(x+Math.sin(i*tau/16)*r,y,z+Math.cos(i*tau/16)*r)
    for(let i=0;i<16;i++){
      const a=.042+.003*Math.cos(5*i+index)
      const c=.042+.003*Math.cos(5*((i+1)%16)+index)
      const meat=(i+index)%3?0x9e482b:0xad5632
      b.face(p(i,a,.104),p(i+1,c,.104),p(i+1,c-.004,.123),p(i,a-.004,.123),0x983619,.14)
      b.face(p(i,a,.038),p(i+1,c,.038),p(i+1,c,.104),p(i,a,.104),meat,.14)
      b.face(p(i,a-.004,.123),p(i+1,c-.004,.123),p(i+1,.013,.123),p(i,.013,.123),meat,.2)
      if(i%5===2)b.beam(p(i,.023,.124),p(i+1,.024,.124),.0025,0xf3a25a,.36)
    }
    b.cyl(x,.124,z,.014,.016,.006,12,0xecc89a,.16)
    b.cyl(x,.127,z,.007,.007,.002,10,0xbf7751,.18)
  }
  const end=b.vertices.length/3
  return mesh=>{
    const {geometry,material}=mesh
    const wet=new T.BufferAttribute(new Float32Array(geometry.attributes.position.count),1)
    geometry.setAttribute('wet',wet)
    // Preserve the city's light and shadow hooks. Only coated vertices
    // have a smoother microsurface, including on the packed serving.
    mesh.material=material.clone()
    mesh.material.onBeforeCompile=shader=>{
      material.onBeforeCompile(shader)
      shader.vertexShader='attribute float wet; varying float oil;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\n oil=wet;')
      shader.fragmentShader='varying float oil;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.215,oil);')
        .replace('#include <opaque_fragment>',`
          float glancing=1.-abs(dot(normal,normalize(vViewPosition)));
          outgoingLight+=oil*vec3(.19,.092,.037)*glancing*glancing;
          #include <opaque_fragment>
        `)
    }
    const {color,position}=geometry.attributes
    const dry=color.array.slice(begin*3,end*3)
    let last=null
    return age=>{
      if(age===last)return
      last=age
      for(let i=begin;i<end;i++){
        const y=position.getY(i),j=(i-begin)*3
        const w=coverage(position.getX(i),y,position.getZ(i),age)
        // Keep the cut marrow pale, pick up light on the streaks of oil.
        const coat=w*(y>.1254?.26:1)
        wet.setX(i,coat)
        color.setXYZ(i,dry[j]*(1+.65*coat),dry[j+1]*(1-.38*coat),dry[j+2]*(1-.65*coat))
      }
      color.needsUpdate=true
      wet.needsUpdate=true
    }
  }
}

export function sauceBrush(parent,lit){
  const b=new Batch(parent,'吉庆街 · 卤盅')
  b.group.position.set(0,1.013,.36)
  const {x,z}=rest
  b.cyl(x,.052,z,.086,.067,.104,20,0x383d46,.2)
  b.cyl(x,.105,z,.089,.089,.009,20,0xe1a85a,.31)
  b.cyl(x,.11,z,.078,.078,.005,20,0x6c2010,.27)
  b.finish(lit)
  const brush=new Batch(b.group,'刷卤 · 竹柄')
  brush.cyl(0,.202,0,.016,.02,.247,10,0xe4a962,.23)
  brush.cyl(0,.309,0,.017,.017,.026,10,0x65281f,.14)
  brush.box(0,.072,0,.029,.049,.094,0xbd8a47,.29)
  brush.box(0,.052,0,.031,.012,.097,0x612621,.15)
  const head=movingGroup(brush.finish(lit))
  const hair=new Batch(head,'刷卤 · 刷毛')
  // Five cross sections per tuft, with separate faces at the sides.
  // Deform in dish space, then return the vertices to the ferrule frame.
  const sections=5,tufts=15
  for(let j=0;j<tufts;j++){
    const ring=i=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,z])=>V(x*.004,i/sections,z*.003))
    for(let i=0;i<sections;i++)hair.prism(ring(i),ring(i+1),i<2?0x822710:j%3?0xaf4f20:0xe9a251,.24)
  }
  const geometry=hair.finish(lit).children[0].geometry
  const pos=geometry.attributes.position.setUsage(T.DynamicDrawUsage),flat=pos.array.slice()
  geometry.boundingSphere=new T.Sphere(V(0,.025,0),.075)
  let previous
  return (age,extra=false)=>{
    const pose=brushPose(age)
    head.position.copy(pose.tip)
    head.rotation.z=pose.angle
    const {pressure,direction,tip,angle}=pose
    if(!pressure&&previous===0)return pose
    previous=pressure
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let j=0;j<tufts;j++){
      const offset=(j-7)*.006
      const trail=-direction*pressure*(.005+.001*Math.cos(j*3))
      const zTip=offset*(1+.077*pressure)
      const rise=pressure*(contactHeight(tip.x+trail,tip.z+zTip,extra)-rim)
      for(let i=j*sections*24;i<(j+1)*sections*24;i++){
        const u=flat[3*i+1],v=1-u
        const x=flat[3*i]*(1+pressure*.5*v)-.053*s*u+trail*v-direction*pressure*.027*u*v
        const y=.053*c*u+rise*v
        const z=offset*u+zTip*v+flat[3*i+2]
        pos.setXYZ(i,x*c+y*s,y*c-x*s,z)
      }
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
    return pose
  }
}
