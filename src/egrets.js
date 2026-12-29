import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Euler,Mesh,Sphere} from 'three'
import {V,movingGroup,tau} from './build.js'

// Keep each circuit over open water, clear of the two bridge decks.
// Forward is local +Z. Followers trail along the arc, offset across it.
export const flights=[
  {name:'东湖',x:244,y:6.8,z:-269,radius:14,rate:.358,start:2.03},
  {name:'汉口江滩',x:-9,y:14.8,z:-154,radius:22,rate:-.268,start:1.14},
  {name:'鹦鹉洲',x:2,y:18.6,z:169,radius:24,rate:.249,start:-.47}
]
export function flightPose(flight,index,t){
  const {radius,rate,start}=flight
  const side=index%2?1:-1,rank=Math.ceil(index/2)
  const angle=start+rate*t-Math.sign(rate)*rank*2.55/radius
  const r=radius+side*rank*1.71
  const phase=t*(2.46+.077*index)*tau+index*2.31
  const stroke=.5+.5*Math.cos(.89*t+index*.73)
  const flap=Math.min(1,stroke*2.7)
  // Bank into the turn, with the outer wingtip higher. The wrist
  // trails the shoulder on each upstroke and levels out while gliding.
  const bank=Math.atan(rate*Math.abs(rate)*r/9.81)
  const wing=.13+.63*Math.sin(phase)*flap
  const wrist=-.036+flap*(.33*Math.sin(phase-.93)-.17)
  return {offset:V(r*Math.cos(angle),.72*Math.sin(2*angle+1)+index*.124-.049*flap*Math.sin(phase),r*Math.sin(angle)),
    yaw:-angle+(rate<0?Math.PI:0),bank,wing,wrist}
}

// One articulated mesh per flock. Indices and colours are fixed. The
// wrist pivots about the end of the upper wing, leaving no elbow seam.
function flock(scene,lit,flight){
  const shape=[],tints=[],indices=[],joints=[]
  const white=0xf8f4de,tip=0xb7c4c8,quill=0x7d8b93
  function face(a,b,c,d,color,side=0,joint=0){
    const i=shape.length
    shape.push(a,b,c,d)
    indices.push(i,i+1,i+2,i,i+2,i+3)
    for(let j=0;j<4;j++){
      tints.push(...[16,8,0].map(s=>((color>>s&255)/255)**2.2))
      joints.push([side,joint])
    }
  }
  // The tucked neck forms a shallow S above the breast. Feet trail
  // beyond the tail, aligned with the direction of flight.
  const profile=[[-.39,.035,.012],[-.156,0,.084],[.044,0,.092],[.179,.027,.067],
    [.123,.119,.045],[.236,.16,.05],[.301,.155,.025],[.466,.137,.002]]
  const ring=([z,y,r],j)=>V(r*.86*Math.cos(j*tau/6),y+r*Math.sin(j*tau/6),z)
  for(let i=1;i<profile.length;i++)for(let j=0;j<6;j++){
    const a=profile[i-1],b=profile[i]
    face(ring(a,j),ring(a,j+1),ring(b,j+1),ring(b,j),i===7?0xe49824:white)
  }
  for(const s of [-1,1]){
    face(V(.031*s,0,-.173),V(.044*s,0,-.173),V(.072*s,-.062,-.589),V(.062*s,-.062,-.589),0x292b34)
    const wrist=.417*s
    face(V(.05*s,0,.105),V(wrist,0,.169),V(wrist,0,-.12),V(.048*s,0,-.205),white,s,1)
    face(V(wrist,0,.169),V(.766*s,0,.102),V(.74*s,0,-.043),V(wrist,0,-.12),white,s,2)
    for(let k=0;k<7;k++){
      const feather=(j,f)=>{
        const u=j/7
        const x=.417+.346*u+f*(.025+.189*u)
        return V(x*s,-.055*f*f,-.094+.16*u+f*(-.107+.087*u))
      }
      face(feather(k,0),feather(k+1,0),feather(k+.94,1),feather(k+.12,1),k>4?quill:tip,s,2)
    }
  }
  const count=5,geometry=new BufferGeometry()
  const pos=new BufferAttribute(new Float32Array(shape.length*count*3),3).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(Array(count).fill(tints).flat()),3))
  geometry.setAttribute('glow',new BufferAttribute(new Float32Array(pos.count).fill(.08),1))
  geometry.setIndex(Array.from({length:count},(_,i)=>indices.map(n=>n+i*shape.length)).flat())
  geometry.boundingSphere=new Sphere(V(),flight.radius+6)
  const mesh=movingGroup(new Mesh(geometry,lit))
  mesh.name='白鹭 · '+flight.name
  mesh.position.set(flight.x,flight.y,flight.z)
  mesh.receiveShadow=true
  scene.add(mesh)
  const p=V(),rotation=new Euler(0,0,0,'YXZ'),axis=V(0,0,1)
  return t=>{
    for(let i=0;i<count;i++){
      const {offset,yaw,bank,wing,wrist}=flightPose(flight,i,t)
      rotation.set(0,yaw,bank)
      for(let j=0;j<shape.length;j++){
        const [s,joint]=joints[j]
        p.copy(shape[j])
        if(joint===2){
          p.x-=.417*s
          p.applyAxisAngle(axis,s*wrist)
          p.x+=.417*s
        }
        if(joint)p.applyAxisAngle(axis,s*wing)
        p.applyEuler(rotation).add(offset)
        pos.setXYZ(i*shape.length+j,p.x,p.y,p.z)
      }
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
  }
}
export function egrets(scene,lit){
  const update=flights.map(f=>flock(scene,lit,f))
  return t=>{for(const group of update)group(t)}
}
