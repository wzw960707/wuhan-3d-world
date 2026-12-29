import * as T from 'three'
import { Batch, V, rand, pick } from './build.js'
import { bank } from './ground.js'

export const crossing={x:11,z:112,pylons:[-46,0,46],deck:9.6}

// The middle two suspended spans share a portal. The shorter land spans
// terminate in separate anchor blocks, with viaducts beyond the anchors.
export function yingwuzhou(scene,steel){
  const b=new Batch(scene,'鹦鹉洲长江大桥 · 三塔四跨')
  const orange=0xf44713,vermilion=0xbb2d0c,rim=0xff7121,stone=0xb5a89b
  const y=crossing.deck
  b.box(0,y-.5,0,158,1,6.5,orange,.4)
  b.box(0,y+.04,0,158,.09,6.04,0x424755)
  // A flush double marking allows controlled overtaking around the coach.
  for(const z of [-.055,.055])b.box(0,y+.098,z,158,.018,.028,0xffcb81,.88)
  for(const x of crossing.pylons){
    b.cyl(x,.31,0,5.28,5.83,1.42,30,stone)
    b.box(x,1.78,0,3.69,2.73,9.43,stone)
    const top=x===0?36:34
    for(const s of [-1,1]){
      b.box(x,3.21,s*3.77,3.16,.88,2.44,stone)
      const side=(h,w,d)=>[V(x-w,h,s*3.77+d),V(x+w,h,s*3.77+d),V(x+w,h,s*3.77-d),V(x-w,h,s*3.77-d)]
      b.prism(side(3.52,1.31,.91),side(top,.79,.6),orange,.51)
      b.box(x,top+.09,s*3.77,1.82,.7,1.52,rim,1.48)
      b.box(x,top+.63,s*3.77,.23,.4,.26,0xff2e12,5)
      for(const sign of [-1,1]){
        b.beam(V(x+sign*1.12,3.55,s*4.69),V(x+sign*.71,top,s*4.39),.09,rim,2.35)
        b.beam(V(x+sign*1.306,3.55,s*3.77),V(x+sign*.80,top,s*3.77),.12,vermilion,.38)
      }
    }
    for(const [h,thick] of [[7.9,1.25],[top-5.7,1.44],[top-1.3,1.52]]){
      b.box(x,h,0,1.77,thick,7.58,orange,.54)
      b.box(x,h+.51*thick,0,1.85,.075,7.46,rim,1.98)
    }
  }
  for(const s of [-1,1]){
    b.box(69*s,4.26,0,5.6,8.65,8.73,stone)
    for(const side of [-1,1])b.box(69*s,9.71,side*3.78,5.84,2.42,1.36,orange,.72)
    b.beam(V(79*s,y-.46,0),V(110*s,1.16,0),6.55,0x70686a,0,.95)
    b.box(93*s,3,0,1.28,5.51,5.34,stone)
    b.box(0,y+.33,s*3.07,158,.48,.16,orange,.51)
    b.box(0,y+.58,s*3.07,158,.093,.115,0xffba63,3.7)
    b.box(0,y-.55,s*3.26,158,.115,.075,0xff571b,2.31)
    for(let i=-77;i<=77;i+=2){
      b.box(i,y-.4,s*3.26,.21,.85,.075,vermilion)
      if((i+77)%8===0){
        b.box(i,y+1.28,s*2.98,.052,2.51,.058,0x928675)
        b.box(i,y+2.51,s*2.74,.18,.098,.56,0xffe3b9,5)
      }
      for(const z of [1,1.97])b.box(i,y+.098,s*z,1.13,.018,.047,0xebddc6)
    }
    for(const [x0,x1,h0,h1,sag] of [[-69,-46,11,34,3],[-46,0,34,36,21],[0,46,36,34,21],[46,69,34,11,3]]){
      const point=t=>V(x0+(x1-x0)*t,h0+(h1-h0)*t-sag*4*t*(1-t),s*3.76)
      const n=(x1-x0===46)?64:32
      for(let i=0;i<n;i++){
        const p=point(i/n),q=point((i+1)/n)
        b.beam(p,q,.25,orange,.73)
        b.beam(p.clone().add(V(0,.14,0)),q.clone().add(V(0,.14,0)),.076,0xffa035,3.26)
        if(i%2===0&&i>1){
          b.beam(p,V(p.x,y-.09,s*3.2),.059,0xff8542,1.04)
          b.box(p.x,p.y,p.z,.31,.34,.33,vermilion,.4)
        }
      }
    }
  }
  b.finish(steel).position.set(crossing.x,0,crossing.z)
}

// On the compressed deck, four staggered rows fit alongside the bus.
// Shift all four continuously over the same approach distance, preserving
// their lateral order and leaving the coach its full mirror-to-mirror width.
export function laneOffset(z,distance){
  const slot=z< -1?-2.41:z<0?-1.74:z<1?-1.07:-.4
  return T.MathUtils.lerp(slot,z,T.MathUtils.smoothstep(Math.abs(distance),9,39))
}

// Reuse four vehicle meshes. The gradient streak is in local vehicle space,
// so it follows both the curved embankment and the direction of the lane.
export function vehicles(scene,mat,uniforms){
  const lanes=[]
  for(const s of [-1,1]){
    for(const offset of [.58,1.64]){
      lanes.push({s,count:14,speed:s*(offset<1?8.2:6.1),length:144,at:t=>[t-72,9.17,s*offset,0]})
      lanes.push({s,suspension:true,offset:s*offset,count:17,speed:s*(offset<1?9.4:7.8),length:152,at:t=>[t-65,9.72,112+s*offset,0]})
    }
    for(const side of [-1,1]){
      const start=side>0?-320:-34
      lanes.push({s,count:29,speed:s*6.8,length:side>0?584:294,at:t=>{
        const z=t+start,x=bank(z,side)
        return [x+5*side-s*.7,1.33,z,Math.atan2(-1,bank(z+1,side)-x)]
      }})
    }
    lanes.push({s,count:20,speed:s*6.8,length:178,at:t=>[-65+s*.72,1.85,-252+t,-Math.PI/2]})
  }
  const cars=lanes.flatMap(lane=>Array.from({length:lane.count},(_,j)=>({lane,t:(j+.62*rand())*lane.length/lane.count})))
  const body=new Batch(new T.Group(),'车身')
  body.box(0,.212,0,1.14,.305,.55,0xffffff)
  body.box(-.071,.434,0,.69,.21,.475,0x415165)
  body.box(-.09,.55,0,.59,.042,.465,0xffffff)
  const bodyMesh=body.finish(mat).children[0]
  const auto=new T.InstancedMesh(bodyMesh.geometry,mat,cars.length)
  auto.name='跨江与滨江车流'
  const lights=new Batch(new T.Group(),'车灯')
  for(const z of [-.175,.175]){
    lights.box(.58,.248,z,.06,.12,.146,0xffedcd,6)
    lights.box(-.58,.248,z,.06,.117,.146,0xff2814,5.5)
  }
  const lit=new T.InstancedMesh(lights.finish(mat).children[0].geometry,mat,cars.length)
  const geo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(-.5,0,0)
  const trails=new T.InstancedMesh(geo,new T.ShaderMaterial({
    transparent:true,forceSinglePass:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,uniforms,
    vertexShader:`varying vec2 v;void main(){
      v=uv; vec3 p=position*vec3(5.,1.,.83)+vec3(.6,.16,0.);
      gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying vec2 v;uniform float lamps;
      void main(){
        float d=abs(abs(v.y-.5)-.22);
        float glow=exp(-d*16.)+.31*exp(-d*6.);
        vec3 c=mix(vec3(1.,.042,.008),vec3(1.,.74,.38),smoothstep(.74,.79,v.x));
        gl_FragColor=vec4(c*2.7,lamps*glow*v.x*v.x);
      }`
  }),cars.length)
  const palette=[0xeff5f5,0xcf381c,0x335069,0xdba658,0x93a1ac]
  for(const car of cars)car.color=new T.Color(pick(palette))
  const frustum=new T.Frustum(),vp=new T.Matrix4(),sphere=new T.Sphere()
  // Keep a car if its body, light trail, or reflection can enter the image.
  // The width of the tapered wake is included in the bound.
  function inFrame(x,y,z,heading,mirror){
    sphere.center.set(x-1.9*Math.cos(heading),y+.3,z+1.9*Math.sin(heading))
    sphere.radius=2.7
    if(frustum.intersectsSphere(sphere))return true
    if(!mirror)return false
    sphere.center.y*=-1
    return frustum.intersectsSphere(sphere)
  }
  const meshes=[auto,lit,trails],dummy=new T.Object3D()
  for(const m of meshes){m.frustumCulled=false;scene.add(m)}
  return (dt,coachX=null,camera=null)=>{
    if(camera){
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    }
    let count=0
    cars.forEach(({lane,t,color},i)=>{
      t=T.MathUtils.euclideanModulo(t+dt*lane.speed,lane.length)
      cars[i].t=t
      let [x,y,z,a]=lane.at(t)
      if(lane.suspension&&Number.isFinite(coachX)){
        const d=x-coachX
        z=crossing.z+laneOffset(lane.offset,d)
        a=-Math.atan(laneOffset(lane.offset,d+.5)-laneOffset(lane.offset,d-.5))
      }
      const heading=a+(lane.s<0?Math.PI:0)
      if(camera&&!inFrame(x,y,z,heading,true))return
      dummy.position.set(x,y,z);dummy.rotation.y=heading;dummy.updateMatrix()
      auto.setColorAt(count,color)
      for(const m of meshes)m.setMatrixAt(count,dummy.matrix)
      count++
    })
    if(auto.instanceColor)auto.instanceColor.needsUpdate=true
    for(const m of meshes){
      m.count=count
      m.instanceMatrix.needsUpdate=true
    }
    trails.visible=uniforms.lamps?.value!==0
  }
}

