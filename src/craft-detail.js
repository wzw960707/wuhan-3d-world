import * as T from 'three'
import {Batch,V,tau} from './build.js'

const brass=0xffc774,ink=0x233945,ivory=0xffe8c4

// Each response is a function of the tool pose, including when scrubbing
// backwards. Keep moving surfaces out of the fixed façade's colour cache.
export function workpiece(rig,prop,job,lit,x,z){
  const b=new Batch(rig,'手艺 · '+job)
  const smooth=T.MathUtils.smoothstep
  if(job==='揭笼'){
    // A softly feathered plume rises only through the gap under the lid.
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{phase:{value:0},opening:{value:0}},
      vertexShader:`varying vec2 v;void main(){
        v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader:`uniform float phase,opening;varying vec2 v;
      void main(){
        float plume=0.;
        for(int i=0;i<3;i++){
          float j=float(i),r=v.x-.23-.24*j-.056*sin(v.y*8.+phase*2.+j);
          float w=.052+.085*v.y;
          plume+=exp(-r*r/(w*w))*(.75+.22*sin(v.y*13.-phase*4.+j));
        }
        gl_FragColor=vec4(1.,.914,.79,.44*opening*plume*(1.-smoothstep(.24,1.,v.y)));
      }`
    })
    const vapor=new T.Mesh(new T.PlaneGeometry(.346,.18).translate(0,.09,0),material)
    vapor.name='蒸汽'
    vapor.position.set(x,1.261,z+.097)
    b.group.add(vapor)
    return (t,k)=>{
      vapor.visible=k>.04
      material.uniforms.phase.value=t
      material.uniforms.opening.value=smooth(k,.04,.53)
      vapor.scale.y=k
    }
  }
  if(job==='掌勺'){
    for(let i=0;i<13;i++){
      const a=i*2.4,r=.073+.034*Math.cos(i*1.6)
      b.box(r*Math.sin(a),0,r*Math.cos(a),.027,.013,.018,i%3?0x76af53:0xffb45a,.42,a)
    }
    const spices=b.finish(lit)
    spices.position.set(x,1.19,z)
    return t=>{spices.rotation.y=2*t-.54}
  }
  if(job==='斟茶'){
    for(let i=0;i<20;i++){
      const at=n=>V(.054*Math.cos(n*tau/20),0,.054*Math.sin(n*tau/20))
      b.beam(at(i),at(i+1),.005,0xffc980,.75)
    }
    const ring=b.finish(lit)
    ring.position.set(.244,1.131,z)
    return (t,k)=>{
      const rise=smooth(k,.49,.74)
      ring.visible=rise>0
      ring.scale.setScalar(rise*(.69+.31*Math.sin(t*10)))
    }
  }
  if(job==='翻页'){
    // Bend a paper strip around its spine, shortening its horizontal
    // projection as it curls. The ruled marks use the same deformed mesh.
    const count=12,w=.192/count
    for(let i=0;i<count;i++){
      const a=i*w,c=(i+1)*w
      b.face(V(a,0,-.11),V(a,0,.11),V(c,0,.11),V(c,0,-.11),ivory,.57)
      if(i>0&&i<11)for(let j=-3;j<=3;j++){
        if(j===3&&i>6)continue
        const line=j*.024
        b.face(V(a,.001,line),V(a,.001,line+.005),V(c,.001,line+.005),V(c,.001,line),ink,.21)
      }
    }
    const page=b.finish(lit)
    prop.add(page)
    const paper=page.children[0],p=paper.geometry.attributes.position,flat=p.array.slice()
    paper.frustumCulled=false
    p.setUsage(T.DynamicDrawUsage)
    const grip=prop.getObjectByName('握点')
    return (t,k)=>{
      const angle=.86*Math.sin(Math.PI*k)
      const radius=.192/Math.max(.00001,angle)
      const project=(d,h)=>[radius*Math.sin(d/radius),h-radius*(1-Math.cos(d/radius))]
      for(let j=0;j<p.count;j++){
        const [u,v]=project(flat[j*3],flat[j*3+1])
        p.setXYZ(j,u,v,flat[j*3+2])
      }
      p.needsUpdate=true
      paper.geometry.computeVertexNormals()
      grip.position.set(...project(.171,.018),-.075)
    }
  }
  if(job==='调焦'){
    // A small moving highlight and recessed aperture behind the brass rim.
    for(let j=0;j<9;j++){
      const p=(i,r)=>V(r*Math.sin(i*tau/9),r*Math.cos(i*tau/9),0)
      b.face(p(j,.078),p(j+1,.078),p(j+2,.035),p(j+1,.035),j%2?0x3b5570:0x203d57,.24)
    }
    b.box(-.028,.039,.004,.019,.009,.004,0xb7efff,1.25)
    const iris=b.finish(lit)
    prop.add(iris)
    iris.position.z=.024
    return (t,k)=>{iris.rotation.z=-k*2.34;iris.scale.setScalar(.91+.17*k)}
  }
  if(job==='校表'){
    for(let j=0;j<12;j++){
      const a=j*tau/12
      b.box(.029*Math.cos(a),.029*Math.sin(a),0,.013,.012,.01,brass,.53,a)
    }
    b.box(0,0,0,.049,.006,.009,brass,.48)
    const wheel=b.finish(lit)
    wheel.position.set(x-.078,1.13,z+.098)
    return t=>{wheel.rotation.z=.64*Math.sin(t*8)}
  }
  if(job==='拨弦'){
    const strings=[]
    for(let i=-3;i<=3;i++){
      for(const s of [-1,1])b.beam(V(.276*s,0,i*.029),V(.112,0,i*.029),.006,ivory,.93)
      strings.push(i*.029)
    }
    const harp=b.finish(lit)
    harp.position.set(x,1.17,z)
    const mesh=harp.children[0],p=mesh.geometry.attributes.position,flat=p.array.slice()
    p.setUsage(T.DynamicDrawUsage)
    return t=>{
      const pick=.091*Math.cos(t*3)
      for(let j=0;j<p.count;j++){
        const u=flat[j*3]
        if(Math.abs(u-.112)>.01)continue
        const line=strings[Math.floor(j/48)],d=pick-line
        const wave=.012*Math.exp(-Math.abs(d)*38)*Math.sin(t*48+line*85)
        p.setY(j,flat[j*3+1]+wave)
      }
      p.needsUpdate=true
    }
  }
  // Stamp remains on the paper on the upstroke. A fresh sheet is
  // presented during the high part of the cycle.
  for(const s of [-1,1]){
    b.box(s*.035,0,0,.007,.002,.076,0xc32b25,.23)
    b.box(0,0,s*.035,.076,.002,.007,0xc32b25,.23)
    b.box(s*.015,0,0,.006,.002,.044,0xc32b25,.23)
    b.box(0,0,s*.013,.044,.002,.006,0xc32b25,.23)
  }
  const stamp=b.finish(lit)
  stamp.position.set(x,1.19,z)
  return (t,k)=>{stamp.visible=k<.01||Math.cos(t)>0&&k<.95}
}
