import * as T from 'three'
import {mainViewOnly,movingGroup} from './build.js'
import {cityHeight} from './routes.js'
import {walkLength} from './walk.js'

// Measure from the destination so arrows remain anchored to the pavement
// when the explorer advances or consumes a waypoint. The nearest and the
// furthest arrows fade in their own space without a scrolling texture.
export function trailMarks(origin,path){
  const total=walkLength(origin,path),spacing=2.35
  const marks=[]
  let along=total-Math.floor((total-.8)/spacing)*spacing
  let {x,z}=origin,travelled=0
  for(const [u,v] of path){
    const length=Math.hypot(u-x,v-z)
    if(length===0)continue
    const dx=(u-x)/length,dz=(v-z)/length
    while(along<=travelled+length&&along<19){
      const d=along-travelled
      const a=x+d*dx,b=z+d*dz
      const opacity=T.MathUtils.smoothstep(along,.8,2)*(1-T.MathUtils.smoothstep(along,14,19))
      if(opacity>0)marks.push({x:a,z:b,dx,dz,opacity})
      along+=spacing
    }
    if(along>=19)break
    travelled+=length;x=u;z=v
  }
  return marks
}

export function routeMarks(scene){
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(8*8*3),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(8*8*4),4).setUsage(T.DynamicDrawUsage)
  const indices=[]
  for(let j=0;j<64;j+=4)indices.push(j,j+1,j+2,j,j+2,j+3)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',colors)
  geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const mesh=mainViewOnly(movingGroup(new T.Mesh(geometry,material)))
  mesh.name='步行与换乘 · 沿街路标'
  mesh.visible=false
  mesh.frustumCulled=false
  scene.add(mesh)
  return (origin,path)=>{
    mesh.visible=!!path?.length
    if(!mesh.visible)return
    let i=0
    for(const {x,z,dx,dz,opacity} of trailMarks(origin,path)){
      // Height samples at each vertex follow the actual ramps at both
      // ends of the bridge. Never stretch a mark over a sudden drop.
      const start=i,y=cityHeight(x,z)
      let valid=true
      for(const side of [1,-1])for(const [lateral,forward] of [[0,.24],[side*.29,-.053],[side*.29,-.186],[0,.102]]){
        const u=x+dx*forward+dz*lateral,v=z+dz*forward-dx*lateral
        const h=cityHeight(u,v)
        if(Math.abs(h-y)>.17)valid=false
        pos.setXYZ(i,u,h+.045,v)
        colors.setXYZW(i,1.46,.954,.334,.86*opacity)
        i++
      }
      if(!valid)i=start
    }
    geometry.setDrawRange(0,i/4*6)
    pos.needsUpdate=colors.needsUpdate=true
  }
}
