import * as T from 'three'
import {V} from './build.js'

export const stirDuration=1.2
export const canStir=id=>id==='hotdry'||id==='noodles'

// A sweep from the centre outwards folds the sesame sauce through the
// noodles. Work from the original vertices so skipping a frame, packing an
// order halfway through or starting a new bowl cannot accumulate a twist.
export function sesame(geometry,begin,end,sticks){
  const {position,color}=geometry.attributes
  const original=position.array.slice(begin*3,end*3)
  const pale=color.array.slice(begin*3,end*3)
  const sauce=new T.Color(0xb95414)
  const pivot=V(.0455,.186,.04),axis=V(0,1,0),offset=V()
  let previous=0
  return (age,repeated=false)=>{
    const t=age==null?0:T.MathUtils.clamp(age/stirDuration,0,1)
    const progress=T.MathUtils.smoothstep(t,0,1)
    const turn=progress*Math.PI*2
    const coat=repeated?1:progress
    if(sticks&&sticks.userData.turn!==turn){
      sticks.userData.turn=turn
      // Keep the handle on the customer's right as the tips make a loop.
      sticks.rotation.set(.118*Math.sin(turn),.25*Math.sin(turn),-.14*(1-Math.cos(turn)))
      sticks.position.copy(pivot).applyAxisAngle(axis,turn)
      sticks.position.y+=.041*Math.sin(progress*Math.PI)**2
      sticks.position.sub(offset.copy(pivot).applyQuaternion(sticks.quaternion))
    }
    if(previous!==coat){
      previous=coat
      for(let i=begin;i<end;i++){
        const j=(i-begin)*3,x=original[j],z=original[j+2],r=Math.hypot(x,z)
        const swirl=1.48*coat*(1-T.MathUtils.smoothstep(r,.018,.175))
        const c=Math.cos(swirl),s=Math.sin(swirl)
        position.setXYZ(i,c*x+s*z,original[j+1]+.014*Math.sin(Math.PI*coat)*Math.sin(swirl),c*z-s*x)
        const amount=T.MathUtils.smoothstep(coat,r*.91,.87+r*.71)*(.62+.14*Math.cos(x*75+z*21))
        color.setXYZ(i,T.MathUtils.lerp(pale[j],sauce.r,amount),
          T.MathUtils.lerp(pale[j+1],sauce.g,amount),T.MathUtils.lerp(pale[j+2],sauce.b,amount))
      }
      position.needsUpdate=color.needsUpdate=true
      geometry.computeVertexNormals()
    }
    return .94*coat
  }
}

// One opaque surface is the broth. The old second disc hid the meniscus.
// Oil beads ride the same waves as the highlight around the chopsticks.
export function broth(parent){
  const time={value:0},contact={value:0},centre={value:new T.Vector2()}
  const geometry=new T.CircleGeometry(.18,48)
  geometry.rotateX(-Math.PI/2)
  const material=new T.ShaderMaterial({
    uniforms:{time,contact,centre},
    vertexShader:`varying vec3 p,eye;
      void main(){
        p=position;
        eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 p,eye;
      uniform float time,contact;
      uniform vec2 centre;
      void main(){
        vec2 d=p.xz-centre;
        float r=length(d),wave=cos(144.*r-12.*time)*exp(-12.*r)*contact;
        float rim=smoothstep(.165,.18,length(p.xz));
        vec2 shift=.002*wave*normalize(d+vec2(.00001));
        vec2 uv=(p.xz+shift)*57.+.074*vec2(cos(time),sin(time));
        vec2 cell=floor(uv);
        float oil=fract(sin(dot(cell,vec2(12.96,78.13)))*13758.545);
        float bead=1.-smoothstep(.11,.19,length(fract(uv)-.5));
        vec3 n=normalize(vec3(shift.x*162.-p.x*rim,1.,shift.y*162.-p.z*rim));
        vec3 h=normalize(normalize(eye)+normalize(vec3(-.21,1.,-.68)));
        float gleam=pow(max(dot(n,h),0.),61.);
        vec3 stock=mix(vec3(.52,.275,.113),vec3(.8,.42,.064),bead*step(.56,oil));
        gl_FragColor=vec4(stock*(1.+.134*wave-.24*rim)+vec3(1.,.83,.53)*(.45*gleam+.17*rim),1.);
      }`
  })
  const liquid=new T.Mesh(geometry,material)
  liquid.name='糊汤粉 · 胡椒鱼汤'
  liquid.position.y=.164
  parent.add(liquid)
  return (clock,strength,point)=>{
    centre.value.set(point?.x??.051,point?.z??-.031)
    time.value=clock
    contact.value=strength
  }
}
