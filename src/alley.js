import {Batch,V,movingGroup,tau} from './build.js'
import {byId} from './streets.js'
import * as T from 'three'

// The reverse entrance to each lane carries the local stop and line.
// Use actual stops so repairs to a service name reach both ends of a walk.
export const laneStops={
  hubu:'ferry-zhonghua',liangdao:'metro-jiyuqiao',jianghan:'metro-jianghan',
  jiqing:'ferry-wuhan',zhong:'bus-zhong',optics:'metro-optics',eastlake:'metro-lake'
}

// A pair of narrow cloth shop banners hung from the ends of the sign.
// Advance each seam by a fixed arc length. A gust lifts the tail without
// stretching the lettering, while the stitched top stays on the crossbar.
const verses={
  hubu:['过早','趁热'],liangdao:['米香','蛋脆'],jianghan:['里分','旧影'],
  jiqing:['夜市','听曲'],zhong:['高山','流水'],optics:['星河','逐光'],eastlake:['荷风','听涛']
}
export function pennants(parent,lit,id,x,z,field,trim){
  const rig=new Batch(parent,'巷口布幌 · '+id)
  rig.group.position.set(x,5.284,z+4.006)
  rig.group.rotation.y=Math.PI
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#'+field.toString(16)
  ctx.fillRect(0,0,256,512)
  ctx.fillStyle=ctx.strokeStyle='#ffe6ae'
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 85px "Noto Serif CJK SC",serif'
  ctx.lineWidth=4
  const strips=14,columns=4,coords=[],uv=[],indices=[]
  for(const [i,words] of verses[id].entries()){
    const side=2*i-1,u=128*i
    rig.box(side*2.11,0,0,.552,.048,.061,trim,.45)
    for(const sign of [-1,1])rig.box(side*2.169+sign*.104,-.025,0,.029,.089,.077,trim,.44)
    ctx.strokeRect(u+7,22,114,458)
    ctx.fillText(words[0],u+64,158)
    ctx.fillText(words[1],u+64,288)
    ctx.strokeRect(u+43,384,42,42)
    ctx.fillRect(u+57,398,14,14)
    for(let j=0;j<=strips;j++)for(let k=0;k<=columns;k++){
      const n=coords.length/3
      coords.push(side*2.169+.318*(k/columns-.5),-j*.09,0)
      uv.push((i+k/columns)*.5,1-j/strips)
      if(j&&k)indices.push(n-columns-2,n-1,n,n,n-columns-1,n-columns-2)
    }
  }
  rig.finish(lit)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const geometry=new T.BufferGeometry()
  const pos=new T.Float32BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  // A second print on the same fabric. Reverse the entire pair on the
  // back so the two halves of a verse still read in the same order.
  const fabric=new T.MeshStandardMaterial({
    map,emissive:0xffffff,emissiveIntensity:.38,side:T.DoubleSide,roughness:.94
  })
  fabric.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 printUV=vec2(gl_FrontFacing?vMapUv.x:1.-vMapUv.x,vMapUv.y);
        vec4 printColor=texture2D(map,printUV);
        diffuseColor*=printColor;
      `)
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=printColor.rgb;')
  }
  const cloth=movingGroup(new T.Mesh(geometry,fabric))
  cloth.name='巷口布幌 · 风动'
  rig.group.add(cloth)
  function wave(t){
    for(let i=0;i<2;i++)for(let k=0;k<=columns;k++){
      const phase=t*2.36+x*.13+i*.92+k*.32
      let y=0,d=0
      for(let j=1;j<=strips;j++){
        const n=(i*(strips+1)+j)*(columns+1)+k
        const a=.053+(.173+.18*j/strips)*Math.sin(phase-j*.453)+.084*Math.sin(phase*.63)
        y-=.09*Math.cos(a)
        d+=.09*Math.sin(a)
        pos.setY(n,y)
        pos.setZ(n,d)
      }
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
  }
  wave(0)
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.38
  return wave
}

// Small corner details make each district read as a lived-in street instead
// of a repeated block. They stay flush with the existing pavement and do not
// add collision volumes, so walking routes keep their original clearances.
export function cornerVignette(batch,{id,point:[x,z]},index=0){
  const tile=[0xc7834d,0x4b7f78,0x5b6d8d,0x9a4a3d,0xb58b55,0x347fa1,0x6f8c63][index%7]
  const metal=id==='optics'?0x75d9ed:id==='eastlake'?0x8cae8b:0xb58b5a
  const side=index%2?1:-1
  const laneX=x+side*4.28,laneZ=z-5.42
  // Alternating tactile pavers catch the low evening light at the corner.
  for(let j=-3;j<=3;j++){
    batch.box(laneX+j*.27,1.872,laneZ,.218,.014,.73,j%2?tile:0xd0ad72,.11)
    batch.box(laneX+j*.27,1.883,laneZ-.39,.026,.011,.09,metal,.32)
  }
  // A capped drain and a folded umbrella give the crossing a human scale.
  batch.box(laneX,1.878,laneZ+.57,1.62,.018,.08,0x343d41,.08)
  for(let j=-4;j<=4;j++)batch.box(laneX+j*.18,1.891,laneZ+.57,.024,.008,.06,metal,.18)
  batch.cyl(laneX+side*.96,2.01,laneZ+.57,.18,.16,.22,12,0x3e4a4f,.12)
  batch.cyl(laneX+side*.96,2.2,laneZ+.57,.034,.043,.38,10,metal,.4)
  batch.beam(V(laneX+side*.96,2.38,laneZ+.57),V(laneX+side*1.18,2.61,laneZ+.57),.023,metal,.42)
  batch.box(laneX+side*1.28,2.59,laneZ+.57,.48,.026,.07,tile,.24)
  return {x:laneX,z:laneZ,material:tile,side}
}

export function laneSign(batch,district,board){
  const {id,ink,point:[x,z]}=district
  const stop=byId.get(laneStops[id])
  const y=4.945,v=z+4.12
  const enamel=stop.kind==='metro'?'#164858':stop.kind==='bus'?'#254941':'#7d3025'
  const brass=id==='optics'?0xa0edff:0xefbc67
  batch.box(x,y,v,3.96,.754,.134,ink,.13)
  for(const side of [-1,1]){
    const u=side*1.42
    batch.beam(V(x+u,y+.35,v),V(x+u,6.34+.032*u*u,v),.029,0x443835)
    batch.box(x+u,y+.38,v,.146,.106,.19,brass,.3)
    batch.box(x,y+side*.368,v,3.99,.034,.173,brass,1.19)
    batch.box(x+side*1.959,y,v,.04,.72,.16,brass,.68)
    const label=stop.name+' · '+stop.line
    const sign=board(batch.group,label,x,y,v+side*.071,3.806,.669,enamel,side>0?0:Math.PI,'#fff0c5')
    sign.name='街口 · '+label
  }
}

// Two nested pivots. The metal cup hangs from the lintel, the striker
// and folded paper tail move independently inside it.
export function eaveBell(parent,lit,{id,ink},side,phase){
  const brass=id==='optics'?0x62caed:id==='eastlake'?0x9cbd8a:0xf2bb64
  const cup=new Batch(parent,'檐铃 · '+id)
  cup.cyl(0,-.064,0,.008,.008,.128,6,0x4b342c)
  cup.cyl(0,-.148,0,.037,.084,.052,10,brass,.34)
  const ring=(i,y,r)=>V(Math.sin(i*tau/12)*r,y,Math.cos(i*tau/12)*r)
  for(let i=0;i<12;i++){
    cup.face(ring(i,-.289,.112),ring(i+1,-.289,.112),ring(i+1,-.174,.084),ring(i,-.174,.084),i%3?ink:brass,.53)
    cup.beam(ring(i,-.289,.112),ring(i+1,-.289,.112),.015,brass,.91)
  }
  const bell=movingGroup(cup.finish(lit))
  bell.position.set(side*1.035,2.547,.345)
  const paper=new Batch(bell,'铃舌与纸笺')
  paper.cyl(0,-.127,0,.006,.006,.254,5,0x5b2925)
  paper.cyl(0,-.122,0,.026,.031,.052,8,brass,.43)
  for(const s of [-1,1]){
    const p=(u,y)=>V(u*s,y,-Math.abs(u)*.29)
    paper.face(p(0,-.514),p(.052,-.533),p(.052,-.233),p(0,-.222),s>0?0xffe5aa:0xffcf89,.24)
    for(let j=0;j<4;j++)paper.beam(p(.016,-.265-j*.052),p(.016,-.289-j*.052),.022,ink,.13)
  }
  const tail=paper.finish(lit)
  tail.position.y=-.165
  return t=>{
    const wind=t*1.35+phase
    const gust=.74*Math.sin(wind)+.26*Math.sin(wind*2.17)
    bell.rotation.z=.078*gust
    bell.rotation.x=.032*Math.cos(wind*.83)
    tail.rotation.z=.32*Math.sin(wind-.69)+.085*Math.sin(4*wind)
    tail.rotation.x=.109*Math.cos(wind*1.34)
    tail.rotation.y=.44*gust
  }
}
