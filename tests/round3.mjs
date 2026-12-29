import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {MeshStandardMaterial,Scene,Vector3,PerspectiveCamera} from 'three'
import {byId,stops,foodStalls,districts,footprints,onStreet} from '../src/streets.js'
import {passage,transferSeconds,distanceFraction} from '../src/passage.js'
import {sampleRoute,transport} from '../src/transit.js'
import {createLife} from '../src/life.js'
import {pedestrian,streetscape} from '../src/streetscape.js'
import {explorer} from '../src/explorer.js'
import {cityWalkable} from '../src/routes.js'
import {vehicles} from '../src/suspension.js'
import {dish} from '../src/cuisine.js'

const material=new MeshStandardMaterial()
const close=(a,b,tolerance=.001)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)
const riding=(item,progress)=>({item,traveling:true,progress,phase:'riding',waiting:1})
function canvas(fn){
  const ctx={fillRect(){},strokeRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{return fn()}finally{delete globalThis.document}
}

test('六条线路的进出站时间、开门和轨迹一致，行驶时车门与跳板关闭',()=>{
  for(const item of stops){
    const beginning=sampleRoute(item,0)
    const end=sampleRoute(item,1)
    let prior=0
    for(let i=0;i<=500;i++){
      const p=i/500
      const {doors,passenger,speed,move}=passage(riding(item,p))
      assert.ok(move>=prior)
      close(move+distanceFraction(item,1-p),1)
      assert.ok(speed>=0&&speed<=1)
      if(speed>0){
        close(doors,0)
        close(passenger,1)
      }
      if(passenger<.52)close(doors,1)
      if(p*item.duration<=transferSeconds)close(beginning.position.distanceTo(sampleRoute(item,p).position),0)
      if((1-p)*item.duration<=transferSeconds)close(end.position.distanceTo(sampleRoute(item,p).position),0)
      prior=move
    }
    for(const waiting of [0,.5,.75,.9,1]){
      const start=passage({phase:'waiting',progress:0,item,waiting})
      if(waiting<.72)close(start.doors,0)
      if(waiting===1)close(start.doors,1)
    }
  }
})

test('上下车的两端均对准站台，跳板两端高度连续，站名随往返切换',()=>canvas(()=>{
  const scene=new Scene(),travel=transport(scene,material)
  for(const item of stops){
    for(const p of [0,1]){
      const stop=p?byId.get(item.destinationId):item
      const pose=travel({...riding(item,p),phase:p?'arrived':'boarding'},0)
      pose.scene.updateMatrixWorld(true)
      const named=name=>pose.scene.getObjectByName(name)
      const vehicle=item.kind==='bus'?named('公交 · 低地板客车'):named('江城号 · 双层轮渡')
      if(item.kind==='ferry'){
        const plank=named('轮渡登船板')
        assert.equal(plank.visible,true)
        const end=plank.localToWorld(new Vector3(0,0,2.46))
        close(end.y,1.86,.01)
        close(end.z,stop.point[1],.02)
        close(Math.abs(end.x-stop.point[0]),1.65,.02)
        const landing=onStreet(end.x,end.z)
        assert.equal(landing?.type,'wood')
        close(landing.height,end.y,.01)
        const mid=plank.localToWorld(new Vector3(0,0,2.31))
        assert.equal(onStreet(mid.x,mid.z),undefined)
        close(plank.localToWorld(new Vector3()).y,1.01)
      }else if(item.kind==='bus'){
        const doors=vehicle.children.filter(n=>n.name==='公交车门')
        const open=doors.filter(n=>Math.abs(n.position.z)>1)
        assert.equal(open.length,2)
        const threshold=vehicle.localToWorld(new Vector3(Math.sign(open[0].position.x)*1.24,.41,0))
        close(Math.hypot(threshold.x-stop.point[0],threshold.z-stop.point[1]),1.86,.02)
      }else{
        const leaves=pose.scene.children.filter(n=>n.name==='地铁车门')
        assert.equal(leaves.filter(n=>Math.abs(n.position.z)>1).length,2)
        assert.ok(named('站台灯箱').visible)
        const active=pose.scene.children.filter(n=>n.visible&&n.name.startsWith('导向 · '))
        assert.deepEqual(active.map(n=>n.name),['导向 · '+item.destinationName])
      }
      const orange=(item.kind==='metro'?pose.scene:vehicle).getObjectByName('乘客 · 橙色冲锋衣')
      const atDoor=orange.position.y
      travel(riding(item,.5),0)
      assert.ok(orange.position.y<atDoor-.1)
      if(item.kind==='ferry')assert.equal(named('轮渡登船板').visible,false)
    }
  }
}))

test('双向桥下镜头不穿铁路层、桥墩或悬索桥门架',()=>canvas(()=>{
  const travel=transport(new Scene(),material)
  for(const item of stops.filter(s=>s.kind==='ferry'||s.line==='401 路')){
    for(let i=0;i<=600;i++){
      const {eye,target,anchor}=travel(riding(item,i/600),i/30)
      for(let j=0;j<=16;j++){
        const ray=eye.clone().lerp(target,j/16)
        if(item.kind==='ferry'&&Math.abs(ray.z)<3.1){
          assert.ok(ray.y<5.46,'铁路桥面 '+ray.toArray())
          assert.ok(Math.abs(ray.x+12)<4.76,'桥墩 '+ray.toArray())
        }
        if(item.kind==='bus'&&Math.abs(ray.x-11)<78){
          assert.ok(Math.abs(ray.z-112)<2.86,'桥塔 '+ray.toArray())
          assert.ok(ray.y>9.77,'路面 '+ray.toArray())
        }
      }
      assert.ok(eye.distanceTo(target)>1)
      assert.ok(Number.isFinite(anchor.x))
    }
  }
}))

test('八个摊位的餐品、消费反馈、饱和体力与重复输入',()=>{
  const scene=new Scene()
  const shapes=new Set()
  for(const item of foodStalls){
    const mesh=dish(scene,material,item.id).children[0]
    mesh.geometry.computeBoundingBox()
    const {min,max}=mesh.geometry.boundingBox
    assert.ok(min.y>=-.001&&max.y<.5)
    shapes.add(mesh.geometry.index.count)
    const [x,z]=item.approach,p={x,z}
    const life=createLife()
    life.interact(p);life.interact(p)
    assert.equal(life.phase,'served')
    life.cancel()
    assert.ok(life.eat(item.id))
    assert.equal(life.state(p).snack,item)
    life.update(1.9,0)
    assert.equal(life.state(p).snack,null)
    assert.equal(life.eat(item.id),false)
    assert.equal(life.state(p).wallet,100-item.price)
  }
  assert.equal(shapes.size,7)
})

test('七条街排队保持间距，掉头不瞬移，避开玩家与摊位',()=>canvas(()=>{
  const obstacles=footprints(),scene=new Scene()
  const update=streetscape(scene,material,obstacles,{lamps:{value:.7}},material)
  for(const d of districts){
    const [x,z]=d.point
    const player=new Vector3(x+.65,1.86,z+1.35)
    const camera=new PerspectiveCamera()
    camera.position.copy(player)
    update(camera,player,3,18,true)
    for(let j=0;j<4;j++){
      let prev
      for(let i=0;i<560;i++){
        const pose=pedestrian(x,z,j,i*.05,player,obstacles)
        assert.ok(!obstacles.height(pose.x,pose.z,.2),d.id+' pedestrian '+j)
        if(i%28===0)for(const offset of [-.7,-.3,0,.3,.7]){
          const other={x:pose.x+offset,z:pose.z}
          if(obstacles.height(other.x,other.z,.3))continue
          const passing=pedestrian(x,z,j,i*.05,other,obstacles)
          assert.ok(Math.abs(passing.x-other.x)>=.59,'让路间距 '+d.name+' '+j)
          assert.ok(!obstacles.height(passing.x,passing.z,.225))
        }
        if(j===0){
          const next=pedestrian(x,z,1,i*.05,player,obstacles)
          assert.ok(pose.z-next.z>.8)
        }
        if(prev){
          assert.ok(Math.hypot(pose.x-prev.x,pose.z-prev.z)<.135)
          assert.ok(Math.abs(pose.yaw-prev.yaw)<.31)
        }
        prev=pose
      }
    }
  }
}))

test('借车转向、刹车、回桩还车和再次骑行',()=>canvas(()=>{
  const keys=new Set(),obstacles=footprints()
  const player=explorer(new Scene(),new PerspectiveCamera(55,1.5,.09,2900),keys,obstacles,material)
  const life=createLife(),rack=byId.get('bike-zhong')
  player.spawn('city',rack)
  const tick=(n,...codes)=>{
    keys.clear()
    codes.forEach(c=>keys.add(c))
    for(let i=0;i<n;i++){
      player.update(i/60,1/60,life.state(player.position()))
      const {x,z}=player.position()
      assert.ok(cityWalkable(x,z,obstacles))
    }
  }
  const toggle=()=>{
    life.interact(player.position())
    player.setMobility(life.bike?'bike':'walk')
    tick(1)
    assert.equal(player.root.getObjectByName('共享单车').visible,life.bike)
  }
  toggle()
  tick(55,'KeyA')
  const origin=player.position().clone()
  tick(36,'KeyW')
  assert.ok(origin.distanceTo(player.position())>1)
  tick(24,'Space')
  assert.ok(player.speed<.01)
  assert.ok(player.walkTo(rack))
  tick(120)
  assert.equal(player.destination,null)
  toggle();toggle()
  assert.ok(life.bike)
}))

test('401 路双向通行时附近车流避让，远处车辆保留，车身车灯轨迹同步',()=>{
  const scene=new Scene(),animate=vehicles(scene,material,{})
  const [cars,lights,streaks]=scene.children
  const original=cars.count
  const point=new Vector3()
  for(const x of [-70,-40,0,44,90,44,0,-40,-70]){
    animate(.12,x)
    for(const mesh of scene.children)assert.equal(mesh.count,original)
    assert.deepEqual(cars.instanceMatrix.array,lights.instanceMatrix.array)
    assert.deepEqual(cars.instanceMatrix.array,streaks.instanceMatrix.array)
    let nearby=0,far=0
    for(let i=0;i<cars.count;i++){
      point.fromArray(cars.instanceMatrix.array,i*16+12)
      if(point.y<9.6)continue
      if(Math.abs(point.x-x)<9){
        nearby++
        assert.ok(point.z<112&&point.z>109.3)
      }
      if(Math.abs(point.x-x)>40&&point.z>112)far++
    }
    assert.ok(nearby&&far)
  }
  animate(.12,null)
  for(const mesh of scene.children)assert.equal(mesh.count,original)
})
