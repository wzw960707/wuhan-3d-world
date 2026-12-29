import * as T from 'three'
import {Batch,V,tau,clamp} from './build.js'

const smooth=T.MathUtils.smoothstep
// Both chopsticks pivot at the glove. The two tips approach the
// bundle symmetrically without changing the midpoint of the grip.
const grip=V(.187,.11,.082)
const axis=V(-grip.y,grip.x,0).normalize()
export function noodleBite(parent,lit,soup){
  const sticks=[-1,1].map(side=>{
    const b=new Batch(parent,'竹筷 · '+(side<0?'内':'外'))
    const at=t=>grip.clone().multiplyScalar(t-1).add(V(0,0,side*(.011+.005*t)))
    b.beam(at(0),at(1.53),.009,0xe0a669,.16)
    b.beam(at(1.34),at(1.54),.013,0x912e24,.26)
    b.beam(at(1.37),at(1.4),.014,0xffce78,.48)
    const stick=b.finish(lit)
    stick.position.copy(grip)
    return {stick,side}
  })

  // Reuse the same tubes throughout the bite. Each cross section follows
  // the curve between the moving chopsticks and the noodles in the bowl.
  const count=4,rings=13,sides=6
  const position=new T.BufferAttribute(new Float32Array(count*rings*sides*3),3)
  position.setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry(),indices=[],colors=[]
  for(let i=0;i<count;i++){
    const color=new T.Color(soup?0xf6ead1:i%2?0xffca6b:0xf2a733)
    for(let j=0;j<rings;j++)for(let k=0;k<sides;k++){
      colors.push(color.r,color.g,color.b)
      if(!j)continue
      const a=(i*rings+j)*sides+k,b=a-k+(k+1)%sides
      indices.push(a-sides,b-sides,a,b-sides,b,a)
    }
  }
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('glow',new T.Float32BufferAttribute(new Float32Array(position.count).fill(.31),1))
  geometry.setIndex(indices)
  const strands=new T.Mesh(geometry,lit)
  strands.name='面条'
  strands.frustumCulled=false
  strands.receiveShadow=true
  parent.add(strands)
  const tail=V(),tangent=V(),binormal=V(),normal=V()
  const curve=Array.from({length:rings},()=>V())
  const left=V(1,0,0)
  return (age,bowl,tip,level)=>{
    const open=1-smooth(age,0,.22)+smooth(age,1.16,1.52)
    for(const {stick,side} of sticks)stick.quaternion.setFromAxisAngle(axis,side*open*.073)
    strands.visible=age<1.18
    if(!strands.visible)return
    strands.rotation.z=-parent.rotation.z
    tail.subVectors(bowl,tip)
    tail.x+=.039
    tail.y+=.125-level
    tail.z-=.024
    for(let i=0;i<count;i++){
      const swallowed=smooth(age,.73+i*.021,1.09+i*.03)
      const length=1-swallowed
      const radius=.0036*clamp(length*8,0,1)
      for(let j=0;j<rings;j++){
        const t=j/(rings-1),u=t*length
        const phase=i*1.72+u*7.8+age*3
        // Pinch the bundle between the tips. The lower end stays in
        // the bowl until the bite reaches the mouth, then hangs freely.
        const fan=Math.min(1,u*3.5)
        curve[j].set(
          tail.x*u+(i%2?1:-1)*.0034*length+.013*fan*Math.sin(phase),
          tail.y*u-.014*Math.sin(u*Math.PI),
          tail.z*u*(1-swallowed*.76)+(i<2?-1:1)*.00355*length+.009*fan*Math.cos(phase)+.024*u*(1-u))
      }
      for(let j=0;j<rings;j++){
        tangent.subVectors(curve[Math.min(j+1,rings-1)],curve[Math.max(j-1,0)]).normalize()
        // The bundle can momentarily lie parallel to the rim at pickup.
        normal.crossVectors(tangent,left)
        if(normal.lengthSq()<1e-8)normal.set(0,0,1)
        else normal.normalize()
        binormal.crossVectors(tangent,normal)
        const p=curve[j]
        for(let k=0;k<sides;k++){
          const c=Math.cos(tau*k/sides)*radius,s=Math.sin(tau*k/sides)*radius
          position.setXYZ((i*rings+j)*sides+k,
            p.x+c*normal.x+s*binormal.x,p.y+c*normal.y+s*binormal.y,p.z+c*normal.z+s*binormal.z)
        }
      }
    }
    position.needsUpdate=true
    geometry.computeVertexNormals()
  }
}


// Both gloves are built in their contact frames. The left fingers support
// the sloping porcelain. The right fingers curl around the two shafts.
export function noodleGlove(elbow,lit,side){
  const b=new Batch(elbow,side<0?'手套 · 托碗':'手套 · 持筷')
  const cloth=0x223141,pad=0x445366
  if(side<0){
    const at=(angle,y)=>{
      const r=(.093+.09*(y-.018)/.1045)*.78+.008
      return V(.144-r*Math.cos(angle),.78*y-.059,r*Math.sin(angle)-.013)
    }
    b.box(.004,0,0,.043,.067,.092,cloth)
    for(let i=0;i<4;i++){
      const a=(i-1.5)*.223
      b.beam(at(a,.083),at(a,.019),.022,cloth)
      b.beam(at(a,.019),V(.092,-.064,.069*Math.sin(a)-.013),.019,pad)
    }
    b.beam(V(-.011,.009,.029),V(-.018,.061,.022),.027,cloth)
    b.beam(V(-.018,.061,.022),V(.002,.075,.017),.023,pad)
  }else{
    const along=grip.clone().normalize(),sideways=V().crossVectors(along,axis)
    const at=(i,t)=>along.clone().multiplyScalar((i-1.5)*.022)
      .addScaledVector(axis,.022*Math.cos(t)).addScaledVector(sideways,.034*Math.sin(t))
    for(let i=0;i<4;i++)for(let j=0;j<6;j++)
      b.beam(at(i,-.33+j*.65),at(i,-.33+(j+1)*.65),.018,j===5?pad:cloth)
    b.beam(at(-.45,-.24),at(3.6,-.24),.044,cloth,.03,.032)
    b.beam(at(2,-.27),at(1,-1.16),.026,cloth)
    b.beam(at(1,-1.16),at(-.3,-1.94),.024,pad)
  }
  const glove=b.finish(lit)
  glove.position.y=-.355
  glove.visible=false
  return glove
}
