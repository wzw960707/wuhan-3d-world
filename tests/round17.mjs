import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {byId,stops,footprints} from '../src/streets.js'
import {signs,signView,signWalks} from '../src/lane-theatre.js'
import {exitWalks} from '../src/walk.js'
import {streetscape} from '../src/streetscape.js'
import {transport} from '../src/transit.js'
import {pickPanel} from '../src/guide-panels.js'
import {teaPose,teaDuration,teaPoint} from '../src/tea.js'
import {createLife,foodKey} from '../src/life.js'
import {meal} from '../src/cuisine.js'
import {aperturePattern} from '../src/film.js'
import {sunFraction,skyLightDirections} from '../src/environment.js'

const near=(a,b=0,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b)
const lit=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
const origin=({approach:[x,z]})=>({x,z})
const canvas=fn=>()=>{
  const ctx={fillRect(){},fillText(){},strokeRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{fn()}finally{delete globalThis.document}
}

// Pick the same surfaces that a pointer sees, and independently cast rays
// against all opaque fittings to catch mesh or passenger occlusion.
function readable(scene,group,walks,{eye,target,fov},aspect,label){
  const camera=new T.PerspectiveCamera(fov,aspect,.09,2900)
  camera.position.copy(eye)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  scene.updateMatrixWorld(true)
  const ray=new T.Raycaster(),opaque=[]
  ray.layers.enable(1)
  scene.traverseVisible(n=>{if(n.isMesh&&!n.material.transparent)opaque.push(n)})
  const panels=group.children.filter(m=>m.visible&&m.userData.exit)
  assert.equal(panels.length,2)
  for(const [i,face] of panels.entries()){
    const {item,metres}=walks[i]
    assert.equal(face.userData.exit,item.id)
    assert.ok(face.userData.caption.includes(metres?metres+' m':'就在这里'))
    assert.ok(face.userData.caption.includes(item.kind==='bike'?'免费借还':'¥'+(item.fare??item.price)))
    const {width,height}=face.geometry.parameters
    for(const [x,y] of [[0,0],[-.42,.35],[.42,-.35]]){
      const point=face.localToWorld(V(x*width,y*height,0))
      const screen=point.clone().project(camera)
      const detail=[label,aspect,face.name,x,y].join(' ')
      assert.ok(Math.abs(screen.x)<.98&&Math.abs(screen.y)<.98&&Math.abs(screen.z)<1,detail)
      assert.equal(pickPanel(group,camera,screen.x,screen.y),item.id,detail)
      ray.set(eye,point.sub(eye).normalize())
      const hit=ray.intersectObjects(opaque,false)[0]?.object
      assert.ok(hit===face,detail+' 遮挡 '+hit?.parent.name+'/'+hit?.name)
    }
  }
  assert.equal(pickPanel(group,camera,.99,.99),undefined)
}

test('七巷双面板按实际路径报距离，骑行或已在摊前时切换，横竖屏可直点',canvas(()=>{
  const scene=new T.Scene(),obstacles=footprints(),eye=new T.PerspectiveCamera()
  const draw=streetscape(scene,lit,obstacles,{lamps:{value:1}},lit)
  for(const item of signs){
    const here=origin(item.food),walks=signWalks(item,here,obstacles)
    eye.position.copy(signView(item,1.5).eye)
    const group=scene.getObjectByName('巷口指路 · '+item.name)
    const state={phase:'sign',item,walks}
    draw(eye,eye.position,2,17,true,state)
    const [stop,food]=group.children,map=stop.material.map
    assert.ok(new T.Box3().setFromObject(group).min.y>5.33)
    assert.ok(stop.userData.caption.includes('步行'))
    assert.equal(food.userData.exit,item.food.id)
    for(const aspect of [.5,1.5,2.2])readable(scene,group,walks,signView(item,aspect),aspect,item.id)
    const version=map.version
    draw(eye,eye.position,3,17,true,state)
    assert.equal(map.version,version)
    draw(eye,eye.position,4,17,true,{...state,bike:true})
    assert.equal(map.version,version+1)
    assert.ok(stop.userData.caption.includes('骑行'))
    draw(eye,eye.position,5,17,true)
    assert.equal(stop.userData.caption,'¥'+item.stop.fare)
  }
}))

test('六条双向线路的实体换乘牌随车船转动，切线、撤销与退出后不留旧站选择',canvas(()=>{
  const travel=transport(new T.Scene(),lit),obstacles=footprints()
  for(const item of stops){
    const walks=exitWalks(byId.get(item.destinationId),obstacles)
    const state={item,phase:'riding',waiting:1,traveling:true,walks,screen:true}
    for(const aspect of [.5,1.5])for(const progress of [.041,.27,.51,.722,.95]){
      const chosen=progress<.1?null:walks[progress<.5?0:1].item
      const pose=travel({...state,progress,aspect,connection:chosen},progress*item.duration)
      assert.equal(pose.panel.children.filter(c=>c.userData.chosen).length,chosen?1:0)
      readable(pose.scene,pose.panel,walks,pose,aspect,item.id+' '+progress)
      travel({...state,screen:false,progress,aspect},1)
      assert.equal(pose.panel.visible,false)
    }
  }
}))

test('提壶至回壶，水流先离壶再入杯，茶面体积单调增加，无溢出或倒流',()=>{
  let last=0,detached=0,landing=0
  for(let i=0;i<=600;i++){
    const pose=teaPose(i*teaDuration/600)
    assert.ok(pose.level>=last&&pose.level<.19)
    last=pose.level
    if(pose.to<=pose.from)continue
    near(pose.weight,1)
    if(pose.from>0)detached++
    else near(teaPoint(pose,pose.from).distanceTo(pose.tip))
    const p=teaPoint(pose,pose.to)
    assert.ok(p.y>=pose.level-1e-6)
    if(pose.fill>0){
      near(p.x,pose.hit)
      near(p.y,pose.level)
      assert.ok(Math.hypot(p.x+.086,p.z)<.025)
      landing++
    }
  }
  assert.ok(landing>160&&detached>20)
  near(last,.177)
  near(teaPose(teaDuration).origin.distanceTo(teaPose(null).origin))
})

test('东湖添茶，摊主的手追踪提梁，水流随动作消失，付款移盘时茶壶留在柜台',canvas(()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera()
  const draw=streetscape(scene,lit,footprints(),{lamps:{value:1}},lit)
  const item=byId.get('cherry'),[x,z]=item.point
  eye.position.set(x-1.12,3.7,z)
  const plate=scene.getObjectByName('出餐 · cherry'),pot=scene.getObjectByName('添茶 · 提梁壶')
  const hand=plate.parent.getObjectsByProperty('name','摊主 · 扣住器皿')[0]
  const stream=scene.getObjectByName('添茶 · 水流'),tea=plate.getObjectByName('东湖 · 杯中茶汤')
  for(let i=0;i<=180;i++){
    const age=teaDuration*i/180,p=teaPose(age)
    draw(eye,eye.position,age,17,true,{phase:'order',item,age,teaAge:age,topped:true})
    if(p.weight===1)near(hand.getWorldPosition(V()).distanceTo(pot.localToWorld(V(-.012,.256,0))),0,.001)
    near(tea.position.y,p.level)
    assert.equal(stream.visible,p.to>p.from)
    if(stream.visible){
      const v=stream.geometry.attributes.position
      const a=V().fromBufferAttribute(v,0).lerp(V().fromBufferAttribute(v,4),.5)
      near(a.distanceTo(teaPoint(p,p.from)))
    }
  }
  const rest=pot.getWorldPosition(V())
  draw(eye,eye.position,4,17,true,{phase:'served',item,age:1,topped:true})
  near(pot.getWorldPosition(V()).distanceTo(rest))
  near(tea.position.y,.177)
  assert.ok(!stream.visible&&plate.position.z>.8)
  draw(eye,eye.position,5,17,true,{phase:'order',item,age:0})
  near(tea.position.y,.102)
}))

test('添茶、桂花可独立选择，取消免费，未倒完也可打包，四种茶点逐份取用',()=>{
  const item=byId.get('cherry'),point=origin(item)
  const life=createLife(),state=()=>life.state(point)
  assert.ok(!life.pour())
  life.interact(point)
  assert.ok(life.pour())
  let contact=0
  while(state().pouring){
    life.update(life.frameStep(10),0)
    if(state().prompt.includes('茶汤入杯'))contact++
  }
  assert.ok(contact>=4&&!life.pour())
  life.cancel()
  assert.equal(state().wallet,100)
  for(const topped of [true,false])for(const extra of [true,false]){
    life.interact(point)
    assert.ok(!life.stir()&&!life.dip())
    if(topped)assert.ok(life.pour()&&!life.pour())
    if(extra)life.garnish()
    life.update(.3,0)
    life.interact(point)
    assert.equal(state().topped,topped)
    assert.ok(!life.pour())
    life.cancel()
  }
  assert.equal(state().wallet,64)
  assert.equal(state().bag.length,4)
  for(const {name,key} of state().bag){
    assert.ok(life.eat(key))
    const f=state().snack
    assert.equal(foodKey(f),key)
    assert.equal(name.includes('已添茶'),!!f.topped)
    assert.equal(name.includes('加桂花'),!!f.extra)
    const held=meal(new T.Group(),lit,f.id,f.extra,f.mixed,f.dipped,f.topped)
    held.pose(.79)
    near(held.plate.getObjectByName('东湖 · 杯中茶汤').position.y,f.topped?.177:.102)
  }
  assert.equal(state().bag.length,0)
})

test('日落前后日轮穿过地平线，半轮时直射能量减半，阴影光仍在地平线上方',()=>{
  near(sunFraction(0),.5)
  for(let i=0;i<=100;i++)near(sunFraction(i*.00025)+sunFraction(-i*.00025),1)
  let last=1
  for(let i=0;i<=1200;i++){
    const h=17.5+i/1200,state=skyLightDirections(h)
    assert.ok(state.key.y>0&&state.daylight<=last)
    near(state.daylight,skyLightDirections(24-h).daylight)
    last=state.daylight
  }
  near(last,0)
  assert.ok(skyLightDirections(18.5).solar.y<0)
})

test('两圈十二个景深采样点成对，亮斑重心与不同方向的扩散半径一致',()=>{
  assert.equal(aperturePattern.length,12)
  let x=0,y=0,xx=0,yy=0,xy=0
  for(const [u,v] of aperturePattern){
    assert.ok(Math.hypot(u,v)<1)
    x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v
  }
  near(x);near(y);near(xx,yy);near(xy)
  assert.ok((xx+yy)/12>.49)
})
