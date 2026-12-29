import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {signs,signView,signWalks} from '../src/lane-theatre.js'
import {crafts} from '../src/crafts.js'
import {streetscape} from '../src/streetscape.js'
import {byId,footprints,stops} from '../src/streets.js'
import {clearStep,exitWalks,walkLength} from '../src/walk.js'
import {createLife,foodKey} from '../src/life.js'
import {pickPanel} from '../src/guide-panels.js'
import {transport} from '../src/transit.js'
import {brushDuration,brushPose,coverage,cuts} from '../src/duck.js'
import {dish,meal} from '../src/cuisine.js'
import {contactOffsets} from '../src/film.js'

import {sampleFilm,startOf,shots} from '../src/cinema.js'
import {crossing} from '../src/suspension.js'

const near=(a,b=0,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' ≠ '+b)
const lit=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
const origin=({approach:[x,z]})=>({x,z})
const canvas=fn=>()=>{
  const ctx={fillRect(){},fillText(){},strokeRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{fn()}finally{delete globalThis.document}
}

function visibleFaces(scene,panel,view,aspect,walks){
  const camera=new T.PerspectiveCamera(view.fov,aspect,.09,2900)
  camera.position.copy(view.eye)
  camera.lookAt(view.target)
  camera.updateMatrixWorld()
  scene.updateMatrixWorld(true)
  const ray=new T.Raycaster(),opaque=[]
  ray.layers.enable(1)
  scene.traverseVisible(m=>{if(m.isMesh&&!m.material.transparent)opaque.push(m)})
  for(const [i,{item}] of walks.entries()){
    const face=panel.children[i]
    const p=face.getWorldPosition(V()),q=p.clone().project(camera)
    assert.ok(Math.abs(q.x)<.93&&Math.abs(q.y)<.93)
    assert.equal(pickPanel(panel,camera,q.x,q.y),item.id)
    ray.set(view.eye,p.sub(view.eye).normalize())
    const hit=ray.intersectObjects(opaque,false)[0]
    assert.ok(hit?.object===face,item.name+' 遮挡 '+hit?.object.parent.name)
    assert.ok(!/NaN|undefined/.test(face.userData.caption))
    if(item.job)assert.ok(face.userData.caption.includes(item.job))
  }
}

test('七处巷口逐页检查 32 家真实店面，路牌、手艺与可通行的路线一一对应',canvas(()=>{
  const scene=new T.Scene(),obstacles=footprints(),camera=new T.PerspectiveCamera()
  const draw=streetscape(scene,lit,obstacles,{lamps:{value:.8}},lit)
  const found=[]
  for(const sign of signs){
    const here=origin(sign.food)
    const panel=scene.getObjectByName('巷口指路 · '+sign.name)
    for(let i=1;i<sign.pages.length;i++){
      const walks=signWalks(sign,here,obstacles,i)
      assert.equal(walks.length,2)
      for(const {path,item,metres} of walks){
        if(item.job){
          assert.equal(item.district,sign.name)
          found.push(item.id)
        }
        assert.equal(metres,Math.ceil(walkLength(here,path)))
        let {x,z}=here
        for(const [u,v] of path){
          assert.ok(clearStep(x,z,u,v,obstacles))
          x=u;z=v
        }
        assert.equal(createLife().state({x,z}).item?.id,item.id)
      }
      for(const aspect of [.5,1.5]){
        const view=signView(sign,aspect)
        camera.position.copy(view.eye)
        draw(camera,view.eye,i,17,true,{phase:'sign',item:sign,walks})
        visibleFaces(scene,panel,view,aspect,walks)
      }
    }
  }
  assert.deepEqual(found.sort(),crafts.map(c=>c.id).sort())
}))

test('七对布幌固定在横杆上，迎风时纵向缝线等长，边缘不进入路牌',canvas(()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const draw=streetscape(scene,lit,footprints(),{lamps:{value:1}},lit)
  for(const sign of signs){
    const {eye}=signView(sign,1.5)
    camera.position.copy(eye)
    const cloth=scene.getObjectByName('巷口布幌 · '+sign.id.slice(5)).getObjectByName('巷口布幌 · 风动')
    const p=cloth.geometry.attributes.position
    const vertex=i=>V().fromBufferAttribute(p,i)
    assert.ok(cloth.userData.dynamic)
    const tip=[]
    for(let step=0;step<=32;step++){
      draw(camera,eye,step/8,17,true)
      tip.push(vertex(70).z)
      for(let n=0;n<p.count;n++){
        const point=vertex(n)
        assert.ok(Math.abs(point.x)>1.99)
        if(n%75<5){near(point.y);near(point.z)}
        else near(point.distanceTo(vertex(n-5)),.09)
      }
    }
    assert.ok(Math.max(...tip)-Math.min(...tip)>.08)
  }
}))

test('12 个登乘口可先看票价与到站路线，预览不移动、不验票，行驶时原位更新报站屏',canvas(()=>{
  const draw=transport(new T.Scene(),lit),obstacles=footprints()
  for(const item of stops){
    const walks=exitWalks(byId.get(item.destinationId),obstacles)
    const ready={phase:'boarding',traveling:true,item,progress:0,waiting:1,walks,screen:true,connection:walks[0].item}
    const start=draw({...ready,screen:false},0).anchor.clone()
    for(const aspect of [.5,1.5]){
      const pose=draw({...ready,aspect},0),display=pose.panel.parent
      near(pose.anchor.distanceTo(start))
      visibleFaces(pose.scene,pose.panel,pose,aspect,walks)
      assert.ok(display.userData.message.includes('¥'+item.fare))
      assert.ok(pose.panel.children[0].userData.chosen)
      const sign=display.children.find(n=>n.isMesh),texture=sign.material.map
      const version=texture.version
      const paid=display.parent.getObjectByName('检票 · 已付')
      assert.ok(!paid.visible)
      draw({...ready,aspect,phase:'riding'},0)
      assert.ok(paid.visible)
      assert.equal(display.children.find(n=>n.isMesh),sign)
      assert.equal(sign.material.map,texture)
      assert.equal(texture.version,version+1)
      draw({...ready,aspect,phase:'riding',progress:.001},.01)
      assert.equal(texture.version,version+1)
      draw({...ready,aspect,screen:false},0)
      assert.ok(!pose.panel.visible)
    }
  }
}))

test('前后两排顺刷、中排逆刷，刷头横移前离盘，卤汁只在刷过的地方留下',()=>{
  const wet=cuts.map(()=>0),starts=cuts.map(()=>null)
  let prev=brushPose(null)
  for(let n=0;n<=900;n++){
    const age=brushDuration*n/900,p=brushPose(age)
    assert.ok(p.tip.distanceTo(prev.tip)<.011)
    if(p.pressure>.01){
      near(p.tip.y,.126)
      near(p.weight,1)
      near(p.grip.distanceTo(p.tip),.219)
    }
    cuts.forEach(([x,z],i)=>{
      const w=coverage(x,.123,z,age)
      assert.ok(w>=wet[i])
      if(!wet[i]&&w>0){
        starts[i]=age
        near(p.tip.z,z)
        assert.ok(Math.abs(x-p.tip.x)<.02)
      }
      wet[i]=w
    })
    prev=p
  }
  assert.deepEqual(wet,cuts.map(()=>1))
  assert.ok(starts[0]<starts[1]&&starts[1]<starts[2]&&starts[2]<starts[4]&&starts[4]<starts[3])
  assert.ok(starts[3]<starts[5]&&starts[5]<starts[6]&&starts[6]<starts[7])
  near(prev.tip.distanceTo(brushPose(null).tip))
})

test('吉庆街摊主握住竹柄，卤色随刷毛前进，打包后收刷，撤单不留下卤色',canvas(()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const draw=streetscape(scene,lit,footprints(),{lamps:{value:.7}},lit)
  const item=byId.get('duck'),[x,z]=item.point
  camera.position.set(x-1.04,3.6,z)
  const plate=scene.getObjectByName('出餐 · duck'),brush=scene.getObjectByName('刷卤 · 竹柄')
  const palm=plate.parent.getObjectsByProperty('name','摊主 · 扣住器皿')[0]
  const colors=plate.children[0].geometry.attributes.color
  const dry=colors.array.slice()
  const pose=(phase,age,glazed)=>draw(camera,camera.position,age,17,true,{phase,age,item,glazed,brushAge:glazed?age:null})
  pose('order',0,false)
  const rest=brush.getWorldPosition(V())
  for(let n=0;n<=120;n++){
    const age=brushDuration*n/120,p=brushPose(age)
    pose('order',age,true)
    if(p.weight===1)near(palm.getWorldPosition(V()).distanceTo(brush.localToWorld(V(0,.219,0))),0,.001)
    if(p.pressure>.2){
      const tips=brush.getObjectByName('刷卤 · 刷毛')
      near(tips.localToWorld(V()).distanceTo(plate.localToWorld(p.tip.clone())))
    }
  }
  const wet=colors.array.slice()
  assert.ok(wet.some((value,i)=>Math.abs(dry[i]-value)>.08))
  pose('served',1,true)
  near(brush.getWorldPosition(V()).distanceTo(rest))
  assert.ok(plate.position.z>.84)
  assert.deepEqual(colors.array,wet)
  pose('order',0,false)
  assert.deepEqual(colors.array,dry)
}))

test('刷卤与辣椒独立结算，慢帧可见三次接触，立即付费、打包、吃掉四种鸭脖',()=>{
  const life=createLife(),point=origin(byId.get('duck')),state=()=>life.state(point)
  assert.ok(!life.brush())
  life.interact(origin(byId.get('doupi')))
  assert.ok(!life.brush())
  life.cancel()
  life.interact(point)
  assert.ok(life.brush())
  const rows=new Set()
  while(state().brushing){
    life.update(life.frameStep(4),0)
    if(state().prompt.includes('刷上卤汁'))rows.add(brushPose(state().brushAge).tip.z)
  }
  assert.equal(rows.size,3)
  life.cancel()
  assert.equal(state().wallet,100)
  for(const extra of [true,false])for(const glazed of [true,false]){
    life.interact(point)
    if(extra)life.garnish()
    if(glazed)assert.ok(life.brush()&&!life.brush())
    life.interact(point)
    assert.ok(!life.brush())
    life.cancel()
  }
  assert.equal(state().bag.length,4)
  assert.equal(state().wallet,28)
  for(const {name,key} of state().bag){
    assert.ok(life.eat(key))
    const food=state().snack
    assert.equal(foodKey(food),key)
    assert.equal(name.includes('已刷卤'),!!food.glazed)
    assert.equal(name.includes('加辣椒'),!!food.extra)
    const packed=meal(new T.Group(),lit,'duck',food.extra,false,false,false,food.glazed)
    const raw=dish(new T.Group(),lit,'duck',true)
    if(food.glazed)raw.userData.glaze(brushDuration)
    assert.deepEqual(packed.plate.children[0].geometry.attributes.color.array,raw.children[0].geometry.attributes.color.array)
    life.update(2,0)
  }
  assert.equal(state().bag.length,0)
})

test('电影接触阴影采样落在整像素上，倾斜平面上的对称透视深度差为零',()=>{
  for(const h of [320,462,566,640,800,1080,2160]){
    const offsets=contactOffsets(h)
    assert.equal(new Set(offsets.map(v=>v.toArray().join(','))).size,4)
    for(const {x,y} of offsets){
      assert.ok(Number.isInteger(x)&&Number.isInteger(y)&&x*x+y*y>=2)
      const depth=(u,v)=>.991+u*.00019-v*.00077
      near(2*depth(0,0)-depth(x,y)-depth(-x,-y))
    }
  }
})

test('鹦鹉洲低空穿桥逐跨移焦，跟随三座塔的实际纵深，在越过塔架前对好下一跨',()=>{
  const recorded=new Set(),eye=V(),aim=V()
  let prior
  for(let i=0;i<2400;i++){
    const time=startOf(2)+shots[2].seconds*i/2400
    const {focus}=sampleFilm(time,eye,aim)
    const dir=aim.clone().sub(eye).normalize()
    for(const u of crossing.pylons){
      const x=crossing.x+u
      if(eye.x-x>27&&eye.x-x<32){
        near(focus,V(x,eye.y,crossing.z).sub(eye).dot(dir))
        recorded.add(x)
      }
      if(Math.abs(x-eye.x)<1)assert.ok(focus>40)
    }
    assert.ok(focus>10)
    if(prior)assert.ok(Math.abs(1/focus-1/prior)<.0007)
    prior=focus
  }
  assert.equal(recorded.size,3)
})
