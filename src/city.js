import * as T from 'three'
import {CameraLOD} from './visibility.js'
import {Batch, V, tau, rand, pick, mix} from './build.js'
import {roughSky} from './materials.js'
import {reserved} from './streets.js'
import {bank, han, land, terrain} from './ground.js'

// Window grids are shaded in world units, so floor heights remain consistent
// on every facade. Derivatives fade the grid before it aliases in the distance.
function windows(uniforms,software) {
  const mat=new T.MeshStandardMaterial({roughness:.39,metalness:.46,vertexColors:true,side:T.FrontSide})
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    if(software)roughSky(shader)
    shader.vertexShader='varying vec3 wPos;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwPos=(modelMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader=`
      varying vec3 wPos;
      uniform float lamps,night,dusk;
      uniform vec3 sunDirection;
      float apartment(vec2 p){
        vec3 x=fract(p.xyx*vec3(.1031,.11369,.13787));
        x+=dot(x,x.yzx+19.19);
        return fract((x.x+x.y)*x.z);
      }
      // Integral of a repeating pane over its projected pixel footprint.
      // A distant row converges to its true glass area, including grazing
      // views where the footprint spans more than one window.
      vec2 glassArea(vec2 p,vec2 width){
        return floor(p)*(2.*width)+clamp(fract(p)-.5+width,vec2(0.),2.*width);
      }
    `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec3 n=normalize(cross(dFdx(wPos),dFdy(wPos)));
      vec2 face=normalize(n.xz+vec2(.000001));
      float office=smoothstep(7.,19.,wPos.y)+.32;
      vec2 st=vec2(dot(wPos.xz,vec2(face.y,-face.x))/.52,wPos.y/.65);
      vec2 pane=fract(st);
      vec2 cell=abs(pane-.5);
      vec2 fw=max(fwidth(st),vec2(.0001))*.53;
      vec2 width=mix(vec2(.305,.32),vec2(.454,.409),min(1.,office));
      vec2 mask=1.-smoothstep(width-fw,width+fw,cell);
      float span=max(fw.x,fw.y);
      if(span>.088){
        vec2 coverage=(glassArea(pane+fw,width)-glassArea(pane-fw,width))/(2.*fw);
        mask=mix(mask,clamp(coverage,0.,1.),smoothstep(.088,.28,span));
      }
      float win=mask.x*mask.y*(1.-abs(n.y));
      vec2 id=floor(st)+floor(dot(wPos.xz,face)*3.);
      float room=apartment(id),floorLight=apartment(vec2(id.y,0.));
      float on=smoothstep(.55,.58,room*.67+floorLight*.33);
      float detail=1.-smoothstep(.38,1.42,span);
      room=mix(.5,room,detail);
      // Recessed blinds: the sill masks more of the room when seen
      // from below. Suppress small divisions below the pixel footprint.
      float closeup=1.-smoothstep(.045,.21,max(fw.x,fw.y));
      float blind=step(.56,apartment(id+7.))*smoothstep(.5,.56,pane.y-room*.32);
      float mullion=1.-smoothstep(.014,.028+fw.x,cell.x);
      // Trace the view through the glass to a recessed back wall. The
      // side reveal changes with parallax, while the frame stays fixed.
      vec3 eye=cameraPosition-wPos;
      vec2 along=vec2(face.y,-face.x);
      float incidence=max(.24,abs(dot(eye,n)));
      vec2 parallax=vec2(dot(eye.xz,along),eye.y)*vec2(.32,.25)/incidence;
      vec2 roomUV=pane-.5-parallax;
      vec2 reveal=smoothstep(width-fw,width+fw,abs(roomUV));
      float jamb=max(reveal.x,reveal.y);
      float sash=1.-smoothstep(.009,.023+fw.y,abs(pane.y-.658));
      float shade=1.-closeup*max(.57*sash,max(.3*blind+.52*mullion,.59*jamb));
      vec3 outside=normalize(reflect(wPos-cameraPosition,n));
      float glint=pow(max(0.,dot(sunDirection,outside)),28.);
      vec3 sky=mix(vec3(.092,.24,.378),vec3(.42,.28,.22),dusk);
      sky=mix(sky,vec3(.008,.046,.113),night);
      roughnessFactor=mix(.62,.16+room*.1,win);
      diffuseColor.rgb*=1.-win*(.72-.13*room);
      diffuseColor.rgb*=.68+.32*smoothstep(.6,7.,wPos.y);
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 reflected=sky*(.19+.52*smoothstep(-.39,.21,outside.y)+room*.08);
      reflected+=vec3(1.,.452,.18)*glint*1.81*dusk;
      vec3 lamp=mix(vec3(.39,.71,1.),vec3(1.,.52,.16),step(.69,room+floorLight*.21));
      float windows=mix(.13,on*(.26+room*.73),detail);
      reflected*=1.+closeup*(.24*(pane.y-.5)-.22*sash);
      lamp*=1.+.22*closeup*(.5-clamp(roomUV.y+.5,0.,1.));
      totalEmissiveRadiance+=win*(lamps*lamp*windows*shade+reflected*(1.-.48*closeup*mullion));
    `)
  }
  return mat
}
export function city(scene,mat,uniforms,metal,obstacles,software=false) {
  const districts=new Map()
  const facadeMaterial=windows(uniforms,software)
  let blocks,decor
  const span=software?72:138
  function tile(x,z){
    const id=Math.floor(x/span)+','+Math.floor(z/span)
    if(!districts.has(id))districts.set(id,[new Batch(scene,'武汉三镇 · 街区 '+id),new Batch(scene,'街道和楼顶')])
    ;[blocks,decor]=districts.get(id)
  }
  const facade=[0x71859a,0x788798,0x6e7c91,0x8e99a7,0xb4a69e,0x98a0a9,0x617988,0x7d8b98,0x928988]
  function building(x,z,w,d,h,hero=false) {
    const factor=hero?.56:.53
    if(reserved(x,z,Math.max(w,d)*factor+.42))return
    obstacles.add(x,z,w*factor*2,d*factor*2,1.2+h)
    tile(x,z)
    const color=pick(facade)
    if(hero&&h>29){
      const angle=rand()*Math.PI
      const ring=(i,t)=>{
        const a=angle+tau*i/12,r=1-.18*t
        const f=u=>Math.sign(u)*Math.pow(Math.abs(u),.68)
        return V(x+w*.55*r*f(Math.cos(a)),1.2+h*t,z+d*.55*r*f(Math.sin(a)))
      }
      for(let i=0;i<12;i++){
        blocks.face(ring(i,0),ring(i,1),ring(i+1,1),ring(i+1,0),color)
        decor.face(ring(i,1),V(x,h+1.2,z),ring(i+1,1),null,0x4c6275)
        decor.beam(ring(i,.97),ring(i+1,.97),.135,0xffce89,2.3)
        if(i%3===0)decor.beam(ring(i,0),ring(i,1),.115,0xa3dcff,1.37)
      }
      decor.cyl(x,h+1.79,z,w*.26,w*.31,1.17,12,0x456077)
      decor.cyl(x,h+2.49,z,w*.25,w*.26,.21,12,0x9edfff,2)
      return
    }
    blocks.box(x,1.2+h/2,z,w,h,d,color)
    if(h>24&&rand()>.38){
      const column=rand()>.5?0x435970:0x897b6c
      blocks.box(x+w*.34,1.4+h*.49,z+d*.3,w*.29,h*1.1,d*.45,column)
      decor.box(x+w*.34,h*1.04+1.42,z+d*.3,w*.31,.185,d*.46,0xffc388,1.67)
    }
    const y=h+1.28
    if(h>12||hero) {
      decor.box(x,y,z,w+.14,.24,d+.14,0x4a5870)
      decor.box(x+.2,y+.46,z,w*.51,.98,d*.44,0x687685)
      if(rand()<.38||hero) {
        const col=pick([0xffc17b,0x68cdff,0xa6c9ff,0xf59a67])
        decor.box(x,y-.51,z,w+.09,.21,d+.1,col,1.32)
        if(h>23)for(const side of [-1,1]) decor.box(x+side*w*.5,y-h*.41,z+d/2,.095,h*.82,.1,col,.88)
      }
    }
    // Keep detail deterministic without consuming the shared random
    // sequence used to place the rest of the city and its traffic.
    if(h<=12&&Math.abs(x)<194&&z>-239&&z<151){
      const type=Math.abs(Math.round(x*13+z*7+h*19))%5
      if(type<2){
        // Hipped tile roofs in the older, low-rise blocks.
        const tile=type?0x495768:0x875040
        const ridge=u=>V(x+u*w*.34,y+.76,z)
        const eave=(u,v)=>V(x+u*(w*.5+.14),y,z+v*(d*.5+.14))
        for(const s of [-1,1]){
          decor.face(eave(-s,s),eave(s,s),ridge(s),ridge(-s),tile)
          decor.face(eave(s,s),eave(s,-s),ridge(s),null,tile)
        }
        decor.beam(ridge(-1),ridge(1),.105,0x344051)
      }else if(type===2){
        decor.box(x,y,z,w+.08,.19,d+.08,0x475b63)
        decor.box(x-w*.22,y+.38,z+d*.2,w*.34,.78,d*.27,0x93867a)
        decor.box(x+w*.17,y+.22,z-d*.16,w*.39,.31,d*.38,0x48706a)
      }
    }
    if(h>19&&rand()>.5) blocks.box(x,y+1.7,z,w*.84,3.5,d*.89,0x78869c)
  }
  for(let i=-21;i<26;i++) for(let j=-27;j<23;j++){
    const x=i*20,z=j*20
    tile(x,z)
    const core=Math.abs(x)<195&&z>-276&&z<136
    const distant=Math.hypot(x-13,z+40)>352
    if(distant&&rand()>.63) continue
    if(!land(x,z)||x>155&&x<369&&z< -105&&z> -349)continue
    if(Math.abs(x-bank(z,Math.sign(x)))<23||x<0&&Math.abs(z-han(x))<27)continue
    if(x>=80&&x<=100&&z>=20&&z<=100)continue
    if(x>0&&x<180&&z>15&&z<95&&rand()<.45) continue
    if(Math.hypot(x-338,z+42)<52)continue
    if(x<0&&Math.abs(z+39)<32&&Math.abs(x+161)<40)continue
    if(Math.abs(z-112)<17&&x>=-100&&x<=132)continue
    if(x<0&&x>-120&&z>-131&&z<0&&x>-99)continue
    if(Math.abs(x+118)<21&&Math.abs(z+181)<36)continue
    if(terrain(x,z)>1.21||Math.abs(x)<81&&Math.abs(z)<13)continue
    if(core && Math.abs(z)>32){
      decor.box(x,1.245,z-9.91,20,.075,2.4,0x444652)
      decor.box(x-9.93,1.246,z,2.4,.072,20,0x414656)
      decor.box(x,1.29,z-9.9,19.93,.035,.065,0xe7b494,.75)
      decor.box(x-9.94,1.29,z,.065,.035,19.92,0xffd384,.47)
    }
    const maxHeight=distant?21:core&&z< -56?26:16
    const low=x>10&&z>-60&&z<118&&x<190
    const count=distant?1:4
    for(let k=0;k<count;k++) {
      const u=x+(distant?0:k%2?4.4:-4.4),v=z+(distant?0:k>1?4.4:-4.4)
      if(!land(u,v)||terrain(u,v)>1.21||Math.hypot(u-51,v+201)<22||Math.hypot(u-89,v-7)<38)continue
      if(x< -20&&x> -120&&z< -90&&rand()<.33)continue
      const h=low?2.45+rand()*5.32:3+rand()**2*maxHeight
      const w=(distant?8:3.98)+rand()*3.2,d=(distant?8:4.22)+rand()*3
      building(u,v,w,d,h)
    }
  }
  for(const [x,z,h,w] of [[-96,-116,34,8],[-86,-128,24,8],[-123,-160,51,10],[-139,-178,56,11],[-118,-180,67,14],[-108,-193,59,11],[-135,-197,46,9],[-95,-203,36,7],[-95,-162,54,10],[-82,-173,47,10],[-105,-142,34,10],[-75,-149,32,7],[-119,-223,51,12],[-142,-209,45,11],[60,-179,26,7],[66,-185,37,7],[58,-225,41,9],[60,-240,53,9],[63,-254,39,9],[48,-149,21,6],[52,-159,27,6],[45,-126,17,6]]) building(x,z,w,w*.88,h,true)
  tile(-65,-152)
  // An unbroken waterside boulevard with warm and cool strips of light.
  decor.box(-65,1.805,-163,4.32,.08,180,0x3d4554)
  for(const x of [-67,-63,-52.76,-45.31,-44.84]){
    decor.box(x,1.86,-163,.098,.118,180,x<-48?0xffc368:0x96dfff,x<-48?1.85:-2.23)
  }
  for(let k=0;k<90;k++)decor.box(-65,1.859,-252+2*k,.072,.025,1.12,0xffd9a5,.91)
  tile(51,-201)
  // The Greenland Center has a tapering, rounded triangular cross-section.
  const point=(i,j,add=0)=>{
    const t=j/32,a=tau*i/48+.16*t
    const r=(9.45-3.6*t-3.06*t**8+add)*(1+.098*Math.cos(a*3))
    return V(51+r*Math.cos(a),1.2+81*t+Math.sin(a)*t**10*3.6,-201+r*Math.sin(a))
  }
  for(let j=0;j<32;j++)for(let i=0;i<48;i++) {
    blocks.face(point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),0x567c9a)
    if(i%2===0) decor.beam(point(i,j,.07),point(i,j+1,.07),i%8===0?.16:.075,0xb8d6e7,i%8===0?1.89:.28)
    if(j%7===0||j>29) decor.beam(point(i,j+1,.07),point(i+1,j+1,.07),.12,0x9de7ff,1.6)
    if(j===31) decor.face(point(i,32),V(51,82.2,-201),point(i+1,32),null,0x93caeb,.94)
  }
  for(const [block,trim] of districts.values()){
    if(block.indices.length)block.finish(facadeMaterial)
    if(trim.indices.length)trim.finish(mat)
  }
  const tv=new Batch(scene,'龟山电视塔')
  for(const [y,h,r1,r2,c] of [[30,28,.76,2.47,0xd4c0af],[40,2.4,4,1.4,0xd5cfca],[42,1.85,3.74,4,0x607a93],[43.5,1.31,1.4,4.21,0xddd4c8],[45.46,4,1.06,1.53,0xada798],[51,10,.26,.62,0xecdac4]]) tv.cyl(-95,y,8,r1,r2,h,20,c,.19)
  for(let i=0;i<7;i++)tv.cyl(-95,47+i*1.69,8,.35-i*.03,.43-i*.03,1.11,9,0xdd4b37,.77)
  for(const y of [41,43]) tv.cyl(-95,y,8,4.18,4.18,.34,24,0xffcd6c,2)
  tv.cyl(-95,57,8,.19,.23,.54,9,0xff4623,3)
  for(let i=0;i<24;i++){
    const a=tau*i/24
    const point=(r,y)=>V(-95+Math.cos(a)*r,y,8+Math.sin(a)*r)
    tv.beam(point(4,41),point(3.84,43),.092,0xd4f5ff,.62)
    if(i%4===0)tv.beam(point(2.4,17),point(.96,39),.095,0xffbf68,1.7)
  }
  tv.finish(mat)
  optics(scene,metal)
  const tiles=[...districts.entries()].map(([id,batches])=>{
    const [x,z]=id.split(',').map(Number)
    return {x:(x+.5)*span,z:(z+.5)*span,batches}
  })
  return ({position:p},close)=>{
    for(const {x,z,batches} of tiles){
      const distance=(x-p.x)**2+(z-p.z)**2
      batches[0].group.visible=!close||distance<380**2
      batches[1].group.visible=distance<(close?226:435)**2
    }
  }
}
function optics(scene,mat) {
  const lod=new CameraLOD()
  lod.name='光谷广场 · 星河'
  scene.add(lod)
  // Each step is an annulus. Full overlapping cylinders shade the
  // entire centre eight times and fight along the risers.
  function terraces(b,segments){
    const colors=[0x485264,0x535f64,0x5b8759,0x9f9e98,0xbcb2a2,0xb3a99b,0x66869a,0x7bafc0]
    for(let j=0;j<8;j++){
      const r=39-j*3.5,h=1.375+j*.09
      const point=(i,radius,y=h)=>V(radius*Math.sin(i*tau/segments),y,radius*Math.cos(i*tau/segments))
      for(let i=0;i<segments;i++){
        const p=point(i,r),q=point(i+1,r)
        b.face(p,point(i,r,h-.1),point(i+1,r,h-.1),q,colors[j],.1)
        if(j===7)b.face(p,q,V(0,h,0),null,colors[j],.1)
        else b.face(p,q,point(i+1,r-3.5),point(i,r-3.5),colors[j],.1)
        if(j%3===0){
          const m=point(i+.5,r-1,h+.056)
          b.box(m.x,m.y,m.z,(r-1)*5.32/segments,.106,.17,0xffce88,j===6?-1.49:1.04,(i+.5)*tau/segments)
        }
      }
    }
  }
  function ribbons(name,n,bands){
    const b=new Batch(lod,name)
    if(bands>1)terraces(b,n)
    else b.cyl(0,1.5,0,38,39,.48,48,0x647581)
    for(let k=0;k<3;k++){
      const a=k*tau/3
      const at=(t,w,drop=0)=>{
        const angle=a+3.68*t+.32*Math.sin(t*tau)
        const radius=21-13*Math.sin(t*Math.PI)+w*(2.78-1.3*t)
        return V(Math.cos(angle)*radius,2.18-drop+Math.sin(Math.PI*t)*(17+k*2.51+w*Math.cos(4*t+a)*2.81),Math.sin(angle)*radius)
      }
      for(let i=0;i<n;i++){
        const p=i/n,q=(i+1)/n
        for(let j=0;j<bands;j++){
          const u=j*2/bands-1,v=(j+1)*2/bands-1
          b.face(at(p,u),at(p,v),at(q,v),at(q,u),j%2?0xa4bcca:0xccdce5,.34)
        }
        for(const w of [-1,1])b.beam(at(p,w),at(q,w),bands===1?.24:.18,0xafecff,-2.86)
        if(bands===1)continue
        b.beam(at(p,0),at(q,0),.18,0xafecff,-2.86)
        for(const w of bands===10?[-1,0,1]:[-1,1])b.beam(at(p,w,.52),at(q,w,.52),.14,0x8699a4,.38)
        if(i%(n/40)===0){
          b.beam(at(p,-1),at(p,1,.52),.12,0xe1e6e3,.44)
          b.beam(at(p,-1,.52),at(p,1),.12,0xbad3de,.34)
        }
      }
    }
    return b.finish(mat)
  }
  lod.addLevel(ribbons('钢带与桁架',80,10),0)
  lod.addLevel(ribbons('中景 · 星河钢带',40,6),39,.09)
  lod.addLevel(ribbons('远景 · 星河钢带',20,1),146,.08)
  lod.position.set(338,0,-42)
}
