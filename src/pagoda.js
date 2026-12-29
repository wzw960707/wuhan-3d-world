import * as T from 'three'
import {CameraLOD} from './visibility.js'
import { Batch, V, mix, tau } from './build.js'

const red=0xb3361c, umber=0x5b211c, gold=0xffbb39, trim=0xffdc83, teal=0x165555
const square=(r,y)=>[V(-r,y,r),V(r,y,r),V(r,y,-r),V(-r,y,-r)]
// One swept roof surface per side. The two independent curves give the upswept
// corner tiles and the steeper concave profile from the gutter to the ridge.
export function roof(b,y,r,neck,rise,chu=false,detail=true) {
  const gallery=detail==='gallery'
  const n=detail?32:10, m=detail===true?7:gallery?6:4
  for(let f=0;f<4;f++) {
    const c=Math.cos(f*tau/4),s=Math.sin(f*tau/4)
    const point=(i,j,dy=0)=>{
      const u=i/n*2-1,t=j/m
      const w=mix(r,neck,t), tip=Math.pow(Math.abs(u),4.5)*r*.241*(1-t)**2
      const v=w+tip*.55
      return V((u*v)*c+v*s,y+dy+tip+rise*(.18*t+.82*t*t),v*c-u*v*s)
    }
    for(let i=0;i<n;i++) {
      const a=point(i,0),d=point(i+1,0)
      b.face(point(i,0,-.27),point(i+1,0,-.27),d,a,umber,.24)
      if(gallery){
        // Seen from the river the two cornices are thin continuous
        // ribbons. Keep the same curved outline and catch the skylight.
        for(const [h,w,col] of [[0,.108,chu?0xb4d0c0:trim],[-.207,.058,gold]]){
          const at=(col,dy)=>point(col,0,dy).add(V(.024*s,0,.024*c))
          b.face(at(i,h-w/2),at(i+1,h-w/2),at(i+1,h+w/2),at(i,h+w/2),col,1.42)
        }
      }else{
        b.beam(a,d,detail?.12:.08,chu?0xb4d0c0:trim,1.3)
        b.beam(point(i,0,-.23),point(i+1,0,-.23),.065,gold,1.8)
      }
      if(detail===true){
        // End tiles with a round ochre boss just below each raised rib.
        const center=point(i+.18,0,-.065).add(V(.069*s,0,.069*c))
        const rim=t=>center.clone().add(V(.087*c*Math.cos(t),.087*Math.sin(t),-.087*s*Math.cos(t)))
        center.y-=.014
        const boss=center.clone().add(V(.047*s,0,.047*c))
        for(let k=0;k<8;k++)b.face(rim(k*tau/8),rim((k+1)*tau/8),boss,null,
          k<4?trim:chu?0x498175:0xb86211,.72)
      }
      // Carry each fired tile's pigment across the near / gallery change.
      // The inner rows receive less sky under the projecting floor above.
      const pigment=.975+.065*Math.sin(i*8.31+f*5.1+y*2.35)
      const tile=new T.Color(chu?0x34565c:0xe38014).multiplyScalar(pigment)
      const glaze=new T.Color(chu?0x589191:0xffc352).multiplyScalar(pigment)
      const color=new T.Color()
      for(let j=0;j<m;j++) {
        const shade=1-.18*(j/m)**2
        const p=point(i,j),q=point(i,j+1)
        b.face(p,point(i+1,j),point(i+1,j+1),q,color.copy(tile).multiplyScalar(shade),chu?.08:.81)
        if(detail){
          // Raised ribs along individual rows of glazed roof tiles.
          const l=point(i+.18,j,.038),h=point(i+.18,j+1,.038)
          b.face(p,l,h,q,color.copy(glaze).multiplyScalar(shade),1.17)
          b.face(l,point(i+.33,j),point(i+.33,j+1),h,chu?0x273b4d:0x8b4110,.24)
        }
      }
    }
    for(let j=0;j<m;j++) b.beam(point(0,j,.09),point(0,j+1,.09),.18,chu?0x94afa6:gold,.85)
    if(detail===true){
      // Curved hip ridge, finial and climbing tile figures.
      for(let i=0;i<5;i++){
        const p=point(0,.42+i*.58,.21)
        const h=.31-i*.03
        b.cyl(p.x,p.y,p.z,.045,.14,h,6,gold,1.2)
        b.box(p.x,p.y+h*.45,p.z,.16,.11,.19,trim,1.6)
      }
    }
    const corner=point(0,0)
    const end=corner.clone().multiply(V(1.055,1,1.055));end.y+=.62
    b.beam(corner,end,.15,trim,1.4)
    if(detail){
      b.beam(corner,corner.clone().add(V(0,-.75,0)),.037,umber)
      b.cyl(corner.x,corner.y-.81,corner.z,.09,.19,.28,6,gold,.75)
    }
  }
}
// Retain the recesses, crossbars, red columns and silhouette of each bay
// at medium distance. The grille sits just clear of the amber window.
function galleryFloor(b,sheets,y,r,edge,top,chu){
  b.box(0,y+1.85,0,2*r,3.8,2*r,0x762422,.25)
  b.box(0,y-.23,0,2*edge-.94,.43,2*edge-.94,umber,.15)
  b.box(0,y,0,2*edge-.64,.17,2*edge-.64,0xe2be7e,.57)
  for(const [h,w,depth,color,lit] of [[3.17,.74,.42,teal,.22],[3.52,1.05,.21,red,.4],[3.74,1.42,.19,umber,0]])
    b.box(0,y+h,0,2*(r+w),depth,2*(r+w),color,lit)
  for(let f=0;f<4;f++){
    const a=f*tau/4,c=Math.cos(a),s=Math.sin(a)
    const at=(u,h,d)=>V(u*c+d*s,y+h,d*c-u*s)
    const timber=(x,h,z,w,height,d,color,lit)=>b.box(x*c+z*s,y+h,z*c-x*s,w,height,d,color,lit,a)
    function panel(x,h,z,w,height,color,lit){
      sheets.face(at(x-w/2,h-height/2,z),at(x+w/2,h-height/2,z),
        at(x+w/2,h+height/2,z),at(x-w/2,h+height/2,z),color,lit)
    }
    for(let j=0;j<6;j++){
      const w=r/3,x=(j-2.5)*w
      panel(x,1.7,r+.115,w-.12,2.38,0xffb336,2.4)
      // Side returns occlude the amber panes on an oblique view.
      for(let k=-2;k<=2;k++){
        const u=x+k*w/5
        panel(u,1.67,r+.175,.067,2.39,umber,0)
        for(const s of [-1,1]){
          const v=u+s*.0335
          sheets.face(at(v,.475,r+.11),at(v,.475,r+.175),at(v,2.865,r+.175),at(v,2.865,r+.11),umber)
        }
      }
      panel(x,3.25,r+1.28,.94,.14,teal,.52)
      panel(x,3.58,r+1.625,1.42,.095,gold,.75)
      for(const side of [-1,1]){
        b.beam(at(x,3.02,r+.72),at(x+.49*side,3.61,r+1.66),.125,red,.54,.19)
        panel(x+.47*side,3.61,r+1.855,.26,.19,teal,.52)
        panel(x+.47*side,3.73,r+2.065,.23,.115,trim,1.18)
      }
    }
    for(const h of [.73,1.99,2.49])panel(0,h,r+.185,r*2,.072,red,0)
    for(let j=0;j<=6;j++){
      const x=(j/3-1)*(r+.58)
      timber(x,1.6,r+.58,.32,3.18,.32,red,.32)
      timber(x,.27,r+.58,.42,.49,.42,0xd2a177,0)
      timber(x,3.13,r+.78,.73,.32,.82,red,.3)
      timber(x,3.38,r+.87,1.06,.16,1.06,teal,.15)
      timber(x,3.54,r+1.14,1.25,.13,.98,gold,.75)
      panel(x,2.82,r+.802,.42,.15,gold,1.4)
    }
    for(const side of [-1,1]){
      const p=at(side*(r+.43),2.39,r+1.27)
      b.cyl(p.x,p.y,p.z,.21,.21,.38,8,0xff4511,2.85)
      timber(side*(r+.43),2.53,r+1.27,.077,.95,.077,umber,0)
      for(const h of [2.15,2.63])panel(side*(r+.43),h,r+1.415,.26,.12,gold,1.9)
      panel(side*(r+.43),1.97,r+1.27,.077,.3,0xe4421b,1.4)
    }
    for(const h of [.24,.75,.98])timber(0,h,edge-.52,2*(edge-.48),.1,.11,h===.98?trim:red,h===.98?1:.4)
    for(let j=0;j<20;j++)panel((j/10-1)*(edge-.52),.52,edge-.46,j%4?.078:.18,1.03,red,.5)
    for(let j=0;j<24;j++)panel((j/12-1)*(r+1.25),3.83,r+1.855,.12,.17,0xffc362,.83)
    if(!chu)timber(0,.04,edge-.51,edge*2-.95,.095,.095,0xffb930,2.56)
  }
  roof(sheets,y+3.99,edge+.84,top?.15:r-.75,top?4.7:1.55,chu,'gallery')
  if(top&&!chu)roof(sheets,y+4.8,edge+.22,.34,3.99,false,false)
}
export function plaque(group, label, y, r) {
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=256
  const ctx=canvas.getContext('2d')
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const draw=()=>{
    ctx.fillStyle='#26160f';ctx.fillRect(0,0,768,256)
    ctx.strokeStyle='#ffcb5b';ctx.lineWidth=7;ctx.strokeRect(8,8,752,240)
    ctx.lineWidth=2;ctx.strokeRect(20,20,728,216)
    ctx.font='194px "Ma Shan Zheng",serif';ctx.fillStyle='#ffdb76';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(label,384,130);texture.needsUpdate=true
  }
  draw();document.fonts.load('194px "Ma Shan Zheng"',label).then(draw)
  const mat=new T.MeshBasicMaterial({map:texture})
  for(let f=0;f<4;f++) {
    const panel=new T.Mesh(new T.PlaneGeometry(4.35,1.45),mat)
    panel.rotation.y=f*tau/4
    panel.position.set(Math.sin(panel.rotation.y)*r,y,Math.cos(panel.rotation.y)*r)
    group.add(panel)
  }
}
export function tower(parent,mat,chu=false) {
  const lod=new CameraLOD()
  lod.name=chu?'磨山楚天台':'黄鹤楼'
  parent.add(lod)
  const b=new Batch(lod,'近景 · 檐廊与斗拱')
  // Timber is closed. Keep the open grilles, cornices and roof sheets
  // separate so internal timber faces can be rejected by the rasterizer.
  const gallery=new Batch(lod,'中景 · 朱柱与花窗')
  const sheets=new Batch(lod,'中景 · 檐口与瓦垄')
  const distant=new Batch(lod,'远景 · 楼阁轮廓')
  const count=chu?3:5
  for(let i=0;i<5;i++) b.box(0,-.35+i*.22,0,24-i*.9,.38,24-i*.9,0xc3b2a1)
  b.prism(square(12,-5),square(11,-.5),0x897d6d)
  gallery.prism(square(12,-5),square(11,.46),0x998471)
  gallery.box(0,.51,0,20.4,.38,20.4,0xc3b2a1)
  distant.prism(square(12,-5),square(11,.46),0x998471)
  for(let f=0;f<4;f++) {
    const a=f*tau/4,c=Math.cos(a),s=Math.sin(a)
    for(let j=0;j<12;j++)for(const batch of [b,gallery])
      batch.box(s*(10+j*.45),.51-j*.18,c*(10+j*.45),4.4,.25,.55,0xdac6a7,0,a)
  }
  for(let floor=0;floor<count;floor++) {
    const y=.8+floor*5.45, r=6.7-floor*.60, edge=r+2.35
    const isTop=floor===count-1
    galleryFloor(gallery,sheets,y,r,edge,isTop,chu)
    distant.box(0,y+1.8,0,2*r,3.95,2*r,red,.44)
    distant.box(0,y,0,edge*2,.36,edge*2,trim,1.2)
    distant.box(0,y+1.7,0,2*r+.04,1.68,2*r+.04,0xfa953a,1.14)
    roof(distant,y+3.99,edge+.84,isTop?.15:r-.75,isTop?4.7:1.55,chu,false)
    b.box(0,y+1.85,0,2*r,3.8,2*r,0x762422,.25)
    for(const [dy,width,h,col,lit] of [[-.23,edge-.47,.43,umber,.15],[0,edge-.32,.17,0xe2be7e,.57],[3.17,r+.74,.42,teal,.22],[3.52,r+1.05,.21,red,.4],[3.74,r+1.42,.19,umber,0]])
      b.box(0,y+dy,0,2*width,h,2*width,col,lit)
    for(let f=0;f<4;f++) {
      const a=f*tau/4,c=Math.cos(a),s=Math.sin(a)
      const part=(x,h,z,w,height,d,col,lit=0)=>b.box(x*c+z*s,y+h,z*c-x*s,w,height,d,col,lit,a)
      const bays=6, width=2*r/bays
      for(let j=0;j<bays;j++) {
        const x=(j+.5)*width-r
        part(x,1.7,r+.05,width-.12,2.38,.13,0xffb336,2.4)
        for(let l=-2;l<=2;l++) part(x+l*width/5,1.67,r+.14,.067,2.39,.07,umber)
        for(const h of [.73,1.99,2.49]) part(x,h,r+.15,width,.072,.07,red)
      }
      for(let j=0;j<=bays;j++) {
        const x=(j/bays*2-1)*(r+.58)
        part(x,1.6,r+.58,.32,3.18,.32,red,.32)
        part(x,.27,r+.58,.42,.49,.42,0xd2a177)
        part(x,2.82,r+.58,.42,.15,.42,gold,1.4)
        part(x,3.13,r+.78,.73,.32,.82,red,.3)
        part(x,3.38,r+.87,1.06,.16,1.06,teal,.15)
        part(x,3.54,r+1.14,1.25,.13,.98,gold,.75)
      }
        // Two interlocking cantilevers under each projecting purlin.
      for(let k=0;k<bays;k++) {
        const x=(k+.5)*width-r
        for(const sign of [-1,1]){
          const v=(u,h,d)=>V(u*c+d*s,y+h,d*c-u*s)
          b.beam(v(x,3.02,r+.72),v(x+.49*sign,3.61,r+1.66),.125,red,.54,.19)
          part(x+.47*sign,3.61,r+1.65,.26,.19,.41,teal,.52)
          part(x+.47*sign,3.73,r+1.79,.23,.115,.55,trim,1.18)
        }
        part(x,3.25,r+1.19,.94,.14,.18,teal,.52)
        part(x,3.58,r+1.54,1.42,.095,.17,gold,.75)
      }
      for(const s of [-1,1]){
        const u=s*(r+.43),d=r+1.27
        const x=u*c+d*Math.sin(a),z=d*c-u*Math.sin(a)
        b.cyl(x,y+2.67,z,.065,.065,.74,7,umber)
        b.cyl(x,y+2.39,z,.21,.21,.38,10,0xff4511,2.85)
        for(const h of [2.15,2.63]) b.cyl(x,y+h,z,.11,.17,.12,8,gold,1.9)
        b.cyl(x,y+1.97,z,.032,.055,.3,6,0xe4421b,1.4)
      }
      for(const dy of [.24,.75,.98]) part(0,dy,edge-.52,(edge-.48)*2,.1,.11,dy===.98?trim:red,dy===.98?1:.4)
      for(let j=0;j<20;j++) part((j/10-1)*(edge-.52),.52,edge-.52,j%4===0?.18:.078,1.03,.12,red,.5)
      for(let j=0;j<24;j++) part((j/12-1)*(r+1.25),3.83,r+1.34,.12,.17,1.03,0xffc362,.83)
    }
    roof(b,y+3.99,edge+.84,isTop?.15:r-.75,isTop?4.7:1.55,chu)
    if(!chu){
      // Dark soffit and a second, smaller tier underneath the upper pavilion.
      if(isTop)roof(b,y+4.8,edge+.22,.34,3.99,false,false)
      for(let k=0;k<4;k++){
        const a=k*tau/4
        b.box(Math.sin(a)*(edge-.51),y+.04,Math.cos(a)*(edge-.51),edge*2-.95,.095,.095,0xffb930,2.56,a)
      }
    }
    if(isTop) plaque(lod,chu?'楚天台':'黄鹤楼',y+2.06,r+.87)
  }
  const tip=(count-1)*5.45+9.5
  b.cyl(0,tip+1.3,0,.048,.29,3.2,12,gold,1.7)
  for(let i=0;i<5;i++) b.cyl(0,tip+.24+i*.38,0,.31-i*.045,.54-i*.067,.3,12,trim,1.25)
  distant.cyl(0,tip+1.3,0,.06,.28,3.2,6,gold,1.7)
  gallery.cyl(0,tip+1.3,0,.048,.29,3.2,10,gold,1.7)
  for(let i=0;i<5;i++)gallery.cyl(0,tip+.24+i*.38,0,.31-i*.045,.54-i*.067,.3,8,trim,1.25)
  lod.addLevel(b.finish(mat),0)
  const frame=gallery.finish(mat),panels=sheets.finish(mat)
  frame.add(...panels.children)
  panels.removeFromParent()
  lod.addLevel(frame,chu?39:46,.07)
  // Beyond the gallery level the painted relief is subpixel. Retain
  // the same emission, metalness and direct light without filtered wood.
  const farPaint=mat.clone()
  farPaint.onBeforeCompile=mat.onBeforeCompile
  farPaint.normalMap=farPaint.roughnessMap=null
  delete farPaint.userData.period
  lod.addLevel(distant.finish(farPaint),chu?137:170,.07)
  if(chu){lod.position.set(261,14,-222);lod.scale.setScalar(.85);lod.rotation.y=.46}
  else {lod.position.set(89,14,7);lod.rotation.y=-.08}
  return lod
}
