import {cells} from './visibility.js'
import {planarUV,roughSky} from './materials.js'
import * as T from 'three'

export const tau = Math.PI * 2
export const V = (x, y, z) => new T.Vector3(x, y, z)
export const mix = (a,b,f) => a+(b-a)*f
export const clamp = (x,a,b) => Math.min(b,Math.max(a,x))
let seed = 924002
export const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
export const pick = arr => arr[Math.floor(rand()*arr.length)]

// Tiny foreground details are unresolved in the low-resolution river pass.
// Keep them in the primary camera and its shadow pass.
export function mainViewOnly(root){
  root.traverse(node=>{if(node.isMesh)node.layers.set(1)})
  return root
}

export class Batch {
  constructor(parent, name) {
    this.group = new T.Group()
    this.group.name = name
    parent.add(this.group)
    this.vertices = []
    this.colors = []
    this.indices = []
    this.lights = []
    this.enclosed = true
  }
  face(a,b,c,d,hex,light=0) {
    this.enclosed=false
    const i = this.vertices.length / 3
    const col = colour(hex)
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.vertices.push(p.x,p.y,p.z)
      this.colors.push(col.r,col.g,col.b)
      this.lights.push(light)
    }
    this.indices.push(i,i+1,i+2)
    if(d) this.indices.push(i,i+2,i+3)
  }
  box(x,y,z,w,h,d,col,light=0,angle=0) {
    const c=Math.cos(angle), s=Math.sin(angle)
    const p=(u,v,t)=>V(x+u*c+t*s,y+v,z+t*c-u*s)
    w/=2;h/=2;d/=2
    this.prism([p(-w,-h,d),p(w,-h,d),p(w,-h,-d),p(-w,-h,-d)],
      [p(-w,h,d),p(w,h,d),p(w,h,-d),p(-w,h,-d)], col,light)
  }
  prism(bot,top,col,light=0) {
    const closed=this.enclosed
    this.face(...top,col,light)
    this.face(...bot.slice().reverse(),col,light)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      this.face(bot[i],bot[j],top[j],top[i],col,light)
    }
    this.enclosed=closed
  }
  beam(a,b,w,col,light=0,h=w) {
    const along=b.clone().sub(a).normalize()
    const cross=V(0,1,0)
    if(Math.abs(along.y)>.99) cross.set(1,0,0)
    cross.cross(along).normalize().multiplyScalar(w*.5)
    const up=along.clone().cross(cross).normalize().multiplyScalar(h*.5)
    const ring=p=>[p.clone().sub(cross).sub(up),p.clone().add(cross).sub(up),p.clone().add(cross).add(up),p.clone().sub(cross).add(up)]
    this.prism(ring(a),ring(b),col,light)
  }
  cyl(x,y,z,top,bot,h,n,col,light=0,angle=0) {
    const closed=this.enclosed
    const ring=(r,k)=>Array.from({length:n},(_,i)=>V(x+r*Math.sin(tau*i/n+angle),k,z+r*Math.cos(tau*i/n+angle)))
    const a=ring(bot,y-h/2), b=ring(top,y+h/2)
    for(let i=0;i<n;i++) {
      const j=(i+1)%n
      this.face(a[i],a[j],b[j],b[i],col,light)
      this.face(b[i],b[j],V(x,y+h/2,z),null,col,light)
      this.face(a[j],a[i],V(x,y-h/2,z),null,col,light)
    }
    this.enclosed=closed
  }
  finish(material,cellSize=0) {
    if(this.enclosed&&material.side===T.DoubleSide&&material.isMeshStandardMaterial)material=front(material)
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('glow',new T.Float32BufferAttribute(this.lights,1))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    if(material.userData.period) planarUV(g,material.userData.period)
    const animated=this.lights.some(v=>v<0)
    for(const part of cellSize?cells(g,cellSize):[g]){
      const mesh=new T.Mesh(part,material)
      mesh.castShadow=mesh.receiveShadow=true
      if(animated)mesh.userData.dynamic=true
      this.group.add(mesh)
    }
    this.vertices=this.indices=this.colors=this.lights=null
    return this.group
  }
}
// Skip hidden inner faces on watertight boxes, beams and cylinders. Keep
// open geometry (roof sheets, hills and flags) and shadow casting two-sided.
const exteriors=new WeakMap()
function front(source){
  if(!exteriors.has(source)){
    const material=source.clone()
    material.onBeforeCompile=source.onBeforeCompile
    material.side=T.FrontSide
    material.shadowSide=T.DoubleSide
    exteriors.set(source,material)
  }
  return exteriors.get(source)
}

const colors = new Map()
function colour(hex) {
  if(hex.isColor) return hex
  if(!colors.has(hex)) colors.set(hex,new T.Color(hex))
  return colors.get(hex)
}

// Per-vertex emission lets lit windows, lanterns and continuous colour waves
// coexist in the same mesh without creating hundreds of light objects.
export function solids(uniforms,options={},software=false) {
  const mat = new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.68,...options})
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    // At high roughness the filtered environment is a broad sky/ground
    // gradient. Avoid multiple cube-UV lookups per fragment on the CPU.
    // Preserve the GGX sun, shadow maps, normal maps and point lighting.
    if(software)roughSky(shader)
    shader.vertexShader = 'attribute float glow; varying float vGlow; varying vec3 vWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vGlow=glow; vWorld=(modelMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader = 'uniform float lamps; uniform float clock; varying float vGlow; varying vec3 vWorld;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
      ['#include <emissivemap_fragment>',
      'if(vGlow>0.) totalEmissiveRadiance+=lamps*vGlow*vColor.rgb;',
      'if(vGlow<0.) {vec3 tint=mix(vec3(.19,.64,1.),vec3(1.,.35,.52),.5+.5*cos(clock*1.1+vWorld.z*.123+vWorld.x*.18+vWorld.y*.3));',
      'totalEmissiveRadiance+=lamps*abs(vGlow)*tint*tint*1.8;}'].join('\n'))
  }
  if(mat.normalMap)mat.userData.period=3.2
  return mat
}

// Keep texture contrast low on painted surfaces so the underlying pigments
// survive both backlight and close inspection.
export function finishTexture(material, strength) {
  return {normalMap:material.normalMap,roughnessMap:material.roughnessMap,normalScale:new T.Vector2(strength,strength)}
}


// A moving group is never treated as a static occludable object.
export function movingGroup(root){
  root.userData.dynamic=true
  return root
}
