// Walkable pavement, near LOD, eye-level lines of sight. Test the animated
// grip against opaque shop fittings, stalls, neighbours and street furniture.
// Exclude the worker's own moving arm, glass, and passers-by.
import * as T from 'three'
import {V} from '../src/build.js'
import {streetscape} from '../src/streetscape.js'
import {districts,shopPlots,footprints,onStreet} from '../src/streets.js'

export function sightlines(){
  const street=new T.Scene(),mat=new T.MeshStandardMaterial({side:T.DoubleSide})
  const obstacles=footprints()
  const context={fillRect(){},strokeRect(){},fillText(){}}
  const previous=globalThis.document
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>context})}
  let update
  try{update=streetscape(street,mat,obstacles,{clock:{value:0},lamps:{value:.75}},mat)}
  finally{if(previous)globalThis.document=previous;else delete globalThis.document}
  const eye=new T.PerspectiveCamera(54,1.5,.09,2900)
  eye.layers.enable(1)
  const ray=new T.Raycaster()
  ray.layers.enable(1)
  const results=[]
  for(const d of districts){
    const [x,z]=d.point
    eye.position.set(x,3.55,z)
    eye.updateMatrixWorld()
    update(eye,eye.position,0,17,true)
    street.updateMatrixWorld(true)
    street.traverse(n=>{if(n.isLOD)n.update(eye)})
    const solid=[]
    street.traverseVisible(n=>{
      if(!n.isMesh||n.material.transparent)return
      for(let p=n;p;p=p.parent)if(p.userData.dynamic)return
      const bounds=new T.Box3().setFromObject(n)
      if(bounds.min.y<3.56&&bounds.max.y>2.92&&bounds.distanceToPoint(eye.position)<12)solid.push({n,bounds})
    })
    for(const {i,side,z:centre} of shopPlots(d)){
      const name=d.shops[i+1+(side>0?3:0)]
      const rig=street.getObjectByName('店内 · '+name)
      const grip=rig.getObjectByName('握点')
      const points=[]
      for(let j=-6;j<=6;j++){
        const p=V(x+side*.88,3.55,centre+j*.75)
        if(onStreet(p.x,p.z)&&obstacles.height(p.x,p.z,.28)<2)points.push(p)
      }
      const nearby=solid.filter(({bounds})=>bounds.distanceToPoint(rig.getWorldPosition(V()))<9)
      const visible=points.map(()=>0)
      for(let step=0;step<12;step++){
        update(eye,eye.position,step*.37,17,true)
        const target=grip.getWorldPosition(V())
        points.forEach((p,j)=>{
          ray.set(p,target.clone().sub(p).normalize())
          ray.far=p.distanceTo(target)-.033
          if(!nearby.some(({n,bounds})=>ray.ray.intersectsBox(bounds)&&ray.intersectObject(n,false).length))visible[j]++
        })
      }
      const best=Math.max(...visible)
      results.push({district:d.name,name,job:grip.parent.name,best,clear:visible.filter(n=>n>=9).length,
        seen:visible.reduce((a,b)=>a+b,0),samples:points.length*12})
    }
  }
  return results
}
