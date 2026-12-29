import * as T from 'three'
import {CameraLOD} from './visibility.js'
import { Batch,V,tau } from './build.js'
import { plaque, roof } from './pagoda.js'

const stone=0xd8c0a1,light=0xffc476,copper=0x47716b,glass=0x264158

function customs(scene,mat,uniforms){
  const b=new Batch(scene,'江汉关大楼 · 钟楼')
  b.box(0,5.38,0,21,8.43,10.54,0x9e866d,.14)
  for(const [h,w,d,k] of [[1.53,23,13,.76],[3.52,22,12,.46],[9.42,22.7,12.45,.66],[10,22,12,.4]]){
    b.box(0,h,0,w,k,d,stone,.37)
    b.box(0,h+k/2,0,w+.09,.081,d+.12,light,1.85)
  }
  for(const s of [-1,1]){
    for(let j=-5;j<=5;j++){
      for(const h of [2.57,4.76,6.8,8.52]){
        b.box(j*1.87,h,5.31*s,1.11,1.24,.13,glass,.2)
        b.box(j*1.87,h,5.41*s,.84,1.12,.13,0xf8ad5c,1.18)
        b.box(j*1.87,h,5.5*s,.09,1.15,.097,stone)
        b.box(j*1.87,h+.16,5.5*s,.94,.067,.097,stone)
      }
    }
    for(let j=0;j<=12;j++){
      const x=(j-6)*1.75
      b.cyl(x,6.44,s*5.79,.214,.273,5.56,12,stone,.32)
      for(const h of [3.95,8.86]){
        b.cyl(x,h,s*5.79,.32,.36,.32,12,stone,.53)
        b.box(x,h+.21,s*5.79,.73,.18,.73,stone,.61)
      }
    }
    for(let j=-2;j<=2;j++){
      b.box(s*10.55,6.48,j*1.97,.17,4.2,1.2,glass,.23)
      b.box(s*10.76,6.58,j*1.97-.86,.49,5.04,.58,stone,.3)
    }
  }
  for(const [h,w,k,c] of [[11.1,6.3,2.1,stone],[13.3,5.25,2.82,0xb49b7b],[16.65,5.46,3.98,stone],[19.02,5.96,.72,stone],[20.38,3.8,2.25,glass]]){
    b.box(0,h,0,w,k,w,c,.28)
    b.box(0,h+k*.5,0,w+.42,.16,w+.42,light,1.23)
  }
  for(const s of [-1,1])for(const t of [-1,1]){
    b.box(s*2.51,15.22,t*2.51,.63,6.47,.63,stone,.49)
    b.cyl(s*1.92,20.48,t*1.92,.24,.24,2.26,8,stone,.55)
    b.box(s*2.48,19.82,t*2.48,.43,1.19,.43,copper,.35)
  }
  b.cyl(0,22.41,0,.68,3.38,2.17,4,copper,.24,Math.PI/4)
  b.cyl(0,24.27,0,.069,.14,2.37,8,light,1.41)
  const group=b.finish(mat)
  group.position.set(-75,0,-92);group.rotation.y=Math.PI/2
  const dial=new T.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float hour,lamps;
      float hand(float a,float len,float w){
        vec2 p=mat2(cos(a),sin(a),-sin(a),cos(a))*v;
        return (1.-smoothstep(w,w+.023,abs(p.x)))*step(-.11,p.y)*step(p.y,len);
      }
      void main(){
        float radius=length(v), a=atan(v.x,v.y);
        float ink=max(smoothstep(.86,.89,radius),1.-smoothstep(.03,.06,radius));
        ink=max(ink,step(.64,radius)*smoothstep(.948,.98,cos(a*12.)));
        ink=max(ink,max(hand(hour*.5235988,.51,.042),hand(hour*6.2831853,.74,.026)));
        gl_FragColor=vec4(mix(vec3(1.,.759,.414)*(.68+lamps*2.3),vec3(.018,.012,.009),ink),1.);
      }`
  })
  for(let i=0;i<4;i++){
    const face=new T.Mesh(new T.CircleGeometry(1.73,48),dial)
    face.rotation.y=i*tau/4
    face.position.set(Math.sin(face.rotation.y)*2.76,16.64,Math.cos(face.rotation.y)*2.76)
    group.add(face)
  }
}

function pavilion(scene,mat){
  const b=new Batch(scene,'晴川阁 · 重檐与回廊')
  const red=0x95241a
  for(let i=0;i<5;i++)b.box(0,1.35+i*.23,0,19-i,.25,14-i*.61,stone,.16)
  for(let i=0;i<2;i++){
    const y=2.42+4.02*i,w=5.31-i*.52
    b.box(0,y+1.48,0,w*2.13,3.12,w*1.44,red,.38)
    for(const s of [-1,1]){
      for(let j=-3;j<=3;j++){
        const x=j*w/3
        b.box(x,y+1.51,s*w*.74,1.13,1.73,.075,0xfda946,1.93)
        for(const t of [-1,1])b.box(x+.21*t,y+1.51,s*w*.76,.076,1.84,.077,red,.42)
        b.cyl(x,y+1.68,s*(w*.74+.51),.13,.17,3.28,10,red,.53)
        b.box(x,y+2.93,s*(w*.74+.56),.77,.33,.74,copper,.34)
      }
      for(const h of [y,y+.61,y+3.07])b.box(0,h,s*(w*.74+.83),w*2.49,.112,.11,light,1.24)
    }
    const lod=new CameraLOD()
    b.group.add(lod)
    for(const detail of [true,false]){
      const eave=new Batch(lod,'黛瓦飞檐')
      roof(eave,y+3.4,w+.73,i?.94:w-1.26,i?2.96:.93,true,detail)
      lod.addLevel(eave.finish(mat),detail?0:110,.08)
    }
    lod.scale.set(1.31,1,.95)
    b.box(0,y,0,w*2.56,.28,w*1.91,0x712619,.4)
  }
  b.box(0,12.79,0,3.18,.42,1.95,0x243937,.15)
  plaque(b.group,'晴川阁',8.07,4.77)
  const g=b.finish(mat)
  g.position.set(-69,0,-23);g.rotation.y=1.32
}

function theatre(scene,mat,metal){
  const b=new Batch(scene,'琴台大剧院 · 城市舞台')
  const roofline=new Batch(b.group,'琴键屋顶与玻璃前厅')
  for(let k=0;k<10;k++)b.box(0,1.29+.105*k,0,52-k,.15,45-k,stone,.13)
  b.box(0,7.22,0,34,10,20,glass,.23)
  b.box(0,12.55,-5,23,9,12,0x887d76,.15)
  for(let i=-22;i<=22;i++){
    const x=i*.805
    const h=9.32+Math.abs(i/22)**2*3.5
    b.box(x,h*.5+2.31,11,.068,h,.076,0x99c4ca,.67)
    b.box(x+.4,h*.5+2.31,10.94,.721,h,.08,0x315873,.35)
    if(i%3===0)b.box(x,h*.5+2.33,11.12,.135,h,.18,light,2.13)
  }
  for(let i=0;i<11;i++)b.box(0,2.48+i*.81,11.05,36,.065,.13,0xcad8df,.31)
  const edge=(x,t)=>{
    const wing=(Math.abs(x)/22)**2
    return V(x,11.89+wing*(1.82+t*3.65)+2*Math.sin(t*3.42)+1.75*t, t*31-15+wing*(5*t-2))
  }
  for(let i=-22;i<22;i++){
    for(let j=0;j<16;j++){
      const t=j/16,q=(j+1)/16
      roofline.face(edge(i,t),edge(i,q),edge(i+.95,q),edge(i+.95,t),i%2?0xcddad9:0x9eadae,.18)
      roofline.beam(edge(i,t),edge(i,q),.127,0xdce4ed,.54,.46)
    }
    roofline.beam(edge(i,1),edge(i+1,1),.26,0xffe4a6,2.68,.55)
    if(i%4===0)roofline.beam(edge(i,1),V(i*.71,2.28,11.65),.32,0xd3cdbc,.41)
  }
  roofline.finish(metal)
  const group=b.finish(mat)
  group.position.set(-161,0,-39);group.rotation.y=.43
}

// Riverside terraces define the landward tip of the confluence.
function riverfront(scene,mat){
  const b=new Batch(scene,'南岸嘴 · 两江观景台')
  for(let i=0;i<5;i++)b.cyl(-60,1.28+i*.27,-39,8.6-i*.74,8.7-i*.74,.33,32,stone,.28)
  for(let i=0;i<54;i++){
    const a=i*tau/54
    const at=t=>V(-60+Math.cos(t)*7.78,1.86,-39+Math.sin(t)*7.78)
    b.beam(at(a),at(a+tau/54),.083,light,2.67)
  }
  for(let i=0;i<3;i++){
    const x=-61.5+i*1.41
    b.beam(V(x,2.5,-39),V(x+.9,7.4-i*.85,-39.3),.23,light,1.86,.42)
  }
  b.finish(mat)
  const walk=new Batch(scene,'磨山 · 樱园步道')
  // Winding footpath on the eastern shore of Moshan.
  const at=x=>V(x,1.31,-171+Math.sin((x-300)*.14)*5)
  for(let i=299;i<350;i++){
    walk.beam(at(i),at(i+1),2.56,0xc5ae94,.25,.15)
    if(i%4===0){
      const p=at(i)
      walk.box(i,1.79,p.z+1.28,.13,.91,.13,0x542921)
      walk.box(i,2.24,p.z+1.28,.3,.43,.3,0xffb56c,2.67)
    }
  }
  const pavilion=new Batch(walk.group,'樱园 · 临水亭')
  for(const s of [-1,1])for(const t of [-1,1])pavilion.cyl(s*2,3.2,t*2,.12,.16,3.6,10,0x9e2815,.38)
  pavilion.box(0,1.38,0,5.87,.35,5.87,stone,.14)
  roof(pavilion,5,3.43,.23,2.09,true,false)
  pavilion.finish(mat).position.set(300,0,-176)
  walk.finish(mat)
}
export function landmarks(scene,mat,metal,uniforms){
  customs(scene,mat,uniforms)
  pavilion(scene,mat)
  theatre(scene,mat,metal)
  riverfront(scene,mat)
}

