import {screenView,gateView,glance,routeDisplay,thresholdLights,fareDisplay} from './ride-view.js'
import * as T from 'three'
import {Batch,V,clamp,tau,movingGroup} from './build.js'
import {byId} from './streets.js'
import {board} from './streetscape.js'
import {passenger,transfer} from './passenger.js'
import {approachEnd,distanceFraction,passage} from './passage.js'
import {platformFlow} from './platform.js'
import {gangway as ramp,gangwayAngle,landing,plankGrip,plankShoe,plankAxis} from './gangway.js'
import {crossing} from './suspension.js'

function route(points){
  const path=new T.CurvePath()
  let start=V(...points[0])
  for(const point of points.slice(1)){
    const end=V(...point.slice(-3))
    path.add(point.length===6?new T.QuadraticBezierCurve3(start,V(...point.slice(0,3)),end):new T.LineCurve3(start,end))
    start=end
  }
  return path
}
const deck=crossing.deck+.1
const tracks={
  '521 路':route([[116,1.54,80],[317,1.54,80]]),
  '401 路':route([[-140,1.54,68],[-140,1.54,98],[-140,1.54,113.46,-124,1.54,113.46],
    [-99,1.55,113.46],[-68,deck,113.46],[90,deck,113.46],[121,1.55,113.46],
    [132,1.54,113.46,132,1.54,102],[132,1.54,88]]),
  '江汉航线':route([[40.5,.02,46],[34,.02,46],[-12,.02,46,-12,.02,20],[-12,.02,-24],[-12,.02,-110,-26,.02,-110],[-31.5,.02,-110]])
}
const ease=t=>t*t*(3-2*t)
export function sampleRoute(stop,progress){
  const u=distanceFraction(stop,progress)
  if(stop.kind==='metro'){
    const dest=byId.get(stop.destinationId)
    const start=V(stop.point[0],-9,stop.point[1]),end=V(dest.point[0],-9,dest.point[1])
    const forward=end.clone().sub(start).normalize()
    return {position:start.lerp(end,u),forward}
  }
  const path=tracks[stop.line],p=stop.reverse?1-u:u
  // The axle span smooths the bus pitch over ramp joints. A straight
  // section longer than the chase arm brackets the ferry's bridge crossing.
  const halfSpan=(stop.kind==='bus'?2.41:3.2)/path.getLength()
  const front=path.getPoint(Math.min(1,p+halfSpan)),rear=path.getPoint(Math.max(0,p-halfSpan))
  const position=path.getPoint(p),forward=front.clone().sub(rear).normalize()
  let steering=0
  if(stop.kind==='bus'){
    position.y=(front.y+rear.y)*.5
    // The heading change across the wheelbase gives the steering angle.
    // Ignore the vertical component on the approaches to the bridge.
    const a=path.getTangent(Math.max(0,p-halfSpan)),b=path.getTangent(Math.min(1,p+halfSpan))
    steering=(stop.reverse?-1:1)*Math.atan2(a.z*b.x-a.x*b.z,a.x*b.x+a.z*b.z)
  }
  return {position,forward:forward.multiplyScalar(stop.reverse?-1:1),steering}
}
function road(scene,lit){
  const b=new Batch(scene,'沿街公交专道')
  for(const key of ['401 路','521 路']){
    const path=tracks[key],count=Math.ceil(path.getLength()/2)
    for(let i=0;i<count;i++){
      const p=path.getPoint(i/count),q=path.getPoint((i+1)/count)
      if(key==='401 路'&&p.x>-99&&p.x<121)continue
      const a=q.clone().sub(p).normalize(),right=V(-a.z,0,a.x)
      b.beam(p.clone().addScaledVector(a,-.36).add(V(0,-.2,0)),q.clone().addScaledVector(a,.36).add(V(0,-.2,0)),5.2,0x394149,0,.39)
      for(const s of [-1,1]){
        const k=p.clone().addScaledVector(right,s*2.25)
        b.beam(k,q.clone().addScaledVector(right,s*2.25),.085,0xf0d297,.48,.03)
        if(s===1&&i%6===3){
          const u=p.clone().addScaledVector(right,s*2.54)
          b.cyl(u.x,3,u.z,.047,.073,3.2,8,0x40474d)
          b.box(u.x,4.65,u.z,.26,.125,.41,0xffe1a5,2.51)
        }
      }
    }
  }
  for(const key of ['401 路','521 路'])for(const end of [0,1]){
    const route=tracks[key],p=route.getPoint(end),axis=route.getTangent(end)
    const start=p.clone().add(V(0,-.205,0))
    b.beam(start,start.clone().addScaledVector(axis,end?12:-12),5.2,0x394149,0,.39)
    const curb=V(axis.z,0,-axis.x)
    const pad=p.clone().addScaledVector(curb,1.84)
    pad.y=1.68
    b.beam(pad.clone().addScaledVector(axis,-3),pad.clone().addScaledVector(axis,3),1.2,0x948f83,0,.36)
    for(let j=-5;j<=5;j++){
      const mark=pad.clone().addScaledVector(axis,j*.53).addScaledVector(curb,-.46)
      b.box(mark.x,1.875,mark.z,.113,.029,.39,0xf4c454,.52,Math.atan2(axis.x,axis.z))
    }
  }
  b.finish(lit,64)
}

const black=0x132438,ivory=0xe6e4cc,trim=0x194957,glow=0xffc675
// A single set of tinted panes per vehicle. The moving reflection is
// evaluated on real window openings so the interior remains visible.
function windows(parent,name,sky,indoor=false){
  const panes=new Batch(parent,name)
  return {
    panel(x,y,z,w,h,side=false){
      const point=(u,v)=>V(x+(side?0:u),y+v,z+(side?u:0))
      panes.face(point(-w/2,-h/2),point(w/2,-h/2),point(w/2,h/2),point(-w/2,h/2),0xffffff)
    },
    finish(){
      const material=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
        uniforms:{cabin:{value:indoor?1:0},night:sky?.night??{value:0},dusk:sky?.dusk??{value:0},
          sunDirection:sky?.sunDirection??{value:V(0,1,0)}},
        vertexShader:`varying vec3 world,n,local;
          void main(){local=position;world=(modelMatrix*vec4(position,1.)).xyz;
            n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
        fragmentShader:`varying vec3 world,n,local;uniform float cabin,night,dusk;uniform vec3 sunDirection;
          void main(){
            vec3 view=normalize(cameraPosition-world);
            vec3 normal=normalize(n);
            vec3 reflected=reflect(-view,normal);
            float rim=pow(1.-min(1.,abs(dot(view,normal))),3.);
            float band=local.y+.26*local.z+.41*local.x+.14*view.z;
            float gleam=smoothstep(.87,1.,sin(band*6.1))*.23;
            float city=smoothstep(.35,.45,sin(floor((world.x+world.z)*1.84)*2.37)+view.y);
            vec3 tint=mix(vec3(.024,.103,.149),vec3(.35,.54,.67),.34*city+.37*rim);
            vec3 horizon=mix(vec3(.24,.41,.62),vec3(.61,.26,.094),dusk);
            float glint=pow(max(dot(reflected,sunDirection),0.),44.);
            vec3 sky=horizon*(.28+.58*smoothstep(-.15,.29,reflected.y))+glint*vec3(1.,.7,.32);
            vec3 outside=mix(mix(tint,sky,.69),vec3(.016,.053,.109)+city*vec3(.146,.071,.016),night);
            float light=mix(.98-.56*night,.68,cabin);
            gl_FragColor=vec4(mix(outside,tint,cabin)+gleam*vec3(.54,.77,.88)*light,
              (.21+.39*rim+gleam)*mix(1.,.59,cabin));
          }`
      })
      const group=panes.finish(material)
      group.children[0].castShadow=false
    }
  }
}

// On a step, plant the shoe on the highest of the surfaces under its
// four corners. Keep both doorways symmetric when reversing the line.
const treadEdge=1.425
export function busShoe(z,yaw,x){
  const inner=Math.abs(x+.038*Math.sin(yaw))-.1175*Math.abs(Math.sin(yaw))-.0715*Math.abs(Math.cos(yaw))
  const height=.058+(inner<treadEdge?.4155:.32)
  // A swinging foot must rise before the leading edge reaches the step.
  // Keep the exact upper / lower contact height for the planted foot.
  const clearance=.0955*(1-T.MathUtils.smoothstep(inner,treadEdge,treadEdge+.19))
  return {height,pitch:0,swingHeight:.378+clearance}
}

// One signal per doorway. Keep it mounted on the vehicle, not the moving
// door leaves. Red stays lit until the final centimetres of travel clear.
function doorway(parent,name,points,size){
  const housing=new Batch(parent,name+' · 灯框')
  const lamps=new Batch(parent,name+' · 通行灯')
  for(const [x,y,z] of points){
    housing.box(x,y,z,size[0]+.012,size[1]+.04,size[2]+.012,black)
    lamps.box(x,y,z,size[0]+.02,size[1],size[2]+.02,0xffffff)
  }
  const frame=housing.finish(new T.MeshBasicMaterial({vertexColors:true}))
  const material=new T.MeshBasicMaterial()
  const light=lamps.finish(material)
  for(const group of [frame,light])group.children[0].castShadow=false
  return (motion,side=1,end=1)=>{
    frame.scale.x=light.scale.x=side
    frame.scale.z=light.scale.z=end
    material.color.setHex(motion.clear?0x2bff98:motion.doors>0?0xffb235:0xd43f28)
      .multiplyScalar(motion.clear?2.45:motion.doors>0?2:.55)
  }
}

function bus(scene,lit,sky){
  const wheels=[]
  const b=new Batch(scene,'公交 · 低地板客车')
  const glass=windows(b.group,'公交 · 车窗',sky)
  // The centre bay is open from floor to header on both sides. Leave the
  // opposite pair of doors locked when stopping at an island platform.
  b.box(0,.347,0,2.21,.137,7.6,0x414754)
  b.box(0,2.88,0,2.29,.2,7.72,ivory,.12)
  b.box(0,3.03,-.53,1.79,.21,3.17,0xa9b4b4)
  for(const s of [-1,1]){
    b.box(s*1.07,2.65,0,.125,.33,7.62,ivory,.13)
    b.box(s*1.075,.4035,0,.113,.024,1.42,0xffc244,.94)
    for(const end of [-1,1]){
      b.box(s*1.07,.915,end*2.252,.116,1.06,3.08,ivory,.13)
      b.box(s*1.084,.757,end*2.252,.117,.59,3.08,0xd95421,.22)
      b.box(s*1.094,1.07,end*2.252,.114,.075,3.08,trim,.4)
      for(const y of [1.467,2.48])b.box(s*1.074,y,end*2.252,.116,.081,3.08,black)
      for(let i=0;i<4;i++)b.box(s*1.074,1.994,end*(.726+i*1.011),.117,1.063,.078,black)
      for(let i=0;i<3;i++){
        const z=end*(1.234+i*1.012)
        glass.panel(s*1.109,1.993,z,.954,1.018,true)
        b.box(s*1.153,2.23,z,.021,.028,.921,black)
        b.box(s*1.153,1.545,z,.021,.026,.921,0x85baca,.53)
      }
      b.box(s*.697,.906,end*1.36,.59,.12,.54,trim,.27)
      b.box(s*.697,1.28,end*1.61,.59,.75,.11,trim,.16)
      // Upholstery piping and a pale grab handle on the seat back.
      b.box(s*.697,1.612,end*1.61,.573,.078,.119,0x448789,.28)
      for(const dx of [-.151,.151])b.box(s*.697+dx,1.696,end*1.61,.028,.11,.032,glow,.45)
      b.box(s*.697,1.753,end*1.61,.331,.028,.032,glow,.45)
      b.cyl(s*.896,1.477,end*.753,.035,.035,2.07,8,0xe8a931,.47)
      b.box(s*1.076,1.45,end*.712,.112,2.15,.06,black)
      const z=end*2.41
      const wheel=new Batch(b.group,'公交 · 轮毂')
      const point=(n,r)=>V(0,r*Math.cos(n*tau/20),r*Math.sin(n*tau/20))
      for(let j=0;j<20;j++){
        wheel.beam(point(j,.354),point(j+1,.354),.148,0x161d27,0,.149)
        wheel.face(point(j,.294),point(j+1,.294),V(),null,j%4?0x76808b:0x3b444d)
        if(j%4===1)wheel.box(.036*s,point(j,.169).y,point(j,.169).z,.077,.042,.042,ivory,.19)
      }
      const rim=wheel.finish(lit)
      rim.position.set(s*1.15,.428,z)
      wheels.push(rim)
    }
    b.box(0,.887,s*3.805,2.22,1.013,.137,0xda5e25,.23)
    b.box(0,2.629,s*3.805,2.22,.373,.13,black)
    for(const x of [-1.05,1.05])b.box(x,1.924,s*3.805,.154,1.081,.13,black)
    glass.panel(0,1.922,s*3.862,1.997,1.068)
    for(const x of [-.89,.09])b.beam(V(x,1.435,s*3.901),V(x+.652,1.527,s*3.901),.03,black)
    b.box(0,2.01,s*3.901,.054,.87,.026,black)
    for(const u of [-.89,.89])b.box(u,.77,s*3.89,.36,.23,.09,s===1?0xffefa7:0xef2f1c,4.3)
    b.box(s*1.26,2.38,3.57,.22,.39,.13,black)
    b.box(s*1.135,2.591,3.57,.36,.056,.066,black)
    b.box(s*.74,2.738,0,.088,.043,6.97,0xfff3ce,2.42)
  }
  b.box(0,.61,-3.9,.54,.18,.054,0xffb249,.85)
  b.box(0,1.12,-3.894,1.83,.18,.073,ivory,.18)
  const root=movingGroup(b.finish(lit))
  glass.finish()
  const dash=new Batch(root,'仪表台与扶手')
  dash.box(0,1.13,3.518,2.06,.45,.463,trim)
  dash.box(-.55,1.415,3.45,.614,.154,.241,black)
  for(let i=0;i<4;i++)dash.box(-.76+i*.115,1.448,3.317,.076,.038,.012,0x9adaf2,1.94)
  dash.box(-.56,.936,2.864,.57,.143,.49,trim)
  dash.box(-.56,1.249,2.61,.57,.694,.11,trim)
  for(const s of [-1,1]){
    dash.box(.66*s,2.424,0,.045,.045,6.32,glow,.5)
    for(const z of [-2.76,-2.11,1.96])dash.box(.66*s,2.308,z,.032,.231,.066,trim)
    dash.box(s*.672,.917,-2.582,.564,.127,.521,trim,.28)
    dash.box(s*.672,1.263,-2.833,.564,.747,.127,trim,.16)
  }
  // The driver, wheel and fare reader stay attached to the vehicle,
  // including on the sloping approaches to the bridge.
  const hub=V(-.56,1.356,3.232),axis=V(0,1,1).normalize()
  const steeringWheel=new Batch(root,'方向盘')
  const wheel=i=>V(.197*Math.cos(i*tau/20),.14*Math.sin(i*tau/20),-.14*Math.sin(i*tau/20))
  for(let i=0;i<20;i++){
    steeringWheel.beam(wheel(i),wheel(i+1),.033,i===4?glow:black)
    if(i%5===0)steeringWheel.beam(wheel(i),V(),.027,black)
  }
  const steeringNode=steeringWheel.finish(lit)
  steeringNode.position.copy(hub)
  dash.beam(hub,V(-.56,1.205,3.46),.083,black)
  for(const side of [-1,1]){
    dash.box(side*.896,1.466,-.753,.201,.296,.136,0x1e5665,.22)
    dash.box(side*.896,1.51,-.677,.143,.108,.026,0x8bfff4,1.56)
    for(let j=-1;j<2;j++)dash.box(side*.896+j*.039,1.407,-.677,.021,.019,.023,glow,.7)
  }
  dash.finish(lit)
  const driver=passenger(root,lit,0x295880)
  driver.root.name='公交司机'
  const grip=side=>wheel(side>0?1:9).applyQuaternion(steeringNode.quaternion).add(hub)
  const seated=[passenger(root,lit,0x7b4731,false,'satchel'),passenger(root,lit,0x34756d,false,'book')]
  seated[0].pose(.672,.417,-2.582,0)
  seated[1].pose(-.672,.417,-1.342,0)
  const brake=new Batch(root,'公交 · 高位制动灯')
  brake.box(0,2.836,-3.891,1.02,.066,.037,0xe91d13)
  for(const s of [-1,1])brake.box(s*.89,1.083,-3.943,.336,.083,.032,0xe91d13)
  const brakeLight=new T.MeshBasicMaterial()
  brake.finish(brakeLight).children[0].castShadow=false
  const signal=doorway(root,'公交',[[1.182,2.584,0]],[.04,.089,.432])
  const doors=[]
  for(const side of [-1,1])for(const leaf of [-1,1]){
    const panel=new Batch(root,'公交车门')
    panel.box(side*1.163,.766,0,.059,.677,.715,black,.12)
    panel.box(side*1.163,2.44,0,.059,.112,.715,black)
    for(const z of [-.32,.32])panel.box(side*1.163,1.747,z,.059,1.306,.075,black)
    const pane=windows(panel.group,'公交 · 门窗',sky)
    pane.panel(side*1.167,1.747,0,.59,1.33,true)
    pane.finish()
    panel.box(side*1.199,.824,0,.021,.295,.566,0x425662,.19)
    panel.box(side*1.218,1.28,-leaf*.308,.021,.81,.032,glow,.71)
    doors.push({node:panel.finish(lit),side,leaf})
  }
  const step=new Batch(root,'公交 · 伸缩踏板')
  step.box(0,.387,0,.41,.057,1.31,0x657379)
  for(let i=-3;i<=3;i++)step.box(0,.4155,i*.17,.381,.002,.054,0xfbc94e,.74)
  const tread=step.finish(lit)
  const arrows=thresholdLights(tread,'bus')
  const lamps=new Batch(root,'公交 · 门边提示')
  for(const s of [-1,1])lamps.box(1.178,2.578,s*.533,.032,.066,.249,0xffab3e,3)
  const doorLight=lamps.finish(lit)
  const display=routeDisplay(root,board,'bus')
  const validate=fareDisplay(root,board,'bus')
  const directions=new Map()
  const signs=['401 路','521 路'].map(line=>[-1,1].map(s=>board(root,line,0,2.611,s*3.914,1.38,.351,'#191e1f',s<0?Math.PI:0,'#ffb44a')))
  const rider=passenger(root,lit,undefined,true)
  return {root,update(state,motion,side,approach,steering){
    const {item}=state
    display(item,motion,state)
    validate(item,motion,side)
    signal(motion,side)
    arrows(motion,side)
    const braking=motion.end&&motion.speed<1||motion.move===0
    brakeLight.color.setRGB(braking?3.2:.18,.018,.008)
    doorLight.scale.x=side
    doorLight.visible=motion.doors>.01&&motion.doors<.99
    tread.position.x=side*(.85+(treadEdge-.205-.85)*motion.doors)
    tread.visible=motion.doors>.01
    const distance=motion.move*tracks[item.line].getLength()-approach
    for(const wheel of wheels)wheel.rotation.set(distance/.428,wheel.position.z>0?steering:0,0,'YXZ')
    steeringNode.quaternion.setFromAxisAngle(axis,clamp(steering*2,-.85,.85))
    driver.pose(-.56,.423,2.869,0,1,0,null,null,null,grip)
    if(!directions.has(item.id)){
      const label=item.line+' · '+item.destinationName.replace(/站$/,'')
      directions.set(item.id,[-1,1].map(s=>board(root,label,s*1.156,2.638,2.23,2.87,.258,'#142326',s*Math.PI/2,'#ffc46c')))
    }
    for(const [id,pair] of directions)for(const sign of pair)sign.visible=id===item.id
    signs.forEach((pair,i)=>pair.forEach(p=>p.visible=item.line===(i?'521 路':'401 路')))
    for(const d of doors){
      const open=side===d.side?motion.doors:0
      d.node.position.set(d.side*.06*open,0,d.leaf*(.356+.72*open))
    }
    transfer(rider,motion,[[2.14*side,.32,approach],[1.25*side,.4,0],[.515*side,.417,0],[.413*side,.417,.89],[.595*side,.417,1.192]],Math.PI,
      ()=>V(side*.896,1.65,.753),busShoe)
    for(const actor of seated)actor.sway(
      -.089*motion.lean,
      -steering*motion.speed*.23)
    // The load returns to zero before the hand reaches the rail.
    rider.sway(-.089*motion.lean,-steering*motion.speed*.23)
  }}
}
function ferry(scene,lit,sky){
  const b=new Batch(scene,'江城号 · 双层轮渡')
  const hull=(y,w,d)=>[V(-w,y,d),V(w,y,d),V(w,y,-d),V(-w,y,-d)]
  b.prism(hull(-.38,1.62,3.77),hull(.86,2.21,4.51),0x8c2e21,.38)
  b.box(0,.91,0,4.5,.15,9.1,ivory)
  const glass=windows(b.group,'轮渡 · 客舱玻璃',sky)
  for(const y of [1.233,2.586])b.box(0,y,0,2.68,.522,6.29,ivory,.17)
  for(const z of [-3.094,3.094])b.box(0,1.91,z,2.68,1.92,.095,ivory,.17)
  for(const z of [-2.27,-1.14,0,1.14,2.27]){
    b.box(0,1.392,z,2.14,.12,.42,trim,.18)
    b.box(0,1.612,z-.2,2.14,.49,.076,trim,.34)
    b.box(0,2.294,z,1.98,.049,.096,0xffce7d,2.15)
  }
  b.box(0,2.92,-.43,4.04,.19,7.41,trim,.45)
  b.box(0,3.51,1.45,2.86,1.15,2.17,ivory,.28)
  b.box(0,4.17,1.45,3.16,.13,2.46,0xc7482c,.56)
  b.box(0,3.64,2.55,2.55,.72,.06,0x365968,.49)
  b.cyl(0,3.83,-1.49,.31,.36,1.63,16,trim)
  b.cyl(0,4.52,-1.49,.35,.36,.22,16,0xea5c33,.64)
  for(const s of [-1,1]){
    b.box(s*2.16,.74,0,.18,.11,9.05,0xffda8e,2.54)
    for(let j=-4;j<=4;j++){
      const z=j*.696
      glass.panel(s*1.324,1.91,z,.65,.84,true)
      b.box(s*1.324,1.91,z+.343,.075,.85,.084,ivory,.28)
      b.box(s*1.324,1.514,z,.077,.045,.69,0xffc877,1.15)
    }
    b.box(s*1.324,1.91,-3.076,.075,.85,.139,ivory,.28)
    for(const z of [-3.086,3.086]){
      const at=i=>V(s*2.16,1.496+.315*Math.cos(i*tau/24),z+.315*Math.sin(i*tau/24))
      for(let i=0;i<24;i++)b.beam(at(i),at(i+1),.088,i%6<2?ivory:0xe74921,.33)
    }
    for(let j=0;j<=17;j++)b.box(s*2.12,1.46,j*.509-4.32,.043,.97,.036,ivory,.67)
    for(const y of [1.37,1.94])b.box(s*2.12,y,0,.056,.043,8.71,ivory,1.13)
    for(const z of [-3.76,2.6])b.cyl(s*2.04,1.91,z,.038,.04,1.84,8,ivory)
    b.box(s*1.458,3.56,1.46,.056,.67,1.7,0x4e7989,.49)
    b.box(s*1.44,4.12,2.41,.2,.15,.17,s===1?0xe1311f:0x4bc66a,3)
    for(const x of [-1.51,1.51])b.box(x,1.62,s*4.42,1.21,.065,.065,ivory,1.8)
    b.box(s*1.62,1.473,0,.48,.122,1.53,0x986344,.16)
    b.box(s*1.49,1.22,0,.08,.51,1.46,trim,.12)
    for(let j=-2;j<=2;j++)b.box(s*(1.62+j*.094),1.54,0,.085,.012,1.515,j%2?0xb37847:0xb58751,.21)
  }
  // Fender tyres and their suspension ropes protect the painted hull.
  for(const s of [-1,1])for(const z of [-2.11,0,2.11]){
    const at=i=>V(s*2.242,.641+.252*Math.cos(i*tau/16),z+.252*Math.sin(i*tau/16))
    for(let j=0;j<16;j++)b.beam(at(j),at(j+1),.108,black)
    b.beam(at(0),V(s*2.12,1.359,z),.032,ivory)
  }
  const root=movingGroup(b.finish(lit))
  glass.finish()
  board(root,'武汉轮渡',0,1.86,-3.16,2.6,.66,'#133852',Math.PI,'#fcdfbb')
  const display=routeDisplay(root,board,'ferry')
  const validate=fareDisplay(root,board,'ferry')
  const wake=new T.Mesh(new T.PlaneGeometry(11,17).rotateX(-Math.PI/2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0},speed:{value:0},acceleration:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float time,speed,acceleration;varying vec2 v;
    void main(){
      float x=abs(v.x-.5)*2.,t=v.y,ripple=sin(t*82.-time*6.+x*31.)*.04;
      float bow=exp(-13.*abs(x-.27-t*.71+ripple));
      float froth=bow*(.86+.14*abs(acceleration))+.43*exp(-x*4.);
      float a=froth*speed*pow(1.-t,1.6)*(.61+.39*sin(152.*t-12.*time+x*43.));
      gl_FragColor=vec4(.79,.92,1.,a);
    }`
  }))
  wake.position.set(0,.11,-12);root.add(wake)
  // The bow wave starts at the waterline and spreads out along the hull.
  const wash=new T.Mesh(new T.PlaneGeometry(7.8,9).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:wake.material.uniforms,transparent:true,depthWrite:false,
    vertexShader:wake.material.vertexShader,
    fragmentShader:`varying vec2 v;uniform float speed,time,acceleration;
      void main(){
        // The bow is local +Z, i.e. v.y = 0 on the rotated plane.
        float t=v.y;
        float edge=abs(v.x-.5)*2.-.425-.46*t;
        float chop=sin(47.*t-6.*time+8.*edge)*.024+sin(t*133.-time*3.)*.015;
        float crest=exp(-abs(edge+chop)*24.);
        float spray=.37*exp(-abs(edge+.076-chop)*11.);
        float foam=(crest+spray*(.82+.18*abs(acceleration)))*smoothstep(.02,.19,t)*(1.-.86*t);
        gl_FragColor=vec4(.86,.94,.94,foam*speed*(.66+.23*sin(t*193.-12.*time+42.*edge)));
      }`
  }))
  wash.name='轮渡 · 船艏浪'
  wash.position.set(0,.058,-.39);root.add(wash)
  // The rails pivot at the deck lip. The tip overlaps the wooden pier.
  const gates=[]
  for(const end of [-1,1]){
    const frame=new Batch(root,'船端安全门')
    frame.box(0,1.55,4.42*end,1.86,.078,.059,ivory,.57)
    frame.box(0,1.24,4.42*end,1.86,.045,.059,0xcb5b2f,.42)
    gates.push({end,node:frame.finish(lit)})
  }
  const gangway=new Batch(root,'轮渡登船板')
  // Flush, alternating planks with recessed joins. Leave the deck, sole
  // and rail contact heights unchanged on both ends of the vessel.
  gangway.box(0,-.047,ramp.length/2,1.79,.074,ramp.length,0x604732,.12)
  for(let i=-5;i<=5;i++){
    gangway.box(i*.162,-.005,ramp.length/2,.159,.01,ramp.length,i%2?0xe3b67a:0xd5a268,.41)
    for(const z of [.094,ramp.length-.161])gangway.cyl(i*.162,.0005,z,.014,.014,.001,6,0x6e624d)
  }
  for(const s of [-1,1]){
    gangway.box(s*.826,.003,ramp.length/2,.054,.006,ramp.length,glow,.7)
    for(let j=0;j<7;j++)gangway.box(s*(.06+j*.117),.005,ramp.length-.067,.076,.007,.093,
      j%2?black:0xffc436,.42)
  }
  for(let i=1;i<12;i++)gangway.box(0,-.006,i*.2,1.75,.016,.029,0x503b28)
  for(const side of [-1,1]){
    for(const z of [.07,1.23,2.38])gangway.box(side*ramp.side,ramp.rail/2,z,.047,ramp.rail,.047,ivory)
    gangway.box(side*ramp.side,ramp.rail,ramp.length/2,.066,.058,ramp.length,glow,1.31)
  }
  const plank=gangway.finish(lit)
  const arrows=thresholdLights(plank,'ferry')
  const rider=passenger(root,lit,undefined,true)
  const traveller=passenger(root,lit,0x3a7566,false,'satchel')
  traveller.pose(-1.67,.99,-.32,-Math.PI/2)
  const signal=doorway(root,'轮渡',[-1,1].map(s=>[s*.976,1.62,4.42]),[.089,.111,.097])
  // The foam floats at the waterline. Cancel the heave and rolling of
  // the deck without cancelling the heading of the moving hull.
  function waterline(){
    for(const plane of [wash,wake]){
      const z=plane===wake?-12:-.39
      plane.position.set(0,(plane===wake?.11:.058)+.02-root.position.y,z)
        .applyAxisAngle(V(0,0,1),-root.rotation.z)
      plane.rotation.z=-root.rotation.z
    }
  }
  return {root,wake,waterline,update(state,motion,approach){
    const {item}=state
    display(item,motion,state)
    validate(item,motion)
    const {doors,end}=motion,sign=end?1:-1
    signal(motion,1,sign)
    arrows(motion)
    for(const gate of gates)gate.node.position.y=gate.end===sign?-doors*.67:0
    plank.visible=doors>0
    plank.position.set(0,ramp.deck,sign*ramp.lip)
    plank.rotation.set(-gangwayAngle,end?0:Math.PI,0,'YXZ')
    plank.scale.z=doors
    transfer(rider,motion,[[.43,ramp.pier,sign*(7.03+approach)],[.43,ramp.pier,sign*landing],
      [.43,ramp.deck,sign*ramp.lip],[.49,.99,sign*3.98],[1.728,.99,sign*3.67],
      [1.728,.99,sign*.93],[1.681,.99,0]],Math.PI/2,plankGrip,plankShoe,plankAxis)
    traveller.sway(-.041*motion.lean,root.rotation.z*.83)
    rider.sway(-.041*motion.lean,root.rotation.z*.83)
  }}
}

// An enclosed carriage is lit separately from the outdoor hour. The tunnel
// scrolls past the windows while the map follows the underground alignment.
function carriage(lit){
  const scene=new T.Scene()
  scene.background=new T.Color(0x071220)
  scene.add(new T.HemisphereLight(0xe1f4ff,0xb0c1ce,2.31))
  const light=new T.PointLight(0xfff2ce,17,11)
  light.position.set(0,2.25,0);scene.add(light)
  const b=new Batch(scene,'地铁 · 车厢')
  const straps=new Batch(scene,'地铁 · 吊环')
  const glass=windows(b.group,'车窗 · 隧道反光',null,true)
  const aqua=0x289ab3,steel=0x88969e
  b.box(0,-.08,0,3.53,.16,15.96,0x647984)
  b.box(0,2.71,0,3.53,.14,16,ivory)
  for(const side of [-1,1]){
    b.box(0,1.32,side*7.9,3.51,2.64,.12,ivory)
    b.box(0,1.18,side*7.81,1.51,2.36,.11,steel)
    b.box(0,1.57,side*7.72,1.26,.94,.078,black)
    b.box(.85*side,2.62,0,.33,.056,15.87,0xfff4db,1.9)
    const x=side*1.72
    b.box(x,2.42,0,.125,.48,15.91,ivory)
    for(const s of [-1,1])b.box(x,.399,s*4.61,.125,.798,6.67,ivory)
    b.box(side*1.596,.009,0,.144,.015,2.62,0xeaba44,.64)
    b.box(side*1.012,.004,0,.026,.008,15.76,0xb5cad2,.31)
    for(let i=-2;i<3;i++){
      const z=i*3.2
      for(const f of [-1,1])b.box(x,1.4,z+1.43*f,.142,1.54,.34,ivory)
      b.box(x,i===0?2.18:1.98,z,.19,.07,2.66,aqua)
      if(i!==0){
        glass.panel(x,1.408,z,2.55,1.333,true)
        for(const y of [.846,2.059])b.box(x-side*.037,y,z,.105,.067,2.58,black)
        b.box(x-side*.08,2.407,z,.041,.136,2.44,0xb8d3da,.36)
        for(let k=-3;k<=3;k++)b.box(x-side*.111,2.407,z+.334*k,.034,.091,.092,k===0?0xf5924c:aqua,.48)
        b.box(side*1.45,.45,z,.52,.13,2.71,aqua)
        b.box(side*1.591,.76,z,.14,.59,2.71,aqua)
        for(let j=0;j<5;j++){
          const u=z-1.34+j*.54
          b.box(side*1.41,.524,u,.46,.011,.016,steel)
          b.box(side*1.514,.826,u+.269,.014,.325,.493,i===1&&j<2?0xd97634:0x27849c,.23)
          b.box(side*1.45,.422,u+.269,.485,.066,.534,i===1&&j<2?0xf0a744:0x17758b,.19)
        }
        b.cyl(side*1.14,1.32,z+1.37,.031,.031,2.61,9,steel)
      }
    }
    b.box(side*.64,2.36,0,.046,.046,15.8,steel)
    for(let j=-8;j<9;j++){
      const z=j*.865
      straps.box(side*.64,-.144,z,.043,.31,.034,aqua)
      for(const s of [-1,1])straps.beam(V(side*.64,-.27,z),V(side*.64,-.433,z+.096*s),.031,0xe48a32)
      straps.box(side*.64,-.43,z,.032,.031,.21,0xe48a32)
    }
  }
  b.finish(lit)
  const handles=straps.finish(lit)
  handles.position.y=2.36
  glass.finish()
  const indicators=new Batch(scene,'车门提示灯')
  for(const z of [-1.18,1.18])indicators.box(1.602,2.093,z,.027,.071,.129,0xff9a31,1.84)
  const warning=indicators.finish(lit)
  const panels=[]
  for(const side of [-1,1])for(const s of [-1,1]){
    const x=side*1.63
    const part=new Batch(scene,'地铁车门')
    part.box(x,.48,0,.071,.96,1.31,steel)
    part.box(x,2.13,0,.071,.54,1.31,steel)
    for(const z of [-.6,.6])part.box(x,1.37,z,.083,1.19,.112,steel)
    const pane=windows(part.group,'地铁 · 门窗',null,true)
    pane.panel(x,1.407,0,1.108,.97,true)
    pane.finish()
    part.box(x,.87,0,.077,.078,1.3,aqua)
    part.box(x-side*.045,1.33,-s*.59,.026,1.77,.041,0xf8bf49,.37)
    panels.push({s,side,node:part.finish(lit)})
  }
  const tunnel=new Batch(scene,'隧道与站台')
  for(let i=-10;i<=10;i++)for(const side of [-1,1]){
    tunnel.box(3.8*side,1.35,i*3,.36,3,2.94,0x192f44)
    tunnel.box(3.55*side,1.51,i*3,.083,.12,2.1,i%3?0x8abdd7:glow,1.21)
    tunnel.box(3.53*side,1.31,i*3-.82,.14,3,.12,0x47626c)
  }
  const tunnelWall=tunnel.finish(lit)
  const platform=new Batch(scene,'站台灯箱')
  for(const x of [-2.86,2.86]){
    platform.box(x,1.15,0,.23,3,20,0xd0cbb9)
    platform.box(x-.13*Math.sign(x),1.43,0,.1,.37,20,aqua)
    platform.box(x,-.05,0,2.1,.095,20,0xd9cead)
  }
  const wall=platform.finish(lit)
  const flow=platformFlow(scene,wall,lit,'metro')
  // Fixed platform glazing, recessed tracks and hazard marks remain
  // outside the travelling leaves. The central 2.56 m stay unobstructed.
  const surround=new Batch(wall,'站台 · 固定门框')
  const glazing=windows(surround.group,'站台 · 固定玻璃',null,true)
  surround.box(1.877,2.275,0,.181,.15,19.8,black)
  surround.box(1.779,2.24,0,.018,.027,19.8,glow,.74)
  for(const s of [-1,1]){
    for(let j=0;j<5;j++){
      const z=s*(1.326+j*1.72)
      surround.box(1.903,1.123,z,.077,2.24,.074,steel)
      glazing.panel(1.903,1.12,z+s*.86,1.68,2.16,true)
      surround.box(1.899,1.07,z+s*.86,.031,.047,1.72,aqua,.28)
      surround.box(1.895,.133,z+s*.86,.042,.235,1.72,black)
    }
    for(let j=0;j<5;j++)surround.box(1.856,.29+j*.162,s*1.326,.019,.078,.083,glow,.5)
    for(const a of [-1,1])surround.beam(V(2.259,.016,s*.917+.112*a),V(2.109,.016,s*.917),.059,aqua,.22,.006)
  }
  surround.finish(lit)
  glazing.finish()
  // A light above the opening door and the station band use the same
  // train displacement as the wall outside the window.
  const strip=new Batch(scene,'到站 · 站台引导带')
  for(const x of [1.92,2.06])for(let j=-23;j<=23;j++)strip.box(x,.009,j*.38,.089,.016,.214,0xf7b233,.73)
  wall.add(strip.finish(lit))
  // Platform screen doors live on the platform, not on the train.
  // They unlock just after the carriage doors and clear the same aisle.
  const screens=[-1,1].map(side=>{
    const frame=new Batch(wall,'站台屏蔽门')
    for(const z of [-.614,.614])frame.box(1.823,1.102,z,.043,2.204,.041,steel)
    for(const y of [.108,2.135])frame.box(1.823,y,0,.046,.12,1.271,steel)
    frame.box(1.823,1.07,0,.051,.057,1.27,0xffc55a,.62)
    const pane=windows(frame.group,'站台 · 安全玻璃',null,true)
    pane.panel(1.82,1.12,0,1.221,1.946,true)
    pane.finish()
    return {side,frame:frame.finish(lit)}
  })
  const arrival=new T.PointLight(0xffdf9c,0,4.5)
  arrival.position.set(2.06,1.94,0)
  scene.add(arrival)
  const display=routeDisplay(scene,board,'metro')
  const validate=fareDisplay(scene,board,'metro')
  const arrows=thresholdLights(scene,'metro')
  const signs=new Map()
  const rider=passenger(scene,lit,undefined,true)
  const signal=doorway(scene,'地铁',[-1,1].map(s=>[1.581,2.115,s*.822]),[.027,.053,.384])
  const seated=[]
  for(const [side,z,coat] of [[1,-4.09,0x794337],[-1,-3.9,0x326658],[-1,-5.62,0x834a5e],[1,3.61,0x345780]]){
    const actor=passenger(scene,lit,coat,false,z< -5?'book':side===1?'satchel':null)
    actor.pose(side*1.332,0,z,-side*Math.PI/2)
    seated.push(actor)
  }
  return {scene,update(state,motion,approach){
    const {move,doors,end}=motion
    display(state.item,motion,state)
    validate(state.item,motion)
    flow.update(state,motion,approach)
    // Shear about the suspension bar so every attachment stays fixed.
    const swing=.115*motion.load
    signal(motion)
    arrows(motion)
    handles.matrixAutoUpdate=false
    handles.matrix.makeShear(0,0,0,-Math.sin(swing),0,0)
    handles.matrix.elements[5]=Math.cos(swing)
    handles.matrix.setPosition(handles.position)
    handles.matrixWorldNeedsUpdate=true
    warning.visible=doors>.02&&doors<.98
    for(const leaf of panels)leaf.node.position.z=leaf.s*(.658+(leaf.side>0?1.27*doors:0))
    // The platform and tunnel share a displacement. Do not sweep a sign
    // through the doorway while the train is stopped.
    const offset=move*260+approach
    wall.position.z=offset-(end?260:0)
    wall.visible=Math.abs(wall.position.z)<18
    for(const {side,frame} of screens)frame.position.z=side*(.636+1.286*T.MathUtils.smoothstep(doors,.05,.966))
    const station=1-T.MathUtils.smoothstep(Math.abs(wall.position.z),3,13)
    arrival.intensity=station*(3+6*doors)
    light.intensity=16+station*2+motion.speed*(1.2*Math.cos(offset*tau/9)+.5*Math.sin(offset*tau/3))
    tunnelWall.position.z=offset%9
    const stop=end?byId.get(state.item.destinationId):state.item
    if(!signs.has(stop.id)){
      const platform=board(wall,stop.name,2.671,1.47,-.92,2.23,.53,'#12627a',-Math.PI/2,'#ffffff')
      const line=board(scene,stop.line+' → '+stop.destinationName,1.632,2.325,-.04,2.37,.351,'#15354a',-Math.PI/2,'#ffd683')
      line.name='导向 · '+stop.destinationName
      signs.set(stop.id,{platform,line})
    }
    for(const [key,sign] of signs){
      sign.platform.visible=key===stop.id
      sign.line.visible=key===state.item.id
    }
    transfer(rider,motion,[[2.143,0,.36+approach],[1.3,0,.12],[.66,0,-.36],[.61,0,-1.55],
      [.77,0,-2.48],[1.147,0,-2.48]],-Math.PI/2,
      ()=>V(1.14,1.27,-1.83))
    for(const actor of seated)actor.sway(.079*motion.lean)
    rider.sway(.079*motion.lean)
  }}
}

export function transport(scene,lit,sky){
  road(scene,lit)
  const coach=bus(scene,lit,sky),boat=ferry(scene,lit,sky)
  const busFlow=platformFlow(coach.root,scene,lit,'bus',busShoe)
  const ferryFlow=platformFlow(boat.root,scene,lit,'ferry')
  const platforms=new Map()
  let cabin
  const eye=V(),target=V(),anchor=V(),right=V(),platformEye=V(),platformAim=V()
  return (state,time)=>{
    const item=state?.traveling?state.item:null
    coach.root.visible=item?.kind==='bus'
    boat.root.visible=item?.kind==='ferry'
    busFlow.fixed.visible=coach.root.visible
    ferryFlow.fixed.visible=boat.root.visible
    if(!item)return null
    const motion=passage(state)
    const screen=(state.phase==='boarding'||state.phase==='riding')&&state.screen
    const windowView=state.phase==='riding'&&state.windowView
    const gate=state.gateView&&!screen&&!windowView
    const {position,forward,steering}=sampleRoute(item,state.progress)
    const {speed,end,passenger:t}=motion
    const depart=ease(clamp((t-.32)/.68,0,1))
    const approach=state.phase==='waiting'?1-ease(clamp(state.waiting/approachEnd,0,1)):0
    anchor.copy(position)
    if(item.kind==='metro'){
      cabin??=carriage(lit)
      cabin.update(state,motion,-approach*6)
      const sway=.027*Math.sin(time*3)*speed
      eye.set(-.93+sway,1.52+.012*speed*Math.cos(time*4),1.67)
      target.set(1.36,1.29,-.21-depart*2.35)
      if(screen){
        const fov=screenView(item.kind,state.aspect,eye,target)
        return {scene:cabin.scene,eye,target,anchor,forward,fov,panel:cabin.scene.getObjectByName('指路牌 · 到站')}
      }
      if(gate){
        const fov=gateView(item,t,state.aspect,eye,target)
        return {scene:cabin.scene,eye,target,anchor,forward,fov}
      }
      if(windowView){
        eye.set(1.206+sway,1.319+.012*speed*Math.cos(time*4),-2.046)
        target.set(-1.47,1.262,.96)
        glance(eye,target,state.look)
      }
      return {scene:cabin.scene,eye,target,anchor,forward}
    }
    const ferry=item.kind==='ferry'
    const vehicle=ferry?boat.root:coach.root
    const side=item.reverse?-1:1
    vehicle.position.copy(position).addScaledVector(forward,approach*(ferry?5:-8))
    vehicle.rotation.order='YXZ'
    vehicle.rotation.y=Math.atan2(forward.x,forward.z)
    right.set(forward.z,0,-forward.x).normalize()
    if(!platforms.has(item.id))platforms.set(item.id,[sampleRoute(item,0),sampleRoute(item,1)])
    const stop=platforms.get(item.id)[end?1:0]
    if(ferry){
      vehicle.rotation.z=Math.sin(time*1.8)*.014*speed
      ferryFlow.update(state,motion,-approach*5,stop)
      boat.update(state,motion,approach*5)
      vehicle.position.y+=Math.sin(time*1.23)*.055*speed+.018*motion.heave
      boat.waterline()
      boat.wake.material.uniforms.time.value=time
      boat.wake.material.uniforms.speed.value=speed
      boat.wake.material.uniforms.acceleration.value=motion.acceleration
    }else{
      busFlow.update(state,motion,approach*8,stop)
      coach.update(state,motion,side,approach*8,steering)
      vehicle.rotation.x=-Math.asin(forward.y)
    }
    // Keep the whole sight line below the lower rail deck until the camera
    // has cleared it, in either direction. Centre the bus between pylons.
    const under=ferry?1-T.MathUtils.smoothstep(Math.abs(position.z),19,34):0
    const crossing=!ferry&&item.line==='401 路'&&Math.abs(position.z-113.46)<.1
    const bridge=crossing?1-T.MathUtils.smoothstep(Math.abs(position.x-11),90,112):0
    // Pull in behind the coach until the lens clears the shelter over
    // the boarding lane. Both directions use their own departure point.
    const [sx,sz]=item.point
    const shelter=1-T.MathUtils.smoothstep(Math.hypot(position.x-sx,position.z-sz),14,27)
    // Keep the chase arm on the passenger side of the ferry. Crossing
    // through zero lateral offset would put the pier roof in front of the lens.
    eye.copy(vehicle.position).addScaledVector(forward,ferry?-13.3:-11.5)
      .addScaledVector(right,ferry?5.4*(1-under):side*(3.54-3.1*bridge-2.43*shelter))
    eye.y+=ferry?6.31-under*2.58:4.36
    target.copy(vehicle.position).addScaledVector(forward,1.2+speed*2)
    target.y+=ferry?1.79:1.42
    // At the platform keep the doorway, passenger and fare markings in frame.
    const sign=end?1:-1
    platformEye.copy(position).addScaledVector(right,ferry?5.2:3.46*side)
      .addScaledVector(forward,ferry?sign*7.76:-3.86)
    platformEye.y+=ferry?4.1:2.33
    platformAim.copy(position).addScaledVector(right,ferry?.27:1.24*side)
      .addScaledVector(forward,ferry?sign*4.71+approach*2:-approach*4)
    platformAim.y+=ferry?1.76:1.28
    eye.lerp(platformEye,1-depart)
    target.lerp(platformAim,1-depart)
    let fov
    if(screen)fov=screenView(item.kind,state.aspect,eye,target)
    else if(gate)fov=gateView(item,t,state.aspect,eye,target)
    else if(windowView){
      // The deck and the front seat stay in vehicle space even on ramps.
      // Aim past the windscreen so the focus follows the view outside.
      eye.set(...(ferry?[1.094,2.551,3.74]:[.555,1.934,2.322]))
      target.set(...(ferry?[.31,1.61,21]:[.79,1.584,19]))
      glance(eye,target,state.look)
    }
    if(screen||windowView||gate){
      for(const p of [eye,target])p.applyQuaternion(vehicle.quaternion).add(vehicle.position)
    }
    return {scene,eye,target,anchor,forward,fov,panel:screen?vehicle.getObjectByName('指路牌 · 到站'):null}
  }
}
