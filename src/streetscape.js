import {teaDuration,teaPose,teapot} from './tea.js'
import {dipDuration} from './cruller.js'
import {brushDuration,sauceBrush} from './duck.js'
import {laneTheatre} from './lane-theatre.js'
import {stirDuration} from './breakfast.js'
import {bladeSign} from './lane-craft.js'
import {laneSign,eaveBell,cornerVignette} from './alley.js'
import {windowGarden} from './veranda.js'
import * as T from 'three'
import {Batch,V,tau,clamp,mainViewOnly,movingGroup} from './build.js'
import {dish,garnish,season} from './cuisine.js'
import {checkout,exchangePose,vessel} from './exchange.js'
import {portrait} from './portrait.js'
import {reach} from './kinematics.js'
import {curtain,shopClock,canopy,canopyStyle} from './shop-life.js'
import {workshop} from './workshop.js'
import {frontage,interior,returnWall,corner,streetEmblem} from './frontages.js'
import {districts,foodStalls,bikeRacks,stops,shopPlots} from './streets.js'

const bronze=0xb18a52,umber=0x4a2820,ash=0x333c42,cream=0xeed9ad,glow=0xffc675
const paints=['#69251c','#1d4140','#24344a','#5b3828']
function group(parent,name,x=0,y=0,z=0,yaw=0){
  const g=new T.Group()
  g.name=name;g.position.set(x,y,z);g.rotation.y=yaw;parent.add(g)
  return g
}

// Painted boards follow the shop front instead of floating above the street.
export function board(parent,label,x,y,z,w,h,color='#69251c',yaw=0,ink='#ffe1a1',reuse=null){
  const canvas=reuse?.material.map.image??document.createElement('canvas')
  if(!reuse){
    canvas.width=w>3?512:w<1?144:384
    canvas.height=Math.max(64,Math.round(canvas.width*h/w))
  }
  const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height
  c.fillStyle=color;c.fillRect(0,0,W,H)
  c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(5,5,W-10,H-10)
  c.globalAlpha=.45;c.strokeRect(10,10,W-20,H-20);c.globalAlpha=1
  c.font='bold '+Math.floor(Math.min(H*.65,W*.84/label.length))+'px "Noto Serif CJK SC","Songti SC",serif'
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink
  c.fillText(label,W/2,H*.5,W*.91)
  if(reuse){
    reuse.material.map.needsUpdate=true
    return reuse
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
  mesh.position.set(x,y,z);mesh.rotation.y=yaw;parent.add(mesh)
  return mesh
}

function lantern(b,x,y,z){
  b.box(x,y+.36,z,.019,.48,.019,umber)
  b.cyl(x,y,z,.22,.22,.33,14,0xe43916,1.35)
  for(const s of [-1,1]){
    b.cyl(x,y+s*.21,z,s===1?.125:.22,s===1?.22:.125,.1,14,0xff5b19,1.6)
    b.cyl(x,y+s*.28,z,.105,.105,.052,12,bronze,.65)
  }
  for(let j=0;j<10;j++)b.box(x+.22*Math.cos(j*tau/10),y,z+.22*Math.sin(j*tau/10),.011,.34,.011,0xb62317,.22)
  b.cyl(x,y-.41,z,.024,.052,.22,7,0xe43b16,1)
}
// One transparent batch for both recessed display bays. Leave the entrance
// open. Grazing views reflect the sky, frontal views reveal the lit shelves.
function displayGlass(uniforms){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{lamps:uniforms.lamps,night:uniforms.night??{value:0},
      dusk:uniforms.dusk??{value:0},sun:uniforms.sunDirection??{value:V(0,1,0)}},
    vertexShader:`varying vec3 world,n;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`varying vec3 world,n; uniform float night,dusk,lamps;uniform vec3 sun;
      void main(){
        vec3 eye=normalize(cameraPosition-world),normal=normalize(n);
        float edge=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
        vec3 r=reflect(-eye,normal);
        float line=pow(max(0.,cos(r.z*7.+world.z*.76+world.y*1.27)),19.);
        float glint=pow(max(0.,dot(r,sun)),52.)*(1.-night);
        // Reflect the neighbouring line of lanterns in the glass with
        // view-dependent parallax rather than fixed highlights on the pane.
        vec2 q=world.zy+r.zy*(5.1/max(.25,abs(r.x)));
        vec2 delta=vec2(mod(q.x+1.6,3.2)-1.6,q.y-4.68);
        float lantern=lamps*exp(-dot(delta,delta)*4.1);
        vec3 sky=mix(vec3(.31,.57,.77),vec3(.92,.42,.17),dusk);
        vec3 tint=mix(sky,vec3(.06,.117,.22),night)*(.44+.58*smoothstep(-.14,.35,r.y));
        tint+=line*mix(vec3(.44,.61,.8),vec3(1.,.54,.16),lamps)*.59;
        tint+=vec3(1.,.37,.069)*lantern*2.54;
        gl_FragColor=vec4(tint+glint,.105-.062*night+.34*edge+.1*line+.19*glint+.27*lantern);
      }`
  })
}
function shop(parent,lit,district,{x,z,height,side,i},glass,clock,clocks,workers,bells){
  const modern=district.id==='optics',arcade=district.id==='jianghan',park=district.id==='eastlake'
  const name=district.shops[i+1+(side===1?3:0)]
  const lod=new T.LOD()
  lod.name=name
  lod.position.set(x,1.86,z)
  lod.rotation.y=-side*Math.PI/2
  parent.add(lod)
  const g=group(lod,'近景 · '+name)
  const b=new Batch(g,'店面 · 橱窗与檐廊')
  const wall=arcade?0xc6b195:modern?0x667684:park?0x887257:[0xbb9b7a,0x9f6951,0xae9a86][i+1]
  const style=canopyStyle(district,side,i)
  const wood=modern?0x192f47:arcade?0x947859:umber
  if(side===-1&&i===-1)bells.push({x,z,ring:bladeSign(b,lit,district)})
  interior(b,district.id,i,wall,wood,height)
  for(const s of [-1,1]){
    const exposed=!shopPlots(district).some(plot=>plot.side===side&&plot.i===i+s*side)
    if(!exposed)continue
    windowGarden(b,district.id,s,i)
    const phase=x*.24+z*.117
    const ring=eaveBell(g,lit,district,s,phase)
    b.beam(V(s*1.035,2.547,.12),V(s*1.035,2.547,.35),.022,bronze,.19)
    bells.push({x,z,ring})
    returnWall(b,s,district.id,height,wood)
    corner(b,s,district.id,height,i)
    canopy(b,style,s===side?-1.01:-2.693,s)
    const number=String(12+(i+1)*4+(side===1?1:0)+(s===1?2:0)).padStart(2,'0')
    board(g,district.name+' · '+number+' 号',s*3.056,3.066,-1.689,2.437,.594,modern?'#1c4863':'#28534e',s*Math.PI/2,'#ffffdb')
    for(const face of [-1,1])board(g,name.slice(-2),s*2.47+face*.068,2.807,.883,.625,.927,paints[(i+2)%4],face*Math.PI/2)
  }
  for(const u of [-2.76,2.76]){
    b.box(u,height*.5,.065,.29,height,.31,wood,.08)
    b.box(u,.31,.07,.43,.62,.43,ash)
    if(arcade)for(const h of [3.35,6.52,9.6])b.box(u,h,.15,.64,.38,.58,cream,.15)
  }
  for(const h of [.16,2.66,3.49,height])b.box(0,h,.1,5.96,.17,.42,wood,.09)
  for(const u of [-1.78,0,1.78]){
    for(const k of [-1,1])b.box(u+k*.784,1.41,.15,.083,2.42,.09,wood)
    if(u){
      for(const k of [-1,1])b.box(u+k*.32,1.41,.15,.039,2.42,.09,wood)
      for(const h of [.55,1.82,2.14])b.box(u,h,.151,1.6,.067,.09,wood)
      b.box(u,.356,.19,1.6,.49,.09,wood)
    }
    for(let h=4.74;h<height-.4;h+=2.48){
      b.box(u,h,.03,1.36,1.74,.15,0x243849)
      b.box(u,h,.12,1.18,1.53,.06,(h>6)===(u===0)?0xf7c475:0x30506a,(h>6)===(u===0)?.69:.12)
      for(const d of [-.36,0,.36])b.box(u+d,h,.16,.046,1.6,.09,wood)
      b.box(u,h+.22,.16,1.4,.065,.09,wood)
      b.box(u,h-.88,.19,1.64,.15,.37,cream,.06)
    }
  }
  if(!modern&&!arcade){
    for(let j=-16;j<=16;j++)b.beam(V(j*.185,3.81,-.1),V(j*.185,3.53,.81),.16,ash,0,.115)
    for(const u of [-2.11,2.11])lantern(b,u,2.7,.74)
    b.box(0,height+.16,-2.1,6.18,.32,5.66,ash)
    b.beam(V(-3,height+.47,-2),V(3,height+.47,-2),.24,0x444048)
    for(let j=-16;j<=16;j++)b.beam(V(j*.186,height+.49,-2),V(j*.186,height-.02,.81),.15,ash)
  }else{
    for(const u of [-2.52,2.52])b.box(u,height*.5,.23,.065,height,.09,modern?0x58ddf4:glow,modern?2.3:.75)
    b.box(0,3.52,.29,5.9,.087,1.4,modern?0x7dcffe:cream,modern?1.7:.4)
    b.box(0,height+.07,-1.95,6.12,.14,5.14,cream,.22)
  }
  b.box(0,3.06,.21,4.88,.77,.18,district.ink)
  board(g,name,0,3.06,.31,4.72,.72,modern?'#134a70':paints[(i+1+(side===1?2:0))%4])
  for(const u of [-1.78,0,1.78])canopy(b,style,u)
  const panes=new Batch(g,'通透橱窗')
  for(const u of [-1.78,1.78]){
    const at=(x,y)=>V(u+x,y,.08)
    panes.face(at(-.738,.663),at(.738,.663),at(.738,2.537),at(-.738,2.537),0xffffff)
  }
  panes.finish(glass).children[0].castShadow=false
  frontage(b,district.id,i)
  if(arcade)clocks.push(shopClock(g,lit))
  b.box(0,2.573,.207,1.57,.039,.045,bronze,.34)
  curtain(g,district,name,clock,x*.019+z*.071)
  const update=workshop(b,lit,name,district.ink,workers.length)
  if(update)workers.push({update,x,z,name})
  b.finish(lit)
  lod.addLevel(g,0)
  const far=new Batch(lod,'远景 · '+name)
  far.box(0,height/2-.35,-2.3,5.94,height+.7,4.56,wall,.06)
  far.box(0,height+.08,-2.1,6,.22,5.47,wood,.13)
  far.box(0,3.06,.13,4.88,.77,.18,district.ink,.17)
  far.box(0,3.57,.55,5.72,.185,1.32,style.color,modern?1.55:.25)
  for(const u of [-1.78,0,1.78]){
    far.box(u,1.4,.041,1.58,2.17,.187,u?0xac7c51:wood,u?.43:.03)
    for(let h=4.74;h<height-.4;h+=2.48)far.box(u,h,.059,1.27,1.62,.145,(h>6)===(u===0)?0xf7c475:0x30506a,(h>6)===(u===0)?.65:.12)
  }
  lod.addLevel(far.finish(lit),38,.13)
}

// Tapered sleeves, coats, a cap and swinging legs share one static body
// batch. Only the two leg pivots are animated for each nearby pedestrian.
function person(parent,lit,index,apron=false,customer=false){
  const g=movingGroup(group(parent,apron?'摊主':'街坊'))
  const b=new Batch(g,'衣帽')
  const fabric=[0x1f555c,0x91474a,0xa5763b,0x445c83,0x81596c,0x538575][index%6]
  const skin=[0xe8b185,0xd59467,0xe4ae80][index%3],hair=0x302222
  const arms=[]
  const lids=apron?new Batch(g,'眨眼'):null
  let shopping
  b.cyl(0,1.09,0,.21,.18,.6,10,fabric,.06)
  b.cyl(0,1.405,0,.078,.08,.11,8,skin)
  portrait(b,0,1.53,0,skin,hair,index,apron?lids:null)
  b.cyl(0,1.66,-.012,.08,.135,.132,12,hair)
  b.box(0,1.56,-.075,.195,.162,.08,hair)
  for(const s of [-1,1]){
    if(apron){
      b.beam(V(.124*s,1.32,.188),V(.144*s,1.391,.082),.037,cream,.12)
      b.box(.103*s,1.303,.218,.024,.028,.014,bronze,.19)
      const sleeve=new Batch(g,'递餐')
      sleeve.cyl(0,-.158,0,.074,.059,.348,9,fabric)
      sleeve.cyl(0,-.271,0,.069,.068,.052,9,cream,.12)
      const arm=sleeve.finish(lit)
      arm.position.set(s*.189,1.344,0)
      const hand=new Batch(arm,'摊主 · 托碗')
      hand.cyl(0,-.146,0,.052,.041,.312,9,skin)
      const elbow=hand.finish(lit)
      elbow.position.y=-.315
      const fingers=new Batch(elbow,'摊主 · 扣住器皿')
      fingers.box(.009*s,0,-.01,.064,.077,.098,skin,.09)
      for(let j=0;j<4;j++){
        const y=(j-1.5)*.016
        fingers.beam(V(0,y,-.009),V(-s*.019,y,.038),.014,skin,.11)
        fingers.beam(V(-s*.019,y,.038),V(-s*.041,y,.051),.014,skin,.11)
      }
      fingers.beam(V(s*.009,.012,-.027),V(-s*.034,.025,-.048),.024,skin,.12)
      const palm=fingers.finish(lit)
      palm.position.y=-.341
      arms.push({arm,elbow,palm,s,pole:V(s*.74,-1,-.44)})
      continue
    }
    if(customer&&s===1){
      const sleeve=new Batch(g,'扫码 · 伸手')
      sleeve.cyl(0,-.15,0,.072,.056,.327,8,fabric)
      const arm=sleeve.finish(lit)
      arm.position.set(.184,1.336,0)
      const hand=new Batch(arm,'取餐手')
      hand.cyl(0,-.147,0,.053,.042,.304,8,skin)
      hand.cyl(0,-.33,0,.056,.053,.115,8,skin)
      const elbow=hand.finish(lit)
      elbow.position.y=-.297
      const phone=new Batch(g,'付款手机')
      phone.box(0,0,0,.105,.19,.017,ash)
      phone.box(0,.008,-.011,.091,.156,.008,0x65dfac,1.7)
      for(let j=-1;j<2;j++)phone.box(.026*j,.029,-.016,.015,.03,.004,ash)
      const bag=new Batch(g,'外带纸袋')
      bag.box(0,-.207,0,.252,.267,.217,0xc99052,.14)
      bag.box(0,-.206,.112,.085,.093,.012,0x9b3822,.27)
      for(const j of [-1,1])bag.beam(V(.089*j,-.077,0),V(0,.01,0),.014,cream)
      shopping={arm,elbow,phone:phone.finish(lit),bag:bag.finish(lit),target:V(),pole:V(.7,-1,-.45)}
      continue
    }
    b.beam(V(s*.17,1.34,0),V(s*.262,1.005,.045),.123,fabric)
    const hand=V(s*.195,.86,.142)
    b.beam(V(s*.262,1.016,.045),hand,.088,skin,.08)
    b.cyl(hand.x,hand.y,hand.z,.052,.046,.104,8,skin,.09)
  }
  if(apron){
    const bib=index%3===1?0xd3dfdc:cream
    b.box(0,1.06,.189,.29,.54,.039,bib,.2)
    for(const s of [-1,1])b.box(.13*s,1.061,.211,.012,.531,.011,fabric,.13)
    b.box(0,1.661,.121,.135,.043,.023,bronze,.26)
    b.cyl(0,1.703,0,.131,.139,index%3===0?.144:.089,12,index%2?fabric:0xfff1dc,.25)
    if(index%2)b.box(0,1.673,.114,.229,.031,.162,fabric,.11)
    if(index%3===2)for(const s of [-1,1])b.box(.052*s,1.552,.122,.081,.043,.012,0x3b4854,.28)
    b.box(0,1.02,.223,.187,.107,.016,fabric,.15)
    for(let j=0;j<3;j++)b.box((j-1)*.045,1.041,.236,.027,.009,.01,bib,.26)
  }else if(index%2===0){
    b.cyl(0,1.658,0,.122,.195,.061,12,0xc4a06b)
    b.box(-.218,.844,.067,.15,.276,.29,0xa2815d)
  }else{
    b.box(0,1.18,-.178,.307,.37,.136,0x37404b)
  }
  b.finish(lit)
  const blink=lids?.finish(lit)
  const legs=[-1,1].map(s=>{
    const leg=new Batch(g,'裤腿')
    leg.cyl(0,-.345,0,.09,.06,.718,8,0x243143)
    leg.box(0,-.742,.038,.143,.116,.25,0x251f1e)
    const part=leg.finish(lit);part.position.set(.091*s,.8,0);return part
  })
  return {
    g,
    stride({stride,pay,pickup,carry}){
      legs[0].rotation.x=stride;legs[1].rotation.x=-stride
      if(!shopping)return
      const {arm,elbow,phone,bag,target,pole}=shopping
      target.set(.265-.167*pay,.902+.353*pay+.334*pickup+.04*carry,
        .15+.27*pay+.451*pickup+.052*carry-stride*.28)
      reach(arm,elbow,.33,target,pole)
      phone.visible=pay>.08
      // Use the solved palm, including the reach limit at full extension.
      const grip=V(0,-.33,0).applyQuaternion(elbow.quaternion).add(elbow.position)
        .applyQuaternion(arm.quaternion).add(arm.position)
      phone.rotation.x=-.46*pay
      phone.position.copy(grip).add(V(-.03,.05,.043).applyQuaternion(phone.quaternion))
      bag.visible=carry>.01
      bag.position.copy(grip)
      bag.rotation.x=stride*.52
      g.rotation.x=.061*pay+.093*pickup
    },
    gesture(extend,stir,plate,id,time,grip){
      const {radius,height}=vessel(id)
      blink.visible=(time+.79*index)%3.82<.119
      g.rotation.x=.307*extend+.012*stir
      const inverse=g.quaternion.clone().invert()
      for(const {arm,elbow,palm,s,pole} of arms){
        const target=V(s*(radius+.032),height,-.017).applyQuaternion(plate.quaternion).add(plate.position)
        if(s<0&&grip?.left){
          const point=grip.left.grip.clone().applyQuaternion(plate.quaternion).add(plate.position)
          target.lerp(point,grip.left.weight)
        }
        if(s>0&&grip?.sticks){
          // The vendor steadies the bowl with one hand and reaches for
          // the same two shafts that are visible in the close-up.
          const point=V(.19166,.31215,-.13574).applyQuaternion(grip.sticks.quaternion)
            .add(grip.sticks.position).applyQuaternion(plate.quaternion).add(plate.position)
          target.lerp(point,grip.weight)
        }
        target.sub(g.position).applyQuaternion(inverse)
        reach(arm,elbow,.341,target,pole)
        // Counter-rotate the wrist as the elbow bends. Both sets of
        // fingers stay level and opposed around the moving vessel.
        palm.quaternion.copy(g.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion)
          .invert().multiply(plate.quaternion)
        if(s<0&&grip?.left){
          const angle=grip.left.angle*grip.left.weight
          if(id==='cherry'||id==='duck')palm.rotateZ(angle)
          else palm.rotateX(angle)
        }
      }
    }
  }
}

export function steam(parent){
  const mesh=new T.Mesh(new T.PlaneGeometry(1.35,1.2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{time:{value:0},heat:{value:1}},
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float time,heat;
      void main(){
        float y=v.y,x=(v.x-.5)*2.,a=0.;
        for(int i=0;i<3;i++){
          float f=float(i),t=time*(1.+.1*f);
          float d=x-(f-1.)*.19-.15*sin(y*7.-t+f*3.)*(.3+y)-.12*y;
          a+=exp(-d*d*56./(.2+y))*(.55+.45*sin(12.*y-t*2.7+f));
        }
        float thermal=heat*(.78+.22*sin(time*1.7+v.x*4.));
        gl_FragColor=vec4(1.,.9,.74,.37*a*thermal*smoothstep(.0,.1,y)*pow(1.-y,1.8));
      }`
  }))
  mesh.position.set(-1,1.72,.82);parent.add(mesh)
  return mesh
}
function counter(parent,lit,item,index){
  const [x,z]=item.point,g=group(parent,item.name,x,1.86,z,-Math.PI/2)
  const b=new Batch(g,'灶台 · 碗筷与蒸笼')
  b.box(0,.47,.56,3.83,.94,.89,umber)
  for(let i=-8;i<=8;i++)b.box(i*.218,.49,1.018,.202,.86,.055,i%2?0x785039:0x69422f)
  b.box(0,.965,.56,4.03,.095,1.08,0xc5ac83,.1)
  b.box(0,.79,1.06,3.84,.045,.04,bronze)
  b.box(0,.18,1.06,3.84,.055,.04,bronze)
  for(const u of [-1.86,1.86]){
    b.box(u,1.43,.18,.12,2.86,.12,umber)
    if(item.id==='soda'||item.id==='cherry'){
      b.box(u,2.446,.847,.028,.848,.028,ash)
      b.cyl(u,2.144,.847,.095,.197,.365,8,item.id==='soda'?0x8cffff:0xffbdc7,2.31)
    }else lantern(b,u,2.14,.86)
  }
  for(let i=-9;i<=9;i++){
    const color=(index%3===0?i%2:index%3===1?Math.abs(i)>6:i%5!==0)?item.color:cream
    b.beam(V(i*.225,3.11,-1.31),V(i*.225,2.83,1.28),.226,color,.09,.066)
    b.box(i*.225,2.73,1.27,.224,.18,.045,color,.14)
  }
  b.box(0,2.255,.58,3.23,.69,.115,umber)
  b.box(0,2.61,.52,3.4,.05,.08,glow,2)
  board(g,item.district+' · '+item.name,0,2.255,.645,3.15,.634,paints[index%4])
  board(g,item.name+'  ¥'+item.price,0,.49,1.057,1.79,.46,'#311f18')
  if(item.id==='soda'){
    b.box(-1,1.159,.555,.952,.289,.677,0x228caf,.35)
    b.box(-1,1.309,.555,.96,.037,.69,0xa4deea,.57)
    for(let i=0;i<8;i++){
      const u=-1.32+i%4*.209,v=.363+.305*(i%2)
      b.cyl(u,1.438,v,.064,.076,.255,10,i%2?0xf2a22c:0xdf6523,.37)
      b.cyl(u,1.597,v,.033,.062,.092,10,0xf4bf61,.38)
      b.cyl(u,1.653,v,.038,.038,.033,8,0x317ea1,.29)
    }
  }else if(item.id==='cherry'){
    b.cyl(-1,1.18,.546,.212,.229,.337,14,0x739787,.23)
    b.cyl(-1,1.367,.546,.108,.218,.093,14,0x95b4a0,.21)
    b.beam(V(-.845,1.196,.54),V(-.623,1.425,.54),.087,0x839f8b,.21)
    for(let j=0;j<12;j++){
      const p=k=>V(-1+.234*Math.cos(k*Math.PI/12),1.348+.31*Math.sin(k*Math.PI/12),.546)
      b.beam(p(j),p(j+1),.041,umber)
    }
  }else if(item.id==='doupi'||item.id==='duck'){
    b.box(-1.084,1.06,.544,.973,.079,.731,0x44322a)
    for(let i=0;i<12;i++)b.box(-1.402+i%4*.214,1.168,.335+Math.floor(i/4)*.204,.19,.124,.191,item.color,.19,i*.018)
    b.beam(V(-.774,1.223,.562),V(-.523,1.48,.303),.041,ash)
  }else{
    b.cyl(-1,1.177,.555,.376,.335,.34,20,0x7f8a8d)
    b.cyl(-1,1.36,.555,.38,.38,.038,20,cream,.21)
    b.cyl(-1,1.382,.555,.345,.345,.018,20,item.color,.5)
    b.beam(V(-.92,1.37,.52),V(-.71,1.71,.41),.034,ash)
  }
  for(let j=0;j<2;j++){
    const u=-.66+j*1.32
    b.cyl(u,1.094,.918,.121,.081,.16,16,0xe5e5d9,.22)
    b.cyl(u,1.177,.918,.112,.112,.024,14,item.color,.39)
    for(let k=0;k<11;k++)b.box(u+.099*Math.sin(k*4),1.198,.918+.078*Math.cos(k*3),.039,.022,.025,k%3?0x46723c:cream,.23,k)
  }
  for(let j=0;j<4;j++){
    if(item.id==='soda'||item.id==='cherry'){
      const x=1.042+.197*(j%2),z=.397+.223*(j>>1)
      b.cyl(x,1.183,z,.085,.085,.346,10,item.id==='soda'?0xf49629:0x31785b,.29)
      b.cyl(x,1.362,z,.088,.088,.025,10,cream,.39)
      continue
    }
    b.cyl(1.24,1.091+j*.146,.49,.28,.28,.13,16,0xc18a50,.17)
    b.cyl(1.24,1.13+j*.146,.49,.288,.288,.024,16,0x734a32)
  }
  b.cyl(.76,1.14,.49,.087,.072,.26,12,0x8a2a1c)
  for(let j=0;j<11;j++)b.beam(V(.76,1.19,.49),V(.76+.083*Math.cos(j*2.4),1.46+.025*Math.sin(j),.49+.079*Math.sin(j*2.4)),.015,cream)
  b.finish(lit)
  const vendor=person(g,lit,index,true);vendor.g.position.set(0,0,-.11)
  const serving=movingGroup(dish(g,lit,item.id))
  const topping=garnish(serving,lit,item.id)
  const warm=['hotdry','noodles','soup'].includes(item.id)
  const pot=item.id==='cherry'?teapot(g,lit):null
  const vapour=warm||pot?steam(serving):null
  if(vapour){
    vapour.name='碗口 · 热气'
    vapour.position.set(0,.411,0)
    vapour.scale.set(.34,.399,.34)
    if(pot){
      vapour.name='东湖 · 茶雾'
      vapour.position.set(-.086,.355,0)
      vapour.scale.set(.18,.286,.18)
    }
    vapour.renderOrder=2
  }
  topping.visible=false
  const brush=item.id==='duck'?sauceBrush(g,lit):null
  return {vendor,serving,vapour,pot,topping,brush,showPayment:checkout(g,lit,item,board),steam:['soda','duck','cherry'].includes(item.id)?null:steam(g)}
}

export function bicycle(parent,lit,moving=false){
  const b=new Batch(parent,'共享单车')
  const wheels=[]
  for(const z of [-.57,.57]){
    const wheel=moving?new Batch(b.group,'车轮'):b
    const point=a=>V(0,(moving?0:.33)+.305*Math.sin(a),(moving?0:z)+.305*Math.cos(a))
    for(let i=0;i<20;i++){
      wheel.beam(point(i*tau/20),point((i+1)*tau/20),.043,ash)
      if(i%2===0)wheel.beam(moving?V():V(0,.33,z),point(i*tau/20),.009,0xb6bbc1)
    }
    if(moving){
      const mesh=wheel.finish(lit)
      mesh.position.set(0,.33,z)
      mesh.rotation.order='YXZ'
      wheels.push(mesh)
    }
    b.beam(V(0,.33,z),V(0,.8,z>0?.415:-.18),.042,0xe2aa33)
    b.beam(V(0,.34,-.09),V(0,.33,z),.023,bronze)
  }
  b.beam(V(0,.34,-.09),V(0,.96,-.2),.042,0xe1ab3e)
  b.beam(V(0,.34,-.09),V(0,.84,.44),.064,0xe1ab3e)
  b.box(0,.91,-.185,.175,.07,.27,ash)
  b.box(0,.96,.425,.036,.3,.037,ash)
  // Chain stays, drive ring and two opposing crank arms. Pedal platforms
  // remain horizontal as they revolve, including when backing up.
  for(const h of [-1,1])b.beam(V(.062,.33+h*.046,-.57),V(.062,.34+h*.107,-.09),.014,ash)
  const chain=i=>V(.062,.34+.107*Math.cos(i*tau/20),-.09+.107*Math.sin(i*tau/20))
  for(let i=0;i<20;i++)b.beam(chain(i),chain(i+1),.018,bronze)
  b.box(0,.34,-.09,.192,.043,.043,ash)
  b.box(0,.79,-.394,.095,.062,.037,0xd9472e,1.18)
  b.beam(V(0,.79,-.394),V(0,.79,-.177),.025,ash)
  if(!moving){
    b.box(0,1.1,.425,.58,.041,.041,ash)
    for(const s of [-1,1]){
      b.beam(V(.084*s,.34,-.09),V(.084*s,.34+s*.16,-.09),.026,ash)
      b.box(.149*s,.34+s*.16,-.09,.118,.034,.092,ash)
    }
    return b.finish(lit)
  }
  const frame=b.finish(lit)
  const steering=new Batch(frame,'单车 · 车把')
  steering.box(0,0,0,.567,.032,.032,bronze,.15)
  const drive=new Batch(frame,'单车 · 曲柄')
  const pedals=[],hands=[]
  for(const s of [-1,1]){
    steering.box(.231*s,0,0,.116,.042,.042,ash)
    steering.beam(V(.163*s,0,0),V(.251*s,-.038,.059),.013,ash)
    steering.beam(V(.133*s,0,0),V(.038*s,-.22,.11),.008,ash)
    steering.beam(V(.038*s,-.22,.11),V(0,-.37,0),.008,ash)
    drive.beam(V(.084*s,0,0),V(.084*s,.16*s,0),.026,ash)
    const step=new Batch(frame,'单车 · 脚踏')
    step.box(0,0,0,.12,.034,.092,ash)
    step.box(.06*s,0,0,.004,.018,.064,glow,.52)
    pedals.push(step.finish(lit))
    hands.push(V())
  }
  const bars=steering.finish(lit),crank=drive.finish(lit)
  bars.position.set(0,1.1,.425)
  crank.position.set(0,.34,-.09)
  frame.roll=(distance,turn)=>{
    for(const wheel of wheels)wheel.rotation.x+=distance/.326
    wheels[1].rotation.y=bars.rotation.y=turn*.29
    crank.rotation.x+=distance/(2.04*.326)
    for(const [i,pedal] of pedals.entries()){
      const s=i?1:-1
      pedal.position.set(.149*s,.16*s,0).applyQuaternion(crank.quaternion).add(crank.position)
      hands[i].set(.231*s,0,0).applyQuaternion(bars.quaternion).add(bars.position)
    }
  }
  frame.roll(0,0)
  frame.controls={hands,pedals,bars}
  return frame
}

function station(parent,lit,stop){
  const [x,z]=stop.point
  const g=group(parent,stop.name,x,1.86,z,stop.yaw+Math.PI)
  const b=new Batch(g,'站台')
  const metro=stop.kind==='metro',pier=stop.kind==='ferry'
  const paint=metro?0x00758a:pier?0x962f24:0xb25826
  for(const s of [-1,1]){
    b.box(s*2.13,1.38,-.35,.12,2.76,.15,ash)
    b.box(s*2.13,1.72,-.253,.049,1.63,.065,glow,1.2)
    if(metro)for(let j=0;j<6;j++)b.box(s*(1.87-.19*j),.64,.31,.099,1.28,.37,0x88939e)
  }
  b.box(0,2.86,0,4.72,.156,1.96,paint,.21)
  b.box(0,2.76,.69,4.49,.04,.07,0xffefcd,2.51)
  b.box(0,2.37,.45,4.37,.71,.1,paint)
  board(g,stop.line+' · '+stop.name,0,2.37,.511,4.24,.62,metro?'#005470':pier?'#7f3322':'#285141',0,'#fff9de')
  if(metro){
    b.box(0,1.18,-.4,4.23,1.63,.1,0x132735,.23)
    board(g,'开往　'+stop.destinationName,0,1.526,-.32,3.63,.54,'#192c3e')
    for(const u of [-.57,.57]){
      b.box(u,.554,.43,.265,1.08,.804,0x536a73)
      b.box(u,1.113,.668,.21,.043,.236,0x48e3a0,1.6)
    }
  }else{
    // Leave a central aisle through to the boarding pad.
    for(const side of [-1,1]){
      const u=side*1.494
      b.box(u,1.18,-.4,1.18,1.63,.1,0x345965,.23)
      b.box(u,.511,.13,1.13,.09,.49,0xb18863)
      for(const q of [-.436,.436])b.box(u+q,.25,.13,.095,.54,.32,ash)
    }
    board(g,stop.destinationName,-1.494,1.53,-.333,1.165,.391,'#192c3e')
    board(g,'票价 ¥'+stop.fare,1.494,1.53,-.333,1.165,.391,'#192c3e')
    board(g,stop.name,0,2.37,.392,4.24,.62,pier?'#7f3322':'#285141',Math.PI)
  }
  for(let i=-4;i<=4;i++)b.box(i*.432,.029,.956,.361,.031,.14,0xe2af5c,.28)
  if(pier){
    for(const s of [-1,1])for(let i=0;i<=5;i++){
      const t=-1.36+i*.92
      b.box(s*2.32,-.51,t,.14,3.1,.14,ash)
      b.box(s*2.32,1.07,t,.16,.09,.16,glow,2)
      if(i<5)b.box(s*2.32,.92,t+.46,.07,.08,.96,cream)
    }
    for(const u of [-1.66,1.66]){
      b.cyl(u,.155,-1.286,.14,.16,.32,10,ash)
      b.cyl(u,.324,-1.286,.2,.2,.069,10,bronze)
      for(let j=0;j<24;j++){
        const p=i=>V(u+.35*Math.sin(tau*i/24),1.02+.35*Math.cos(tau*i/24),-.499)
        b.beam(p(j),p(j+1),.104,j%6<2?cream:0xe44121,.39)
      }
    }
  }
  b.finish(lit)
}

// Reserve the entire frame and a short distance ahead of the front wheel.
// Use the closest point on that segment so people can pass behind the bike.
export function bikeLane(position,yaw,speed){
  return {x:position.x,z:position.z,dx:Math.sin(yaw),dz:Math.cos(yaw),
    front:.57+clamp(speed*.14,0,.88),back:-.57+clamp(speed*.14,-.56,0)}
}
export function closestRider(player,x,z){
  if(player?.front===undefined)return player
  const d=clamp((x-player.x)*player.dx+(z-player.z)*player.dz,player.back,player.front)
  return {x:player.x+player.dx*d,z:player.z+player.dz*d}
}

// Move away from the pedestrian's nearer shoulder. The queue has a
// narrower passing lane beside the stall than the through walkers.
export function pedestrian(x,z,index,time,player,obstacles){
  const queue=index<2
  const t=time%28
  const smooth=(start,end)=>T.MathUtils.smoothstep(t,start,end)
  // The second customer advances into the space vacated by the first.
  // A brief payment, collection and carrying phase share the same clock.
  const shift=index*4.89
  const pulse=(a,b,c,d)=>smooth(a+shift,b+shift)-smooth(c+shift,d+shift)
  const pay=queue?pulse(7.72,8.15,8.89,9.32):0
  const pickup=queue?pulse(9.32,9.94,10.18,10.73):0
  const carry=queue?smooth(10+shift,10.11+shift)-smooth(24.05,24.65):0
  let u,v,angle,gait
  if(queue){
    const arrive=smooth(index*1.18,7.42+1.46*index)
    const advance=smooth(10.81+.27*index,12.58+.27*index)
    const leave=smooth(16.13-.36*index,23.88-.48*index)
    v=z-6.06-index*1.02+5.52*arrive+1.04*advance-6.56*leave
    u=x+1.46+.388*pulse(7.12,8.26,10.25,11)
    angle=Math.PI*(.5*smooth(7.03+shift,7.83+shift)+.5*smooth(15.03,16.27)+smooth(23.48,24.76))
    gait=Math.min(1,6*(arrive*(1-arrive)+advance*(1-advance)+leave*(1-leave)))
  }else{
    const p=smooth(0,12)-smooth(14,26)
    v=z-7.6+15.2*p
    const pass=T.MathUtils.smoothstep(1.9-Math.abs(v-z),0,1.8)
    u=x+(index===2?-2.06-.18*pass:-1.31+.19*pass)
    angle=Math.PI*(smooth(11.73,12.86)+smooth(25.84,27.07))+(index===2?1:-1)*.21*pass
    gait=Math.min(1,p*(1-p)*7)
  }
  player=closestRider(player,u,v)
  const d=player?Math.hypot(u-player.x,v-player.z):Infinity
  const avoid=T.MathUtils.smoothstep(1.51-d,0,.95)
  let side=Math.sign(u-(player?.x??u))||(index===3?1:-1)
  let step=u+side*avoid*(queue?.613:.763)
  if(obstacles.height(step,v,.225)){
    side*=-1
    step=player?player.x+side*.614:u
    if(obstacles.height(step,v,.225))step=u
  }
  return {x:step,z:v,yaw:angle+side*avoid*.318,pay,pickup,carry,
    stride:gait*(queue?.29:.427)*Math.sin(time*(queue?5.1:6.2))}
}

// Resolve both lanes together after damping. If one walker yields to a
// player, reserve space for the oncoming walker before moving either one.
// Test each pair against the rack, street edges and the waiting customers.
export function passing(poses,x,player,obstacles){
  const [,,a,b]=poses
  const dz=Math.abs(a.z-b.z)
  if(dz>=1.64)return
  const close=1-T.MathUtils.smoothstep(dz,.65,1.64)
  const gap=.82*close
  if(b.x-a.x>=gap)return
  const midpoint=(a.x+b.x)*.5
  const clears=(u,z)=>{
    const near=closestRider(player,u,z)
    return !near||Math.hypot(u-near.x,z-near.z)>=(player.front===undefined?.607:.684)
  }
  const legal=(u,z)=>u>=x-4.81&&u<=x+.64&&!obstacles.height(u,z,.25)&&
    clears(u,z)&&
    poses.slice(0,2).every(q=>Math.hypot(u-q.x,z-q.z)>=.68)
  let cost=Infinity,pair
  // Try a symmetrical correction first. Also allow a wider opening
  // for a player in between them and a one-sided yield beside the rack.
  for(const width of [gap,Math.max(gap,1.26),Math.max(gap,1.58)]){
    for(let j=0;j<=32;j++){
      const offset=(j%2?-1:1)*Math.ceil(j/2)*.092
      const u=midpoint+offset-width/2,v=u+width
      const shift=(u-a.x)**2+(v-b.x)**2
      if(shift>=cost||!legal(u,a.z)||!legal(v,b.z))continue
      cost=shift;pair=[u,v]
    }
  }
  if(!pair)return
  for(const [i,walker] of [a,b].entries()){
    walker.yaw+=clamp(pair[i]-walker.x,-.42,.42)*.44*Math.cos(walker.yaw)
    walker.x=pair[i]
    walker.stride*=1-.14*close
  }
}

// Keep a moving player from flipping a walker's bearing by crossing the
// lane centreline. Ease towards the preferred lane, then resolve contact
// in the pavement plane, including fore/aft movement in a short queue.
export function followCrowd(poses,previous,dt,player,obstacles){
  const bicycle=player?.front!==undefined
  if(!previous||dt<0||dt>.5){
    if(!bicycle)return poses
    previous=null
  }
  const free=(x,z)=>!obstacles.height(x,z,.225)
  if(previous)for(const [i,p] of poses.entries()){
    const last=previous[i]
    const turn=Math.atan2(Math.sin(p.yaw-last.yaw),Math.cos(p.yaw-last.yaw))
    p.yaw=last.yaw+clamp(turn,-dt*5.2,dt*5.2)
    const displacement=Math.hypot(p.x-last.x,p.z-last.z)
    const ease=Math.min(1-Math.exp(-dt*12),3.15*dt/Math.max(.001,displacement))
    const x=last.x+(p.x-last.x)*ease,z=last.z+(p.z-last.z)*ease
    if(free(x,z)){p.x=x;p.z=z}
  }
  function yieldTo(p,other,gap,share){
    const dx=p.x-other.x,dz=p.z-other.z,d=Math.hypot(dx,dz)
    if(d>=gap)return
    const angle=d<1e-6?p.yaw+Math.PI/2:Math.atan2(dx,dz)
    const away=d+(gap-d)*share
    for(const offset of [0,.31,-.31,.68,-.68,1.1,-1.1,1.57,-1.57,Math.PI]){
      const x=other.x+away*Math.sin(angle+offset),z=other.z+away*Math.cos(angle+offset)
      if(free(x,z)){p.x=x;p.z=z;break}
    }
  }
  for(let step=0;step<6;step++){
    for(let i=1;i<poses.length;i++)for(let j=0;j<i;j++){
      const gap=j>=2?.818:.702
      yieldTo(poses[i],poses[j],gap,.5)
      yieldTo(poses[j],poses[i],gap,1)
    }
    if(player)for(const p of poses)yieldTo(p,closestRider(player,p.x,p.z),bicycle?.69:.615,1)
  }
  // Against a wall the last correction can push a walker back into a
  // neighbour or along the bicycle axis. Only search for a clear foothold
  // in that case. Check the entire frame again at the proposed position.
  if(bicycle)for(const p of poses){
    const clears=(x,z,gap=.66)=>{
      const q=closestRider(player,x,z)
      return (x-q.x)**2+(z-q.z)**2>=.68**2&&
        poses.every(a=>a===p||(x-a.x)**2+(z-a.z)**2>=gap**2)&&free(x,z)
    }
    if(clears(p.x,p.z))continue
    search:for(let step=1;step<=36;step++)for(let j=0;j<32;j++){
      const a=p.yaw+tau*j/32
      const x=p.x+.044*step*Math.sin(a),z=p.z+.044*step*Math.cos(a)
      if(clears(x,z,.625)){p.x=x;p.z=z;break search}
    }
  }
  return poses
}

// Warm lantern pools at the old crossings and cooler light from the station
// canopies. Elliptical falloff uses the shared day/night lamp uniform.
function spillLight(uniforms){
  const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const create=tint=>new T.ShaderMaterial({
    uniforms:{lamps:uniforms.lamps,tint:{value:tint}},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float lamps;uniform vec3 tint;varying vec2 v;
      void main(){
        float falloff=max(0.,1.-dot(v,v));
        gl_FragColor=vec4(tint,.117*lamps*falloff*falloff);
      }`
  })
  const material=create(V(1,.426,.108)),cool=create(V(.23,.64,1))
  return (root,x,z,width,depth,blue=false)=>{
    const pool=new T.Mesh(plane,blue?cool:material)
    pool.scale.set(width,1,depth)
    pool.position.set(x,1.883,z)
    root.add(pool)
  }
}
export function streetscape(scene,lit,obstacles,uniforms,glaze){
  const spill=spillLight(uniforms),glass=displayGlass(uniforms)
  const zones=[],crowds=[],clocks=[],workers=[],bells=[]
  const lamp=new T.PointLight(0xffb867,0,8,1.65)
  scene.add(lamp)
  function zone(name,point,radius){
    const root=group(scene,name)
    zones.push({root,point,radius});return root
  }
  for(const [i,d] of districts.entries()){
    const [x,z]=d.point
    const root=zone(d.name,d.point,115)
    for(const plot of shopPlots(d)){
      shop(root,glaze,d,plot,glass,uniforms.clock,clocks,workers,bells)
      spill(root,plot.x-plot.side*1.28,plot.z,4.03,5.71,d.id==='optics')
    }
    const close=zone(d.name+' · 近景',d.point,26)
    const b=new Batch(close,'街巷 · 悬灯和路牌')
    streetEmblem(b,d)
    laneSign(b,d,board)
    bells.push({x,z,ring:laneTheatre(close,lit,d)})
    cornerVignette(b,d,i)
    for(const k of [-1,1]){
      const at=u=>V(x+u,6.34+.032*u*u,z+k*4.12)
      for(let j=-5;j<5;j++){
        b.beam(at(j),at(j+1),.022,ash)
        if(j%2===0){
          if(k>0&&j===0)continue
          const p=at(k>0&&Math.abs(j)===2?j*1.21:j)
          if(d.id==='optics')b.box(p.x,p.y-.28,p.z,.075,.58,.076,0x7eceff,2.7)
          else lantern(b,p.x,p.y-.42,p.z)
        }
      }
    }
    for(const u of [-2.75,2.75])for(let j=0;j<18;j++)b.box(x+u,1.886,z+j-8.5,.083,.022,.8,bronze,.16)
    // Brass-edged storm grates and paving joints break up the long
    // uninterrupted curbs. Both sit flush inside the existing pavement.
    for(const side of [-1,1])for(const offset of [-5.7,2.9]){
      const u=x+side*2.49,v=z+offset
      b.box(u,1.87,v,.315,.017,.79,ash)
      for(let j=-5;j<=5;j++)b.box(u,1.881,v+.067*j,.308,.008,.022,0x77817c,.08)
      for(const s of [-1,1])b.box(u+s*.151,1.881,v,.023,.009,.79,bronze,.09)
    }
    // Corner furniture gives the narrow lanes a readable human scale.
    for(const s of [-1,1]){
      const px=x+s*4.25,pz=z+7.2
      b.cyl(px,1.99,pz,.23,.18,.13,12,0xb88954,.12)
      b.cyl(px,2.12,pz,.04,.045,.43,10,ash)
      b.box(px,1.87,pz+s*.58,.72,.045,.06,bronze,.16)
      for(const q of [-.26,.26])b.cyl(px+q,1.73,pz+s*.58,.022,.022,.31,8,ash)
    }
    for(const s of [-1,1]){
      const px=x+s*5.32,pz=z-7.18
      b.cyl(px,2.08,pz,.16,.13,.34,12,ash)
      b.cyl(px,2.3,pz,.19,.19,.06,12,d.id==='optics'?0x58ddf4:0xffc675,d.id==='optics'?2.3:1.2)
    }
    b.finish(lit)
    board(close,d.name,x,5.16,z-4.12,3.37,.81,paints[i%4])
    board(close,d.name,x,5.16,z-4.14,3.37,.81,paints[i%4],Math.PI)
    const rack=bikeRacks[i].point
    for(const u of [-.27,.27])bicycle(close,lit).position.set(rack[0]+u,1.86,rack[1])
    const residents=[]
    crowds.push({root:close,x,z,residents})
    for(let j=0;j<4;j++){
      const walker=person(close,lit,i+j+1,false,j<2)
      walker.g.scale.setScalar(.925+.035*(j%3))
      residents.push({...walker,offset:i*4.1+(j<2?0:j*5.9)})
    }
  }
  const vendors=foodStalls.map((item,i)=>{
    const root=zone(item.name,item.point,56)
    spill(root,item.point[0]-1.54,item.point[1],5,4.1)
    return {root,item,...counter(root,lit,item,i)}
  })
  for(const item of stops){
    const root=zone(item.name,item.point,62)
    station(root,lit,item)
    spill(root,...item.point,4.68,4.68,item.kind==='metro')
  }
  for(const {root} of zones)mainViewOnly(root)
  const lamps=new Batch(scene,'行道灯 · 东湖至光谷')
  for(let j=0;j<11;j++){
    const z=-4+j*7.3
    for(const x of [335.74,340.26]){
      lamps.box(x,3.22,z,.085,2.77,.085,ash)
      lamps.box(x,4.73,z,.27,.42,.27,glow,2.65)
      lamps.box(x,4.98,z,.34,.063,.34,ash)
      obstacles.add(x,z,.18,.18,5)
    }
  }
  lamps.finish(lit)
  return (camera,player,now,hour,exploring,state=null,rider=null)=>{
    const eye=camera.position
    for(const update of clocks)update(hour)
    for(const {x,z,ring} of bells)if((eye.x-x)**2+(eye.z-z)**2<43**2)ring(now,hour,state)
    for(const {x,z,update,name} of workers){
      const selected=state?.phase==='craft'&&state.item.name===name
      update(now,(eye.x-x)**2+(eye.y-3.2)**2+(eye.z-z)**2<41**2,selected?state.stroke?.position:null)
    }
    for(const {root,point:[x,z],radius} of zones){
      root.visible=(eye.x-x)**2+(eye.z-z)**2+eye.y**2<radius**2
    }
    let best=225
    for(const {root,item,steam,vendor,serving,vapour,pot,topping,brush,showPayment} of vendors){
      if(!root.visible)continue
      const active=state?.item===item&&(state.phase==='order'||state.phase==='served')
      if(steam){
        steam.material.uniforms.time.value=now
        const servedHeat=state?.phase==='served'?Math.max(.42,1-state.age*.16):1
        steam.material.uniforms.heat.value=active?servedHeat:.86
      }
      const served=active&&state.phase==='served'
      topping.visible=!!(active&&state.extra&&!(state.garnishAge<0))
      season(topping,item.id,topping.visible&&!served?state.garnishAge:null)
      const stir=active&&state.stirring?Math.sin(state.stirAge*2*Math.PI/stirDuration):0
      let left=null
      if(brush){
        const age=active&&state.glazed?(served?brushDuration:state.brushAge):null
        const brushing=brush(age,topping.visible)
        if(!served&&brushing.weight>0)left=brushing
        serving.userData.glaze(age)
      }
      if(vapour){
        vapour.visible=active
        vapour.material.uniforms.time.value=now
        vapour.material.uniforms.heat.value=.64*Math.max(.18,1-.058*(active?state.age:0))
        // Billboard around the upright axis only. At steep viewing
        // angles it still rises from the rim, without crossing the bowl.
        vapour.rotation.y=Math.atan2(eye.z-item.point[1],item.point[0]-eye.x-serving.position.z)
        if(pot){
          const age=active&&state.topped?(served?teaDuration:state.teaAge):null
          const tea=teaPose(age)
          pot(tea)
          serving.userData.tea(tea,age)
          vapour.material.uniforms.heat.value=.16+.56*tea.fill
          if(!served&&tea.weight>0)left=tea
        }else if(serving.userData.dip){
          left=serving.userData.dip(active&&state.dipped?(served?dipDuration:state.dipAge):null,active&&state.repeated)
          serving.userData.broth(now,left.weight?left.contact:0,left.wave)
        }
      }
      if(serving.userData.stir){
        const age=active&&state.mixed?(served?stirDuration:state.stirAge):null
        topping.rotation.y=serving.userData.stir(age,active&&state.repeated)
      }
      const pose=exchangePose(item.id,served?state.age:0)
      if(active)serving.userData.fill?.(0,0,now)
      showPayment(active&&!state.closeDish,served,pose)
      vendor.g.rotation.y=(.052*Math.sin(now*.93)+stir*.067)*(1-pose.slide)
      vendor.g.position.y=.006*Math.sin(now*2.3+item.point[0]*.03)
      serving.position.set(0,pose.y,pose.z)
      const grip=left?{left}:active&&state.stirring?{
        sticks:serving.getObjectByName('拌面 · 竹筷'),
        weight:T.MathUtils.smoothstep(Math.min(state.stirAge,stirDuration-state.stirAge),0,.16)
      }:null
      vendor.gesture(pose.slide,stir,serving,item.id,now,grip)
      const [x,z]=item.point,dist=(x-player.x)**2+(z-player.z)**2
      if(dist<best){best=dist;lamp.position.set(x-1.32,4.05,z+.21)}
    }
    let tint=0xffb867
    for(const stop of stops){
      const [x,z]=stop.point,dist=(x-player.x)**2+(z-player.z)**2
      if(dist>=best)continue
      best=dist
      lamp.position.set(x,4.26,z)
      tint=stop.kind==='metro'?0x98d6ff:0xffdaa4
    }
    // Bring the nearby practical light under the lintel for a close-up.
    if(state?.phase==='craft'){
      const {point:[x,z],side}=state.item
      lamp.position.set(x-side*.19,4.079,z+side*.131)
      tint=0xffdfb3
      best=0
    }
    lamp.color.set(tint)
    lamp.intensity=state?.phase==='craft'?2.87:(exploring||state?.traveling)&&best<225?(4.6+uniforms.lamps.value*4.9)*(1-clamp((best-70)/155,0,1)):0
    // Exclude the unlit point source from the skyline and river shaders.
    lamp.visible=lamp.intensity>0
    for(const crowd of crowds){
      const {root,x,z,residents}=crowd
      const closeUp=state?.phase==='order'||state?.phase==='served'
      if(!root.visible||closeUp){
        crowd.previous=null
        if(closeUp)for(const {g} of residents)g.visible=false
        continue
      }
      const passer=exploring?rider??player:null
      const poses=residents.map(({offset},j)=>pedestrian(x,z,j,now+offset,passer,obstacles))
      passing(poses,x,passer,obstacles)
      crowd.previous=followCrowd(poses,crowd.previous,now-crowd.last,passer,obstacles)
      crowd.last=now
      residents.forEach(({g,stride},j)=>{
        g.visible=j<2||hour>=6&&hour<22
        if(!g.visible)return
        const pose=poses[j]
        g.position.set(pose.x,1.875,pose.z)
        g.rotation.y=pose.yaw
        stride(pose)
      })
    }
  }
}
