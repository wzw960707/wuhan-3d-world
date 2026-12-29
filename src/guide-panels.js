import * as T from 'three'
import {Batch,movingGroup} from './build.js'

// Titles and costs always come from the actual stop or counter. A street
// sign quotes the price until the viewer supplies a walking origin.
export function panelText(item,walk,bike,chosen){
  const title=item.line ? item.name+' · '+item.line : item.kind==='bike'?'单车点':item.name
  const cost=item.kind==='craft'?item.job:item.kind==='bike'?'免费借还':'¥'+(item.price??item.fare)
  const distance=walk?.metres===0?'就在这里':(bike?'骑行 ':'步行 ')+walk?.metres+' m'
  const detail=walk?distance+'   '+cost:cost
  return [(walk?.bearing?walk.bearing+'  ':'')+title,(chosen?'已选  ':'')+detail]
}

// Pixel pictograms on the enamel inset, sized for the narrower mobile view.
function symbol(ctx,kind){
  const dot=(x,y,w,h)=>ctx.fillRect(19+x*6,35+y*6,6*w,6*h)
  if(kind==='craft'){
    // The shop's striped awning, open doorway and display window.
    dot(1,0,9,1)
    for(let i=0;i<4;i++)dot(3*i,1,2,3)
    dot(1,4,1,6);dot(9,4,1,6);dot(5,5,1,5);dot(2,7,3,1)
    dot(0,10,11,1)
  }else if(kind==='food'){
    for(let i=0;i<3;i++)dot(2+i*3,0,1,3)
    for(let i=0;i<5;i++)dot(i,4+i,11-2*i,1)
    dot(3,9,5,1)
  }else if(kind==='bike'){
    for(const u of [0,7]){
      for(const x of [0,3])dot(u+x,6,1,3)
      for(const y of [5,9])dot(u+1,y,2,1)
    }
    dot(3,4,5,1);dot(5,4,1,4);dot(2,2,2,2);dot(7,1,2,3)
  }else if(kind==='ferry'){
    dot(5,0,1,2);dot(2,2,7,1)
    for(const x of [2,5,8])dot(x,3,1,2)
    for(let j=0;j<3;j++)dot(j,5+j,11-2*j,1)
    for(let j=0;j<3;j++)dot(j*4,9,3,1)
  }else{
    for(const x of [1,5,9])dot(x,2,1,4)
    dot(1,1,9,1);dot(1,6,9,2)
    for(const x of [2,7])dot(x,8,2,2)
    if(kind==='metro'){dot(4,0,3,1);dot(0,10,11,1)}
  }
}

function paint(mesh,item,walk,bike,chosen){
  const [title,caption]=panelText(item,walk,bike,chosen)
  const key=[item.id,title,caption].join('/')
  if(mesh.userData.key===key)return
  const map=mesh.material.map,ctx=map.image.getContext('2d')
  const warm=item.kind==='food'||item.kind==='craft'&&mesh.position.x>0
  const ink=chosen?'#b7ffdb':warm?'#ffe1ad':'#aff5ff'
  ctx.fillStyle=chosen?'#0f5147':warm?'#4d291b':'#102f42'
  ctx.fillRect(0,0,480,136)
  ctx.fillStyle=ink
  ctx.fillRect(0,0,7,136)
  ctx.fillRect(101,20,2,96)
  symbol(ctx,item.kind)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='bold 40px "Noto Sans CJK SC",sans-serif'
  ctx.fillText(title,288,42,350)
  ctx.font='bold 30px "Noto Sans CJK SC",sans-serif'
  ctx.fillText(caption,288,96,350)
  mesh.userData={key,exit:item.id,chosen,title,caption}
  map.needsUpdate=true
}

// A pair of recessed enamel panels. Repaint the same textures only when
// the route or selection changes, including after a direction reversal.
export function guidePanels(parent,width,y,z,street=false){
  const b=new Batch(parent,'指路牌 · '+(street?'巷口':'到站'))
  const root=movingGroup(b.group)
  root.position.set(0,y,z)
  const panels=[]
  for(const side of [-1,1]){
    const x=side*width*.25
    b.box(x,0,-.011*width,width*.495,width*.15,width*.02,street?0xc69450:0x42586b)
    const canvas=document.createElement('canvas')
    canvas.width=480;canvas.height=136
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    const mesh=new T.Mesh(new T.PlaneGeometry(width*.48,width*.136),new T.MeshBasicMaterial({map}))
    mesh.position.x=x
    mesh.name='指路牌 · '+(side<0?'左':'右')
    root.add(mesh)
    panels.push(mesh)
  }
  b.finish(new T.MeshBasicMaterial({vertexColors:true})).children.at(-1).castShadow=false
  root.visible=false
  function update(walks,fallback,selected,bike=false){
    root.visible=!!(walks?.length||fallback)
    if(!root.visible)return
    panels.forEach((panel,i)=>{
      const walk=walks?.[i],item=walks?walk?.item:fallback[i]
      panel.visible=!!item
      if(item)paint(panel,item,walk,bike,item===selected)
    })
  }
  return {root,update}
}

// Limit input to the two actual faces in the current close-up. World-space
// transforms include vehicle steering, pitch, tide and portrait framing.
export function pickPanel(group,camera,x,y){
  if(!group?.visible)return
  const ray=new T.Raycaster()
  ray.layers.enable(1)
  ray.setFromCamera({x,y},camera)
  const faces=group.children.filter(m=>m.visible&&m.userData.exit)
  return ray.intersectObjects(faces,false)[0]?.object.userData.exit
}
