import * as T from 'three'
import { Batch, V, rand, movingGroup } from './build.js'
import { roof } from './pagoda.js'
import { channel,han } from './ground.js'

import { yingwuzhou, vehicles } from './suspension.js'

export function bridge(scene,mat,uniforms) {
  const b=new Batch(scene,'武汉长江大桥')
  const iron=0xb44a2d,stone=0xc6afa2,light=0xffac45
  // Nine main spans, ten piers, rail bed below the roadway.
  for(let i=0;i<10;i++) {
    const x=(i-4.5)*12
    b.box(x,.45,0,2.1,1.3,5.65,0x64544b)
    b.box(x,3,0,1.46,4.35,4.84,stone,.09)
    b.box(x,5.24,0,1.93,.48,5.27,0xdacbaf,.24)
    for (const z of [-2.46,2.46]) b.box(x,3.1,z,.61,4.06,.08,0xffac5b,.74)
  }
  b.box(0,5.76,0,146,.49,4.7,0x5b3931)
  b.box(0,8.85,0,151,.55,5.8,0x56545a)
  b.box(0,9.155,0,151,.07,.07,0xffbf55,.36)
  for(const s of [-1,1]) {
    for(const z of [.63,1.4]) b.box(0,6.09,s*z,144,.12,.09,0xbfb8b2)
    b.box(0,9.15,s*2.52,150,.19,.68,0xac9281)
    for(const y of [5.66,8.55]) {
      b.box(0,y,s*2.28,144,.31,.32,iron,.48)
      b.box(0,y,s*2.48,144,.085,.08,light,2.8)
    }
    for(let i=0;i<48;i++) {
      const x=-72+3*i, z=2.28*s
      b.box(x,7.15,z,.17,2.94,.18,iron,.52)
      b.beam(V(x,5.8,z),V(x+1.5,8.58,z),.14,0xe68843,1.28)
      b.beam(V(x+1.5,8.58,z),V(x+3,5.8,z),.14,0xe68843,1.28)
      b.box(x,9.14,1.08*s,1.72,.035,.065,0xe4d8c0)
      if(s<0)b.box(x,9.42,2.82*s,.08,.54,.08,iron)
      if(s<0&&i%2===0){
        b.box(x,10.06,s*2.7,.07,1.92,.07,0x8b7b62)
        b.box(x,11.02,s*2.56,.25,.19,.48,0xffde90,4.4)
      }
    }
    if(s<0)b.box(0,9.65,2.84*s,150,.12,.13,0xffcb71,2.2)
    for(const q of [-1,1]) {
      const x=s*56,z=q*4
      b.box(x,7,z,3.95,13.4,2.9,stone,.15)
      b.box(x,8.76,z,4.47,.56,3.49,0xe1b789,.5)
      for(let j=-1;j<2;j++) {
        b.box(x+j*.98,11.58,z+q*1.5,.57,2.91,.1,0x692e23,.25)
        b.box(x+j*.98,11.58,z+q*1.58,.36,2.79,.05,light,1.47)
      }
      for(const sign of [-1,1]) b.box(x+sign*2,11.6,z,.11,2.9,1.53,0xffab5a,.78)
      for(let j=0;j<3;j++) b.box(x,13.68+j*.28,z,4.68-j*.36,.26,3.74-j*.24,j===1?light:0x9f4f30,j===1?2:.23)
      const pavilion=new Batch(scene,'桥头堡')
      roof(pavilion,14.73,2.57,.1,1.56,true,false)
      pavilion.finish(mat).position.set(x,0,z)
    }
    for(const x of [62,69]) b.box(x*s,3,0,1.3,6,4.37,stone)
  }
  b.finish(mat)
  yingwuzhou(scene,mat)
  const traffic=vehicles(scene,mat,uniforms)
  const train=new Batch(scene,'列车')
  for(let j=0;j<6;j++) {
    const x=-5.4*j
    train.box(x,6.98,1,5.23,1.4,1.42,0xe8e5ce)
    train.box(x,6.6,1,5.29,.21,1.46,0x294a84)
    for(let k=0;k<8;k++) train.box(x+k*.62-2.15,7.2,1,.41,.43,1.44,0xffda87,1.6)
  }
  const rail=movingGroup(train.finish(mat))
  return (t,coachX,camera)=>{
    traffic(t,coachX,camera)
    rail.position.x=(rail.position.x+74+t*8)%174-74
  }
}

export function ships(scene,mat,uniforms) {
  const wakeMaterial=new T.ShaderMaterial({
    uniforms,transparent:true,forceSinglePass:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float clock,night;
      varying vec2 p;
      void main(){
        float x=abs(p.x-.5)*2., t=p.y;
        float beat=sin(t*62.-clock*4.6+x*9.)*.041+sin(t*127.+x*14.-clock*9.)*.034;
        float bow=abs(x-.084-.79*t+beat*(.21+t));
        float crest=exp(-bow*35.)+.3*exp(-bow*13.);
        float churn=exp(-x*(6.+9.*t))*(.62+.38*cos(x*63.+t*45.-clock*6.));
        float fizz=.74+.26*sin(sin(x*91.+t*156.)*5.+clock*3.+t*226.);
        float opacity=(crest+churn)*fizz*smoothstep(.02,.21,t)*pow(1.-t,1.53);
        gl_FragColor=vec4(mix(vec3(.76,.91,1.),vec3(.15,.38,.52),night),opacity);
      }`
  })
  const wakeGeometry=new T.PlaneGeometry(12.5,26,1,1).rotateX(Math.PI/2).translate(0,.073,14)
  const all=[]
  for(let i=0;i<21;i++) {
    const boat=new Batch(scene,i>15?'汉江游船':'长江游船')
    const ring=(w,y,len)=>[V(-w,y,len),V(w,y,len),V(w,y,-len),V(-w,y,-len)]
    boat.prism(ring(.75,-.26,3.9),ring(1.09,.57,4.95),0x982e24,.35)
    boat.box(0,.63,0,2.27,.14,9.9,0xffc054,1.2)
    for(let j=0;j<2;j++) {
      const y=1+j*.74
      boat.box(0,y,.43,1.74,.65,7.61-j*1.35,0xf4eee2,.2)
      for(let k=0;k<10-j*2;k++) boat.box(0,y,.43+(k-4.5+j)*.69,1.81,.43,.48,0xffbe5b,1.8)
      boat.box(0,y+.34,.43,2.11,.12,8.42-j*1.35,0xffedb5,1.35)
    }
    boat.box(0,2.5,-1.7,1.34,.83,1.62,0x69819b)
    boat.box(0,2.9,-1.7,1.58,.08,1.73,0xffd489,1.95)
    boat.box(0,3.09,.6,.11,1.77,.12,0xffe6ad,1.34)
    for(const s of [-1,1]){
      boat.beam(V(s, .58,-4.7),V(0,.68,-6.3),.115,0xffce76,2.3)
      boat.face(V(0,.67,-6.25),V(s,.6,-4.82),V(.67*s,-.23,-3.8),V(0,-.2,-5.2),0xa34226,.48)
      for(let k=0;k<17;k++)boat.box(s*1.05,.876,k*.54-4.3,.026,.43,.029,0xf5eac1,.45)
      boat.box(s*1.05,1.086,0,.05,.045,8.86,0xffc978,2.4)
      boat.box(s*1.036,.37,0,.1,.066,8.69,0x69cfff,2.7)
    }
    const g=movingGroup(boat.finish(mat)),s=i%2?1:-1
    const wake=new T.Mesh(wakeGeometry,wakeMaterial)
    g.add(wake)
    const branch=i>=16
    g.scale.setScalar((branch?.51:.8)+rand()*.23)
    all.push({g,s,branch,wake,offset:s*(branch?3:i%4<2?12:24),speed:1.85+rand()*.67,
      progress:branch?(i-16)*52+rand()*12:i*34+rand()*6})
  }
  return (dt,t)=>{
    for(const boat of all){
      const {g,s,branch,offset,speed,wake}=boat
      const period=branch?260:550
      const u=boat.progress=T.MathUtils.euclideanModulo(boat.progress-s*dt*speed,period)
      const along=u-(branch?310:306),fn=branch?han:channel
      const across=fn(along)+offset
      g.position.set(branch?along:across,.036*Math.sin(t*1.2+offset),branch?across:along)
      const heading=Math.atan((fn(along+1)-fn(along-1))/2)
      g.rotation.y=(branch?Math.PI/2-heading:heading)+(s<0?Math.PI:0)
      wake.position.y=-g.position.y/g.scale.y
    }
  }
}
