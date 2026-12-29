import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V,Batch} from '../src/build.js'
import {foodStalls,districts,stops,byId,footprints} from '../src/streets.js'
import {exitWalks,walkLength,clearStep} from '../src/walk.js'
import {explorer} from '../src/explorer.js'
import {createLife} from '../src/life.js'
import {transport} from '../src/transit.js'
import {passage} from '../src/passage.js'
import {sodaLevel,liquidFraction} from '../src/soda.js'
import {dishView} from '../src/exchange.js'
import {laneSign,laneStops,eaveBell} from '../src/alley.js'
import {city} from '../src/city.js'
import {egrets,flightPose,flights} from '../src/egrets.js'
import {land} from '../src/ground.js'
import {duration,sampleFilm} from '../src/cinema.js'
import {dish,garnish} from '../src/cuisine.js'

const near=(a,b=0,epsilon=.00001)=>assert.ok(Math.abs(a-b)<epsilon,a+' ≠ '+b)
const lit=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
function canvas(fn){
  const ctx={fillText(){},fillRect(){},strokeRect(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>ctx})}
  try{fn()}finally{delete globalThis.document}
}

test('12 个站台分别接续两条步行路线，绕开楼体，复用路线不丢航点，不预扣下一程',()=>canvas(()=>{
  const walls=footprints()
  city(new T.Scene(),lit,{},lit,walls)
  const player=explorer(new T.Scene(),new T.PerspectiveCamera(),new Set(),walls,lit)
  for(const stop of stops){
    const [x,z]=stop.approach
    const life=createLife()
    life.interact({x,z})
    life.update(6,0)
    life.interact({x,z})
    life.update(stop.duration,0)
    const platform=life.interact({x,z})
    const walks=exitWalks(platform,walls)
    assert.equal(walks.length,2,platform.name)
    assert.equal(walks[0].item.kind,'food')
    assert.ok(['bus','metro','ferry','bike'].includes(walks[1].item.kind))
    assert.notEqual(walks[1].item.kind,stop.kind)
    for(const {item,metres,path} of walks){
      let [u,v]=platform.approach
      const size=path.length
      for(const q of path){
        assert.ok(clearStep(u,v,...q,walls))
        u=q[0];v=q[1]
      }
      player.spawn('city',platform)
      assert.ok(player.walkTo(item,path))
      let remaining=walkLength(player.position(),player.path)
      assert.equal(Math.ceil(remaining),metres)
      for(let j=0;j<600&&player.destination;j++){
        player.update(j/20,.05,{})
        const length=walkLength(player.position(),player.path??[])
        assert.ok(length<remaining)
        remaining=length
      }
      assert.equal(path.length,size)
      near(remaining)
      assert.equal(life.state(player.position()).item,item)
      assert.equal(life.state(player.position()).wallet,100-stop.fare)
      assert.equal(life.phase,'walk')
    }
  }
}))

test('车船通行箭头在门和跳板到位后显示，先向外再向内，到站指向出口',()=>canvas(()=>{
  const travel=transport(new T.Scene(),lit)
  for(const item of stops)for(const [phase,progress,waiting] of [
    ['waiting',0,.75],['waiting',0,.89],['boarding',0,1],['riding',.002,1],
    ['riding',.5,1],['riding',.998,1],['arrived',1,1]
  ]){
    const state={phase,item,progress,waiting,traveling:true}
    const {scene}=travel(state,2)
    const vehicle=item.kind==='bus'?scene.getObjectByName('公交 · 低地板客车'):
      item.kind==='ferry'?scene.getObjectByName('江城号 · 双层轮渡'):scene
    const markings=vehicle.getObjectByName('通道 · 地面导向')
    const motion=passage(state)
    assert.equal(markings.visible,motion.doors===1)
    if(!markings.visible)continue
    const outward=motion.end||phase==='waiting'
    const forward=V(0,0,1).applyQuaternion(markings.quaternion)
    const axis=item.kind==='ferry'?forward.z:forward.x*(item.kind==='bus'&&item.reverse?-1:1)
    near(axis,outward?1:-1)
    const {r,g}=markings.getObjectByProperty('isMesh',true).material.color
    assert.equal(g>r,motion.clear)
    const local=markings.localToWorld(V())
    if(item.kind==='ferry')near(markings.parent.worldToLocal(local).z,1.21)
    else near(vehicle.worldToLocal(local).y,item.kind==='metro'?.022:.422)
  }
}))

test('七条巷口双面站名和班线对应，檐铃支点不移动，铃舌在杯内独立摆动',()=>{
  for(const district of districts){
    const host=new T.Group(),b=new Batch(host,'街口'),labels=[]
    laneSign(b,district,(_,label,...args)=>{labels.push([label,args]);return {}})
    const stop=byId.get(laneStops[district.id])
    assert.equal(labels.length,2)
    assert.equal(labels[0][0],stop.name+' · '+stop.line)
    assert.equal(labels[0][0],labels[1][0])
    near(Math.abs(labels[0][1][6]-labels[1][1][6]),Math.PI)
    for(const side of [-1,1]){
      const holder=new T.Group()
      const swing=eaveBell(holder,lit,district,side,3)
      const bell=holder.children[0],tail=bell.getObjectByName('铃舌与纸笺')
      assert.ok(bell.userData.dynamic)
      const root=bell.position.clone(),start=tail.localToWorld(V(0,-.5,0))
      let distance=0
      for(let i=0;i<240;i++){
        swing(i/24)
        near(bell.position.distanceTo(root))
        const striker=bell.worldToLocal(tail.localToWorld(V(0,-.122,0)))
        assert.ok(Math.hypot(striker.x,striker.z)+.031<.105)
        distance=Math.max(distance,start.distanceTo(tail.localToWorld(V(0,-.5,0))))
      }
      assert.ok(distance>.16)
    }
  }
})

test('八摊实物近看，横竖屏和两端角度的完整器皿及加料都在取景内',()=>{
  const camera=new T.PerspectiveCamera()
  for(const item of foodStalls){
    const plate=dish(new T.Group(),lit,item.id)
    garnish(plate,lit,item.id)
    const [x,z]=item.point
    plate.position.set(x-.36,2.873,z)
    plate.rotation.y=-Math.PI/2
    plate.updateMatrixWorld(true)
    for(const aspect of [.462,1.5,2.3])for(const yaw of [-1,.13,1])for(const pitch of [0,1.2]){
      const {eye,target,fov}=dishView(item,aspect,yaw,pitch)
      camera.aspect=aspect;camera.fov=fov;camera.position.copy(eye)
      camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
      const p=V()
      plate.traverse(n=>{
        if(!n.isMesh||n.name==='汽水 · 液面')return
        const a=n.geometry.attributes.position
        for(let i=0;i<a.count;i++){
          p.fromBufferAttribute(a,i).applyMatrix4(n.matrixWorld).project(camera)
          if(Math.abs(p.x)>.985||Math.abs(p.y)>.985||Math.abs(p.z)>1)assert.fail(item.id+' '+p.toArray())
        }
      })
    }
  }
})

test('汽水瓶转至水平及倒倾时体积守恒，入口后余量平稳减少',()=>{
  for(let i=0;i<=200;i++){
    const tilt=-1.63*i/200
    for(const [time,fill] of [[0,.93],[.985,.788],[1.3,.646]]){
      near(liquidFraction(tilt,sodaLevel(tilt,time)),fill,.00012)
    }
  }
})

test('步行与停车开盖时左手扣住瓶盖，右手扶瓶，液面始终与重力垂直',()=>canvas(()=>{
  const player=explorer(new T.Scene(),new T.PerspectiveCamera(),new Set(),footprints(),lit)
  const item=byId.get('soda')
  for(const type of ['walk','bike']){
    player.spawn('city',item)
    player.setMobility(type)
    for(let i=0;i<180;i++){
      const age=i/100
      player.update(age,.01,{snack:{...item,extra:true},age})
      const root=player.root
      root.updateMatrixWorld(true)
      const cap=root.getObjectByName('汽水 · 瓶盖'),hand=root.getObjectByName('手套 · 开瓶')
      const top=root.getObjectByName('汽水 · 液面')
      const plate=root.getObjectByName('出餐 · soda')
      assert.ok(hand.visible&&plate.visible&&cap.visible)
      near(top.getWorldDirection(V()).distanceTo(V(0,1,0)))
      near(cap.getWorldPosition(V()).distanceTo(hand.localToWorld(V(.067,-.014,0))),0,.0005)
      const rim=plate.localToWorld(V(0,.409,0))
      const gap=cap.getWorldPosition(V()).distanceTo(rim)
      if(i<4)near(gap,.008)
      if(i>=20)assert.ok(gap>.055)
    }
    player.update(2,.01,{})
    for(const name of ['手套 · 开瓶','汽水 · 瓶盖'])assert.ok(!player.root.getObjectByName(name).visible)
  }
}))

test('三处白鹭编队全程在水面上空，间距、倾角与主镜头净空符合飞行路径',()=>{
  const scene=new T.Scene()
  const update=egrets(scene,lit)
  update(0)
  assert.equal(scene.children.length,flights.length)
  const prior=scene.children.map(m=>m.geometry.attributes.position.array.slice())
  update(1)
  for(const [i,m] of scene.children.entries()){
    assert.ok(m.userData.dynamic&&m.receiveShadow)
    const p=m.geometry.attributes.position
    assert.notDeepEqual(p.array,prior[i])
    for(let j=0;j<p.count;j++)assert.ok(m.geometry.boundingSphere.containsPoint(V().fromBufferAttribute(p,j)))
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
  }
  for(const f of flights){
    const centre=V(f.x,f.y,f.z)
    const camera=new T.PerspectiveCamera(47,1.5,.09,2900)
    let visible=0,minimum=Infinity
    for(let step=0;step<duration*15;step++){
      const t=step/15,target=V()
      const {fov,roll}=sampleFilm(t,camera.position,target)
      camera.fov=fov
      camera.updateProjectionMatrix()
      camera.lookAt(target);camera.rotateZ(roll);camera.updateMatrixWorld()
      const line=[]
      for(let i=0;i<5;i++){
        const {offset,bank}=flightPose(f,i,t)
        assert.equal(Math.sign(bank),Math.sign(f.rate))
        const p=offset.add(centre)
        assert.ok(p.y>5&&!land(p.x,p.z)&&Math.abs(p.z-112)>19,f.name)
        for(const bird of line)assert.ok(bird.distanceTo(p)>2.4)
        line.push(p)
        const d=camera.position.distanceTo(p)
        const screen=p.clone().project(camera)
        minimum=Math.min(minimum,d)
        if(d<105&&Math.max(Math.abs(screen.x),Math.abs(screen.y),Math.abs(screen.z))<1)visible++
      }
    }
    assert.ok(minimum>5&&visible>40,f.name+' '+minimum+' '+visible)
  }
})
