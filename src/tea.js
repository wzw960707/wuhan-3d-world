import * as T from 'three'
import {Batch,V,tau,movingGroup} from './build.js'

export const teaDuration=2.12
const smooth=T.MathUtils.smoothstep
const start=.60,stop=1.39,gravity=9.81,vx=.195,vy=-.145
const spout=V(.201,.12,0),handle=V(-.012,.256,0),axis=V(0,0,1)
const lip=.199,base=.054
const radius=y=>.061+(y-base)*.211
const flight=height=>(vy+Math.sqrt(vy*vy+2*gravity*height))/gravity
const atRest=V(-.382,0,-.102),raised=V(-.353,.422,0)
const tilt=-.793
const outlet=spout.clone().applyAxisAngle(axis,tilt).add(raised)
const low=.102,high=.177
const first=start+flight(outlet.y-low),last=stop+flight(outlet.y-high)

// Coordinates in the space of the saucer at rest. Keep the pot steady
// until the tail of the jet has landed. The cup flares outwards so volume,
// not height, grows linearly during a steady pour.
export function teaPose(age){
  const t=age??0
  const up=smooth(t,.16,.57)-smooth(t,1.64,1.99)
  const angle=tilt*up
  const origin=atRest.clone().lerp(raised,up)
  origin.y+=.06*Math.sin(up*Math.PI)
  const local=v=>v.clone().applyAxisAngle(axis,angle).add(origin)
  const fill=T.MathUtils.clamp((t-first)/(last-first),0,1)
  const level=base+(Math.cbrt(T.MathUtils.lerp(radius(low)**3,radius(high)**3,fill))-.061)/.211
  const tip=local(spout),grip=local(handle)
  const fall=flight(Math.max(0,tip.y-level))
  const from=Math.max(0,t-stop),to=Math.min(fall,t-start)
  const weight=smooth(t,0,.16)-smooth(t,1.99,teaDuration)
  const impact=smooth(t,first,first+.046)-smooth(t,last,last+.31)
  return {origin,angle,grip,weight,tip,from,to,level,fill,impact,hit:outlet.x+vx*fall}
}

export function teaPoint({tip},s){
  return V(tip.x+vx*s,tip.y+vy*s-.5*gravity*s*s,tip.z)
}

// Glazed porcelain with an open rim, foot ring and a sloping inside wall.
export function teacup(b){
  const glaze=0xa6c7b5
  const profile=[[.05,.037],[.05,.049],[.069,.053],[.098,.19],[.097,lip],
    [radius(lip),lip],[radius(base),base]]
  const point=(i,[r,h])=>V(-.086+Math.sin(tau*i/32)*r,h,Math.cos(tau*i/32)*r)
  for(let j=1;j<profile.length;j++)for(let i=0;i<32;i++){
    const a=profile[j-1],c=profile[j]
    b.face(point(i,a),point(i+1,a),point(i+1,c),point(i,c),
      j===4?0xcf9244:j>=5?0xeae6cd:j===3&&i%8===2?0x43847f:glaze,.17)
  }
  b.cyl(-.086,.052,0,.063,.063,.005,24,glaze)
}

export function teaSurface(plate){
  const geometry=new T.CircleGeometry(1,48).rotateX(-Math.PI/2)
  const uniforms={age:{value:0},impact:{value:0},hit:{value:0},fill:{value:0}}
  const liquid=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec2 p;
      void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      uniform float age,impact,hit,fill;
      void main(){
        float r=length(p),d=length(p-vec2(hit,0.));
        float ripple=impact*exp(-d*1.7)*cos(26.*d-22.*age);
        float rim=smoothstep(.81,1.,r);
        vec3 amber=mix(vec3(.31,.18,.024),vec3(.22,.103,.013),fill);
        vec3 c=mix(amber,vec3(.72,.53,.119),.7*r*r+.13*ripple);
        float sheen=1.-smoothstep(.0,.052,abs(p.y+.19*p.x+.33-.124*ripple));
        c+=vec3(1.,.86,.51)*(.22*rim+.32*sheen+.63*impact*exp(-d*d*91.));
        gl_FragColor=vec4(c,1.);
      }`
  }))
  liquid.name='东湖 · 杯中茶汤'
  plate.add(liquid)
  return (state,age)=>{
    const r=radius(state.level)+.0004
    liquid.position.set(-.086,state.level,0)
    liquid.scale.set(r,1,r)
    uniforms.age.value=age??0
    uniforms.fill.value=state.fill
    uniforms.impact.value=state.impact
    uniforms.hit.value=(state.hit+.086)/r
  }
}

// A tapered tube follows the ballistic flight. Both ends advance in time,
// so the last drops are detached from the spout before the pot rights itself.
function jet(parent){
  const geometry=new T.BufferGeometry(),vertices=new T.BufferAttribute(new Float32Array(17*8*3),3)
  geometry.setAttribute('position',vertices.setUsage(T.DynamicDrawUsage))
  const indices=[]
  for(let j=0;j<16;j++)for(let k=0;k<8;k++){
    const a=j*8+k,b=j*8+(k+1)%8
    indices.push(a,b,b+8,a,b+8,a+8)
  }
  geometry.setIndex(indices)
  const stream=new T.Mesh(geometry,new T.MeshStandardMaterial({
    color:0xe8a345,roughness:.18,emissive:0x65320a,side:T.DoubleSide
  }))
  stream.name='添茶 · 水流'
  parent.add(stream)
  return state=>{
    stream.visible=state.to>state.from
    if(!stream.visible)return
    for(let j=0;j<=16;j++){
      const t=T.MathUtils.lerp(state.from,state.to,j/16)
      const p=teaPoint(state,t),dy=vy-gravity*t,speed=Math.hypot(vx,dy)
      const r=.011*Math.sqrt(.245/speed)
      for(let k=0;k<8;k++){
        const a=k*tau/8,d=r*Math.cos(a)/speed
        vertices.setXYZ(j*8+k,p.x-d*dy,p.y+d*vx,p.z+r*Math.sin(a))
      }
    }
    vertices.needsUpdate=true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
}

export function teapot(parent,lit){
  const mount=movingGroup(new T.Group())
  mount.position.set(0,1.013,.36)
  parent.add(mount)
  const celadon=0x629e93,gold=0xefa94e
  const b=new Batch(mount,'添茶 · 提梁壶')
  b.cyl(0,.011,0,.079,.071,.022,22,celadon)
  b.cyl(0,.046,0,.101,.079,.048,22,celadon,.16)
  b.cyl(0,.095,0,.078,.101,.05,22,celadon,.18)
  b.cyl(0,.125,0,.072,.081,.01,22,gold,.36)
  b.cyl(0,.14,0,.026,.075,.02,22,celadon,.22)
  b.cyl(0,.158,0,.018,.014,.022,12,gold,.31)
  const arc=i=>V(-.012+.089*Math.cos(i*Math.PI/20),.111+.145*Math.sin(i*Math.PI/20),0)
  for(let j=0;j<20;j++)b.beam(arc(j),arc(j+1),.019,j%4?0x85462e:gold,.18)
  b.beam(V(.077,.055,0),V(.149,.11,0),.04,celadon,.13)
  b.beam(V(.142,.108,0),spout,.026,celadon,.24)
  b.beam(V(.19,.118,0),spout,.029,gold,.37)
  const pot=b.finish(lit)
  const stream=jet(mount)
  return state=>{
    pot.position.copy(state.origin)
    pot.rotation.z=state.angle
    stream(state)
  }
}
