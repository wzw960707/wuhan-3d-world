import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {createLife} from '../src/life.js'
import {districts,stops,byId,footprints} from '../src/streets.js'
import {clearStep,walkLength} from '../src/walk.js'
import {signs,signWalks,signView} from '../src/lane-theatre.js'
import {streetscape} from '../src/streetscape.js'
import {transport} from '../src/transit.js'
import {passage} from '../src/passage.js'
import {announcement} from '../src/ride-view.js'

const lit=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
const near=(x,y=0,delta=1e-6)=>assert.ok(Math.abs(x-y)<delta,x+' ≠ '+y)
const point=item=>({x:item.approach[0],z:item.approach[1]})
const canvas=fn=>()=>{
  const ctx={fillRect(){},fillText(){},strokeRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{fn()}finally{delete globalThis.document}
}

function sightline(scene,{eye,target,fov},aspect){
  const camera=new T.PerspectiveCamera(fov,aspect,.09,2900)
  camera.position.copy(eye)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  scene.updateMatrixWorld(true)
  const ray=new T.Raycaster()
  ray.layers.enable(1)
  const solids=[]
  scene.traverseVisible(n=>{if(n.isMesh&&!n.material.transparent)solids.push(n)})
  return (p,object,label)=>{
    const q=p.clone().project(camera)
    assert.ok(Math.abs(q.x)<.99&&Math.abs(q.y)<.99&&Math.abs(q.z)<1,label+' '+q.toArray())
    ray.set(eye,p.clone().sub(eye).normalize())
    const hit=ray.intersectObjects(solids,false)[0]?.object
    assert.ok(hit===object,label+' blocked by '+hit?.parent.name+'/'+hit?.name)
  }
}

test('七块街牌都能从原地指路到站，绕开障碍，查看和返回不改钱、背包和骑行',()=>{
  const obstacles=footprints()
  assert.equal(signs.length,7)
  for(const sign of signs){
    const life=createLife(),origin=point(sign.food)
    const rack=point(byId.get(sign.id.replace('sign-','bike-')))
    life.interact(origin);life.interact(origin);life.cancel()
    life.interact(rack)
    const before=life.state(origin)
    assert.ok(before.bike&&before.sign===sign)
    assert.ok(life.readSign(origin))
    assert.equal(life.readSign(origin),false)
    assert.equal(life.phase,'sign')
    assert.ok(life.state(origin).prompt.includes(sign.stop.destinationName))
    const walks=signWalks(sign,origin,obstacles)
    assert.deepEqual(walks.map(w=>w.item),[sign.stop,sign.food])
    for(const {item,metres,path} of walks){
      assert.equal(metres,Math.ceil(walkLength(origin,path)))
      assert.deepEqual(path.at(-1),item.approach)
      let {x,z}=origin
      for(const [u,v] of path){
        assert.ok(clearStep(x,z,u,v,obstacles))
        x=u;z=v
      }
    }
    life.interact(origin)
    life.cancel()
    assert.equal(life.phase,'walk')
    const after=life.state(origin)
    assert.equal(after.wallet,before.wallet)
    assert.deepEqual(after.bag,before.bag)
    assert.ok(after.bike)
    assert.equal(life.readSign({x:0,z:0}),false)
  }
})

test('七街区走马灯有独立运动，路牌离地净空足够，横竖屏能看清首尾站名',canvas(()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const draw=streetscape(scene,lit,footprints(),{lamps:{value:1}},lit)
  for(const [i,sign] of signs.entries()){
    const panel=scene.getObjectByName('走马灯 · '+sign.name)
    const part=panel.getObjectByName('活动剪影 · '+sign.name)
    assert.ok(part.userData.dynamic)
    const label=panel.parent.getObjectsByProperty('name','街口 · '+sign.stop.name+' · '+sign.stop.line)
      .find(n=>n.rotation.y===Math.PI)
    assert.ok(label)
    const {eye}=signView(sign,1.5)
    camera.position.copy(eye)
    const motion=new Set()
    for(let j=0;j<32;j++){
      draw(camera,eye,j/8,16+j*.125,true,{item:sign,phase:'sign'})
      part.updateMatrix()
      motion.add(part.matrix.toArray().join(','))
      const bounds=new T.Box3().setFromObject(panel)
      assert.ok(bounds.min.y>3.5&&bounds.max.y<4.61,districts[i].name)
    }
    assert.ok(motion.size>24)
    for(const aspect of [.5,1.5,2.2]){
      const check=sightline(scene,signView(sign,aspect),aspect)
      for(const x of [-1.74,0,1.74])check(label.localToWorld(V(x,0,0)),label,sign.id)
    }
  }
}))

test('十二方向报站屏近看无车内遮挡，里程停走与门、报站、车船坐标一致',canvas(()=>{
  const travel=transport(new T.Scene(),lit)
  for(const item of stops){
    for(const progress of [0,.24,.47,.75,1-2.2/item.duration,1]){
      const state={item,phase:'riding',progress,waiting:1,traveling:true}
      const motion=passage(state)
      const normal=travel(state,1).anchor.clone()
      for(const aspect of [.5,1.5,2]){
        const pose=travel({...state,screen:true,aspect},1)
        near(normal.distanceTo(pose.anchor))
        const vehicle=item.kind==='metro'?pose.scene:pose.scene.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
        const screen=vehicle.getObjectByName('车船 · 报站屏')
        assert.equal(screen.userData.message,announcement(item,motion))
        if(progress>.21)assert.ok(screen.userData.message.includes(item.destinationName))
        if(progress===1-2.2/item.duration)assert.match(screen.userData.message,item.kind==='ferry'?/船头/:item.kind==='metro'||item.reverse?/右侧/:/左侧/)
        const sign=screen.children.find(n=>n.isMesh)
        near(screen.getObjectByName('线路 · 已行驶').scale.x,motion.move)
        const {width,height}=sign.geometry.parameters
        const check=sightline(pose.scene,pose,aspect)
        for(const x of [-.46,0,.46])for(const y of [-.35,0,.35])
          check(sign.localToWorld(V(width*x,height*y,0)),sign,item.id+' '+progress)
      }
    }
  }
}))

import {dipDuration,dippingPose} from '../src/cruller.js'
import {meal} from '../src/cuisine.js'

test('原味、加油条、蘸汤及两者兼有的糊汤粉可分开打包，立即付款或取消不多花钱',()=>{
  const life=createLife(),p=point(byId.get('soup')),state=()=>life.state(p)
  assert.ok(!life.dip())
  life.interact(p)
  assert.ok(life.dip())
  life.cancel()
  assert.equal(state().wallet,100)
  for(const extra of [true,false])for(const dipped of [true,false]){
    life.interact(p)
    assert.ok(!life.stir()&&!state().dipped)
    if(extra)life.garnish()
    if(dipped){
      assert.ok(life.dip())
      assert.equal(life.dip(),false)
      let frames=0,contact=0
      while(state().dipping&&frames<20){
        life.update(life.frameStep(20),0)
        if(state().prompt.includes('蘸进鱼汤'))contact++
        frames++
      }
      assert.ok(contact>=2&&frames<20)
      assert.ok(life.dip())
      life.update(.01,0)
      assert.ok(state().repeated)
    }
    life.interact(p)
    assert.equal(state().dipped,dipped)
    assert.equal(life.dip(),false)
    life.cancel()
  }
  const {bag}=state()
  assert.equal(new Set(bag.map(f=>f.key)).size,4)
  for(const {key,name} of bag){
    assert.ok(life.eat(key))
    assert.equal(!!state().snack.dipped,name.includes('已蘸汤'))
    assert.equal(!!state().snack.extra,name.includes('加油条'))
    assert.ok(!life.eat(key))
  }
  assert.equal(state().wallet,44)
  assert.equal(state().bag.length,0)
})

test('蘸汤时左手与油条同动，波源在浸入点，蘸过的部分颜色保留到背包取食',canvas(()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const update=streetscape(scene,lit,footprints(),{lamps:{value:1}},lit)
  const item=byId.get('soup'),[x,z]=item.point,anchor=V(x,3,z)
  camera.position.set(x-1.32,3.67,z)
  const plate=scene.getObjectByName('出餐 · soup')
  const bread=plate.getObjectByName('糊汤粉 · 油条')
  const left=plate.parent.getObjectsByProperty('name','摊主 · 扣住器皿')[0]
  const stock=plate.getObjectByName('糊汤粉 · 胡椒鱼汤')
  const color=node=>node.children[0].geometry.attributes.color.array.slice()
  const dry=color(bread)
  let wetFrames=0
  for(let i=0;i<=160;i++){
    const age=dipDuration*i/160,state=dippingPose(age)
    update(camera,anchor,age,17,true,{phase:'order',item,extra:true,dipped:true,dipAge:age,age})
    near(bread.localToWorld(V(0,0,.302)).distanceTo(plate.localToWorld(state.tip.clone())))
    if(state.weight===1)near(left.getWorldPosition(V()).distanceTo(bread.localToWorld(V(-.025,.003,.031))),0,.001)
    const {centre,contact}=stock.material.uniforms
    if(state.tip.y<.164){
      wetFrames++
      near(state.wave.y,.164)
      near(centre.value.x,state.wave.x)
      near(centre.value.y,state.wave.z)
      assert.ok(contact.value>.5&&centre.value.length()<.18)
    }
  }
  assert.ok(wetFrames>20)
  const wet=color(bread)
  assert.notDeepEqual(wet,dry)
  const held=meal(new T.Group(),lit,'soup',true,false,true)
  held.pose(.79)
  assert.deepEqual(color(held.plate.getObjectByName('糊汤粉 · 油条')),wet)
  update(camera,anchor,4,17,true,{phase:'order',item,age:0})
  assert.deepEqual(color(bread),dry)
}))

import {skyLightDirections} from '../src/environment.js'

test('昼夜循环主光源连续过渡，太阳和月亮的方向独立，水面与天空共享月位',()=>{
  let previous=skyLightDirections(0)
  for(let i=1;i<=14400;i++){
    const state=skyLightDirections(i/600)
    near(state.solar.length(),1)
    near(state.key.length(),1)
    assert.ok(previous.key.angleTo(state.key)<.008)
    assert.ok(state.key.y>0)
    if(state.night===1)near(state.key.distanceTo(state.moon))
    if(state.night===0)near(state.key.distanceTo(state.solar))
    if(state.night>.7&&state.night<1)assert.ok(state.moon.angleTo(state.solar)>.5)
    previous=state
  }
  near(previous.key.distanceTo(skyLightDirections(0).key))
})
