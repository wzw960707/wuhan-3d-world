import * as T from 'three'
import {Batch,V,movingGroup} from './build.js'

// One folded strip per character. A shared canvas keeps the embroidery
// continuous and leaves physical gaps between the swinging cloth panels.
export function curtain(parent,district,name,clock,phase){
  const canvas=document.createElement('canvas')
  const count=name.length
  canvas.width=128*count;canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#'+district.ink.toString(16).padStart(6,'0')
  ctx.fillRect(0,0,canvas.width,256)
  ctx.fillStyle=district.id==='optics'?'#bdeefe':'#fff0bb'
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 87px "Noto Serif CJK SC",serif'
  for(let i=0;i<count;i++){
    ctx.fillText(name[i],128*i+64,126,108)
    for(const y of [12,21,218,230])ctx.fillRect(i*128+3,y,122,y===218?7:3)
    for(let x=4;x<128;x+=12)ctx.fillRect(i*128+x,246,5,2)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,map,emissive:0x321e14})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clothTime=clock
    shader.uniforms.clothPhase={value:phase}
    shader.vertexShader='uniform float clothTime,clothPhase;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float hanging=1.-uv.y;
      float gust=sin(clothTime*1.67+clothPhase+position.x*2.9)
        +.34*sin(4.65*clothTime+position.x*8.+hanging*3.);
      transformed.z+=hanging*hanging*.054*gust;
      transformed.y+=hanging*.006*gust*gust;
    `)
  }
  const pos=[],uv=[],indices=[]
  for(let col=0;col<count;col++){
    const start=pos.length/3
    for(let row=0;row<=4;row++)for(let j=0;j<=8;j++){
      const u=(col+j/8)/count,v=row/4
      const x=1.416*(u-.5)+.007*(1-j/4)
      const fold=Math.cos(j*Math.PI/2+col*.71+v*.37)
      pos.push(x,2.048+v*.528-.018*(1-v)*Math.sin(Math.PI*j/8),.207+fold*.026)
      uv.push(u,v)
      if(row&&j){
        const i=start+row*9+j
        indices.push(i-10,i-9,i,i-10,i,i-1)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh=movingGroup(new T.Mesh(geometry,mat))
  mesh.name='门帘 · '+name
  mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

// Orient both hands about the centre of the enamel dial on Jianghan Road.
export function shopClock(parent,lit){
  const hands=[.222,.316].map((r,i)=>{
    const b=new Batch(parent,i?'分针':'时针')
    b.beam(V(0,-.064,0),V(0,r,0),i?.026:.041,0xffedb0,1.32)
    b.box(0,0,.008,.062,.062,.027,0xad522c,.68)
    const hand=movingGroup(b.finish(lit))
    hand.position.set(0,6.52,.32+i*.04)
    return hand
  })
  return hour=>{
    hands[0].rotation.z=-Math.PI*hour/6
    hands[1].rotation.z=-Math.PI*2*hour
  }
}

// Each plot gets the same cloth, metal or bamboo treatment on its front
// and exposed side windows. Work in a small local frame so the two ends
// of a shop can face opposite directions without mirroring a texture.
const canopies={
  hubu:     ['scallop',0xa63d24,0x2e605b,0x86422c],
  liangdao: ['fold',0xbb6c24,0x8a3631,0x99703b],
  jianghan: ['barrel',0x235950,0x76422d,0x38465d],
  jiqing:   ['fringe',0xaf241c,0x963122,0x773342],
  zhong:    ['truss',0x435558,0x7d3929,0x4f615f],
  optics:   ['fin',0x3b93bc,0x2e929c,0x5556a2],
  eastlake: ['reed',0x708046,0x587765,0x8e6d3e]
}
export function canopyStyle({id},side,i){
  const [shape,...colors]=canopies[id]
  const shop=i+1+(side>0?3:0)
  return {shape,color:colors[(shop+(side>0?1:0))%3],count:5+shop%3,
    projection:.59+.052*shop,accent:side>0?0xffdf9e:0xfff0d0}
}

export function canopy(b,style,centre,side=0){
  const {shape,color,count,accent,projection}=style
  const width=side?1.39:1.636
  const reach=side?projection*.62:projection
  const root=side?3.025:.61,h=side?2.634:3.628
  const at=(u,y,d)=>side?V(side*(root+d),h+y,centre+u):V(centre+u,h+y,root+d)
  const edge=i=>width*(i/count-.5)
  const metal=shape==='fin'||shape==='truss',cane=shape==='reed'
  const bow=shape==='barrel'?.096:0
  const front=(u,y=0)=>at(u,y-.102+bow*(1-(2*u/width)**2),
    reach+(shape==='fin'?.085*u:0))
  for(let i=0;i<count;i++){
    const l=edge(i),r=edge(i+1),m=(l+r)/2
    const stripe=metal||shape==='fringe'?color:i%2?accent:color
    const drop=shape==='fold'?.067+.033*(i%2):.081
    b.face(at(l,0,0),at(r,0,0),front(r),front(l),stripe,.14)
    if(metal||cane){
      const light=shape==='fin'?0x78eaff:cane?0xbe9c5d:0x343234
      b.beam(at(l,.019,0),front(l,.017),cane?.036:.029,light,shape==='fin'?1.37:.12)
      if(cane)b.beam(at(m,.019,0),front(m,.017),.028,light,.14)
      b.beam(front(l),front(r),.042,light,shape==='fin'?1.82:.19)
    }else{
      const round=shape==='scallop'||shape==='barrel'
      const low=u=>front(u,-drop+(round?.044:0))
      b.face(front(l),front(r),low(r),low(l),stripe,.23)
      if(round)b.face(low(l),low(r),front(m,-drop-.016),null,stripe,.23)
      if(shape==='fringe'){
        b.beam(front(l,-drop),front(r,-drop),.014,accent,.6)
        b.beam(front(m,-drop),front(m,-drop-.063),.023,0xffb337,.94)
      }
    }
  }
  // Brackets terminate above head height even on the lower return wall.
  for(const sign of [-1,1]){
    const u=sign*width*.485
    b.beam(at(u,-.256,0),front(u),.023,0x393230)
    if(shape==='truss')b.beam(at(u,-.256,0),front(-u),.019,0x915033)
  }
}
