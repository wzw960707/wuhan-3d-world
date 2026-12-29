import * as T from 'three'
import {districts,shopPlots} from './streets.js'

// Split only large, stationary batches, without moving UVs or recomputing
// normals at seams. Keep the original vertex buffers shared by all cells.
export function cells(geometry,size){
  const bins=new Map(),p=geometry.attributes.position,index=geometry.index.array
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    const x=Math.floor((p.getX(a)+p.getX(b)+p.getX(c))/(3*size))
    const z=Math.floor((p.getZ(a)+p.getZ(b)+p.getZ(c))/(3*size))
    const key=x*1024+z
    if(!bins.has(key))bins.set(key,{ids:[],bounds:new T.Box3()})
    const {ids,bounds}=bins.get(key)
    ids.push(a,b,c)
    for(let j=i;j<i+3;j++)bounds.expandByPoint(vertex.fromBufferAttribute(p,index[j]))
  }
  return Array.from(bins.values(),({ids,bounds})=>{
    const part=new T.BufferGeometry()
    for(const [name,attribute] of Object.entries(geometry.attributes))part.setAttribute(name,attribute)
    part.setIndex(ids)
    part.boundingBox=bounds
    part.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    return part
  })
}
const vertex=new T.Vector3()

// Only the solid back wall of a shop can occlude another mesh. Test the
// extrema of a box against the pyramid running from the eye through the
// wall. In particular, a tower that peeks over the roof is never culled.
const walls=districts.flatMap(d=>shopPlots(d).map(({x,z,height,side})=>({
  x:x+side*1.91,z,top:height+1.84
})))
export function behindWall(box,eye,wall){
  const {min,max}=box
  const dx=wall.x-eye.x
  const near=dx>0?min.x-eye.x:eye.x-max.x
  if(near<=Math.abs(dx)||Math.abs(dx)<.1)return false
  const far=dx>0?max.x-eye.x:eye.x-min.x
  for(const d of [near,far]){
    const t=Math.abs(dx)/d
    if(eye.y+t*(max.y-eye.y)>wall.top||eye.y+t*(min.y-eye.y)<1.24||
      eye.z+t*(max.z-eye.z)>wall.z+2.96||eye.z+t*(min.z-eye.z)<wall.z-2.96)return false
  }
  return true
}

// Test static bounds once per camera pose, independently of the mirror's
// view and of animated actors. Keep nearby shadow casters on the sun pass.
export function streetVisibility(scene){
  scene.updateMatrixWorld(true)
  const entries=[],groves=[]
  scene.traverse(node=>{
    // LOD.update writes the visible flag of its immediate children when
    // the render list is built. Cull tree clusters at their common parent.
    if(node.userData.grove){
      groves.push(node)
      return
    }
    if(!node.isMesh||node.userData.dynamic||!node.frustumCulled||node.parent?.userData.grove)return
    for(let p=node.parent;p;p=p.parent)if(p.userData.dynamic)return
    if(!node.isInstancedMesh&&!node.geometry.boundingBox)node.geometry.computeBoundingBox()
    if(node.isInstancedMesh&&!node.boundingBox)node.computeBoundingBox()
    const box=(node.isInstancedMesh?node.boundingBox:node.geometry.boundingBox).clone().applyMatrix4(node.matrixWorld)
    entries.push({node,box})
  })
  const frustum=new T.Frustum(),vp=new T.Matrix4()
  let changed=[]
  function restore(){
    for(const node of changed)node.visible=true
    changed.length=0
  }
  function cull(camera,volume,close=true,mirrorArea=null,blocked=null){
    camera.updateMatrixWorld()
    const eye=camera.position
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(mirrorArea)cropProjection(vp,mirrorArea)
    frustum.setFromProjectionMatrix(vp)
    const casts=box=>volume&&(volume.intersectsBox?volume.intersectsBox(box):box.distanceToPoint(volume)<(close?24:148))
    const outside=box=>!frustum.intersectsBox(box)||blocked?.(box,eye)
    for(const lod of groves){
      if(!lod.visible)continue
      const {box,select}=lod.userData.grove
      const shadow=casts(box)
      if(!shadow&&outside(box)){
        lod.visible=false
        changed.push(lod)
        continue
      }
      select(shadow?null:frustum)
    }
    const nearby=!close?[]:walls.filter(w=>Math.abs(w.x-eye.x)<25&&Math.abs(w.z-eye.z)<25)
    for(const {node,box} of entries){
      if(!node.visible||!node.layers.test(camera.layers))continue
      if(node.castShadow&&casts(box))continue
      if(outside(box)||nearby.some(w=>behindWall(box,eye,w))){
        node.visible=false
        changed.push(node)
      }
    }
  }
  return {cull,restore}
}

// Three's hysteresis reads the visible flag left by the last camera. A
// low-resolution mirror should never make the next main view change level.
export class CameraLOD extends T.LOD {
  #history=new WeakMap()
  update(camera){
    const prior=this.#history.get(camera)??0
    for(let i=1;i<this.levels.length;i++)this.levels[i].object.visible=i===prior
    super.update(camera)
    this.#history.set(camera,this.getCurrentLevel())
  }
}

// Crop clip space to the actual mirror scissor, including the ripple margin.
// The oblique near plane and homogeneous w are unaffected.
export function cropProjection(matrix,{x,y,z:right,w:top}){
  const m=matrix.elements
  for(let i=0;i<16;i+=4){
    m[i]=(m[i]-(x+right-1)*m[i+3])/(right-x)
    m[i+1]=(m[i+1]-(y+top-1)*m[i+3])/(top-y)
  }
  return matrix
}
