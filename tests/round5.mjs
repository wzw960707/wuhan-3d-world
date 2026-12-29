import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {mirrorReusable} from '../src/environment.js'
import {vehicles} from '../src/suspension.js'
import {foodStalls,stops,byId,districts,footprints} from '../src/streets.js'
import {createLife,waitSeconds} from '../src/life.js'
import {transport} from '../src/transit.js'
import {passage} from '../src/passage.js'
import {gangway,landing,plankHeight} from '../src/gangway.js'
import {streetscape,pedestrian} from '../src/streetscape.js'
import {meal} from '../src/cuisine.js'
import {distribution} from './probe.mjs'

const mat=new T.MeshStandardMaterial()
const near=(a,b,margin=.00001)=>assert.ok(Math.abs(a-b)<margin,a+' ≠ '+b)
function canvas(fn){
  const ctx={fillRect(){},strokeRect(){},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{return fn()}finally{delete globalThis.document}
}
const at=({approach:[x,z]})=>({x,z})

test('八个摊位的免费加料随订单保存，同款原味和加料版可独立取用',()=>{
  for(const item of foodStalls){
    const life=createLife(),p=at(item),state=()=>life.state(p)
    life.garnish()
    assert.ok(!state().extra)
    life.interact(p);life.garnish();life.cancel()
    assert.equal(state().wallet,100)
    for(const extra of [true,false,true]){
      life.interact(p)
      assert.ok(!state().extra)
      if(extra)life.garnish()
      life.interact(p);life.garnish()
      assert.equal(state().extra,extra)
      if(extra)assert.ok(state().prompt.includes(item.garnish))
      life.cancel()
    }
    const [added,plain]=state().bag
    assert.deepEqual([added.count,plain.count],[2,1])
    assert.equal(plain.key,item.id)
    assert.ok(added.name.includes(item.garnish))
    assert.ok(life.eat(plain.key))
    assert.equal(state().snack,item)
    assert.equal(life.eat(plain.key),false)
    for(let i=0;i<2;i++){
      assert.ok(life.eat(added.key))
      assert.equal(state().snack.extra,true)
      const group=new T.Group()
      meal(group,mat,item.id,true).pose(.9)
      assert.ok(group.getObjectByName('加料 · '+item.id))
    }
    assert.ok(!life.eat(added.key))
    assert.equal(state().wallet,100-item.price*3)
    assert.equal(state().bag.length,0)
  }
})

test('长帧不跨过上下车和进食，所有行程仍会到达并只扣一次费用',()=>{
  for(const stop of stops){
    const life=createLife(),p=at(stop)
    life.interact(p);life.update(waitSeconds,0);life.interact(p)
    let board=0,exit=0
    for(let i=0;i<60&&life.phase==='riding';i++){
      const {age}=life.state(p)
      if(age<2)board++
      if(age>=stop.duration-2)exit++
      life.update(life.frameStep(8),0)
    }
    assert.equal(life.phase,'arrived')
    assert.ok(board>=6&&exit>=6)
    assert.equal(life.state(p).wallet,100-stop.fare)
    assert.equal(life.interact(p),byId.get(stop.destinationId))
    const food=at(foodStalls[0])
    life.interact(food);life.interact(food);life.interact(food)
    for(let i=0;i<3;i++)life.update(life.frameStep(4),0)
    near(life.state(food).age,.9)
    assert.ok(life.state(food).snack)
  }
})

test('登船与离船逐帧采样实际鞋底和旋转后扶手，鞋底贴坡且手掌接触栏杆',()=>canvas(()=>{
  const scene=new T.Scene(),travel=transport(scene,mat)
  const boat=scene.getObjectByName('江城号 · 双层轮渡')
  const rider=boat.getObjectByName('乘客 · 橙色冲锋衣')
  const ramp=boat.getObjectByName('轮渡登船板')
  const local=(node,p)=>boat.worldToLocal(node.localToWorld(p))
  for(const item of stops.filter(item=>item.kind==='ferry'))for(const end of [0,1]){
    let contacts=0
    for(let i=0;i<=200;i++){
      const progress=end+(end?-1:1)*i*.01/item.duration
      travel({item,progress,traveling:true,phase:'riding',waiting:1},0)
      boat.updateMatrixWorld(true)
      const d=Math.abs(rider.position.z)
      if(d<gangway.lip-.3||d>landing+.2)continue
      assert.equal(ramp.scale.z,1)
      let gap=Infinity
      for(const leg of rider.children.filter(n=>n.name==='大腿')){
        const foot=leg.getObjectByName('鞋底')
        foot.children[0].geometry.computeBoundingBox()
        const {min,max}=foot.children[0].geometry.boundingBox
        for(const x of [min.x,max.x])for(let k=0;k<=24;k++){
          const p=local(foot,V(x,min.y,T.MathUtils.lerp(min.z,max.z,k/24)))
          gap=Math.min(gap,p.y-plankHeight(p.z))
        }
      }
      assert.ok(gap>-.001&&gap<.002,item.id+' sole '+gap)
      if(d<gangway.lip+.23||d>landing-.16)continue
      const side=end?gangway.side:-gangway.side
      const point=z=>local(ramp,V(side,gangway.rail,z))
      const rail=new T.Line3(point(0),point(gangway.length))
      const gaps=rider.children.filter(n=>n.name==='上臂').map(arm=>{
        const glove=local(arm.getObjectByName('前臂'),V(0,-.326,0))
        return glove.distanceTo(rail.closestPointToPoint(glove,true,V()))
      })
      near(Math.min(...gaps),0,.002)
      contacts++
    }
    assert.ok(contacts>=40)
  }
}))

test('十二个线路方向落座和起身转向连续，车轮随行驶旋转，踏板在行车前收回',()=>canvas(()=>{
  const scene=new T.Scene(),travel=transport(scene,mat)
  for(const item of stops)for(const end of [0,1]){
    let prior
    for(let i=0;i<=200;i++){
      const progress=end+(end?-1:1)*i*.01/item.duration
      const view=travel({item,progress,traveling:true,phase:'riding',waiting:1},0)
      const root=item.kind==='metro'?view.scene:scene.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const rider=root.getObjectByName('乘客 · 橙色冲锋衣')
      if(prior)assert.ok(prior.angleTo(rider.quaternion)<.22,item.id+' at '+i)
      prior=rider.quaternion.clone()
      if(item.kind==='bus')assert.equal(root.getObjectByName('公交 · 伸缩踏板').visible,passage({phase:'riding',progress,item}).doors>.01)
    }
    if(item.kind==='bus'){
      const wheel=scene.getObjectByName('公交 · 轮毂')
      const angle=wheel.rotation.x
      travel({item,progress:.54,traveling:true,phase:'riding',waiting:1},0)
      assert.ok(Math.abs(wheel.rotation.x-angle)>10)
      assert.equal(scene.getObjectByName('公交 · 伸缩踏板').visible,false)
    }
  }
}))

test('七条街的交接错时，店面玻璃与加料受视角和订单控制',()=>canvas(()=>{
  const scene=new T.Scene(),obstacles=footprints(),camera=new T.PerspectiveCamera()
  const update=streetscape(scene,mat,obstacles,{lamps:{value:.45}},mat)
  for(const d of districts){
    const [x,z]=d.point
    const booths=scene.getObjectByName(d.name).children.filter(n=>n.isLOD)
    assert.ok(booths.length)
    for(const shop of booths){
      const pane=shop.levels[0].object.getObjectByName('通透橱窗')
      assert.equal(pane.children[0].material.transparent,true)
      assert.ok(!shop.levels[1].object.getObjectByName('通透橱窗'))
    }
    const item=byId.get(d.food)
    const player=V(x+.65,1.86,z+1.35)
    camera.position.copy(player)
    for(const extra of [true,false]){
      update(camera,player,2,17.5,true,{phase:'order',item,extra})
      assert.equal(scene.getObjectByName('加料 · '+item.id).visible,extra)
    }
    for(const [j,time] of [[0,8.6],[1,13.49]]){
      const pose=(i,t)=>pedestrian(x,z,i,t,player,obstacles)
      assert.equal(pose(j,time).pay,1)
      assert.equal(pose(1-j,time).pay,0)
      assert.equal(pose(j,time+1.45).pickup,1)
      assert.equal(pose(j,time+2.25).carry,1)
    }
  }
}))

test('相机外的车辆不提交，回到视野后同步恢复；连续镜头有限度重用倒影',()=>{
  const scene=new T.Scene(),advance=vehicles(scene,mat,{lamps:{value:1}})
  const camera=new T.PerspectiveCamera(50,1.5,.09,2900)
  const n=scene.children[0].count
  camera.position.set(280,16,-155);camera.lookAt(310,4,-173)
  advance(.12,null,camera)
  assert.ok(scene.children.every(m=>m.count===0))
  camera.position.set(87,15,112);camera.lookAt(14,18,112)
  advance(.12,null,camera)
  const [body,lights,trails]=scene.children
  assert.ok(body.count>0&&body.count<n)
  assert.equal(body.count,lights.count)
  assert.equal(trails.count,lights.count)
  assert.deepEqual(body.instanceMatrix.array,lights.instanceMatrix.array)
  const eye=camera.position.clone(),rotation=camera.quaternion.clone()
  camera.position.x+=1
  assert.ok(mirrorReusable(camera,eye,rotation,0,true))
  assert.ok(!mirrorReusable(camera,eye,rotation,2,true))
  camera.rotateY(.18)
  assert.ok(!mirrorReusable(camera,eye,rotation,0,true))
  camera.quaternion.copy(rotation)
  camera.position.x+=12
  assert.ok(!mirrorReusable(camera,eye,rotation,0,true))
  assert.deepEqual(distribution([4,1,2,3]),{median:2,p95:4})
  assert.equal(distribution([]),null)
})
