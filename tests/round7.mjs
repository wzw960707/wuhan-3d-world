import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V,tau,Batch} from '../src/build.js'
import {contactRing,exchangePose} from '../src/exchange.js'
import {districts,foodStalls,stops,footprints,byId} from '../src/streets.js'
import {streetEmblem} from '../src/frontages.js'
import {pedestrian,passing,followCrowd} from '../src/streetscape.js'
import {explorer} from '../src/explorer.js'
import {createLife,waitSeconds} from '../src/life.js'
import {passage} from '../src/passage.js'
import {sampleRoute,transport} from '../src/transit.js'
import {tower} from '../src/pagoda.js'

const near=(x,y,tolerance=.0001)=>assert.ok(Math.abs(x-y)<tolerance,x+' ≠ '+y)
const mat=new T.MeshStandardMaterial()
function canvas(fn){
  const ctx={fillRect(){},strokeRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>ctx})}
  try{return fn()}finally{delete globalThis.document}
}

test('楼阁三档距离与三角形预算，保留题匾、屋脊高度和飞檐轮廓',()=>canvas(()=>{
  for(const chu of [false,true]){
    const lod=tower(new T.Scene(),mat,chu),camera=new T.PerspectiveCamera()
    lod.updateMatrixWorld(true)
    assert.equal(lod.levels.length,3)
    const counts=lod.levels.map(({object})=>object.children.reduce((sum,o)=>sum+o.geometry.index.count/3,0))
    assert.ok(counts[0]>counts[1]*2&&counts[1]>counts[2],String(counts))
    const bounds=lod.levels.map(({object})=>new T.Box3().setFromObject(object).getSize(V()))
    near(bounds[1].y,bounds[0].y,.1)
    assert.ok(bounds[1].x>bounds[0].x*.93)
    for(const [i,distance] of [17,64,205,62,18].entries()){
      camera.position.copy(lod.position).add(V(0,0,distance))
      camera.updateMatrixWorld()
      lod.update(camera)
      assert.equal(lod.getCurrentLevel(),[0,1,2,1,0][i])
      assert.equal(lod.levels.filter(({object})=>object.visible).length,1)
      assert.equal(lod.children.filter(o=>o.isMesh&&o.material.map&&o.visible).length,4)
    }
  }
}))

test('七种街巷挂饰位于通行净空以上，牌面没有遮挡文字',()=>{
  const shapes=new Set()
  for(const d of districts){
    const b=new Batch(new T.Scene(),d.name)
    streetEmblem(b,d)
    const [x,z]=d.point
    for(let i=0;i<b.vertices.length;i+=3){
      const [u,y,v]=b.vertices.slice(i,i+3)
      assert.ok(y>4.22&&Math.abs(u-x)<2.8)
      if(Math.abs(u-x)<1.527&&Math.abs(y-5.16)<.38)assert.ok(v<z-4.12&&v>z-4.14)
    }
    shapes.add(b.vertices.map((v,i)=>Math.round(1000*(v-[x,0,z][i%3]))).join())
  }
  assert.equal(shapes.size,7)
})

test('穿过行人和排队顾客时逐帧检查转向、步幅、会车和让行距离',()=>{
  const walls=footprints(),dt=1/60
  for(const {point:[x,z],name} of districts){
    let previous
    for(let i=0;i<=1800;i++){
      const t=i*dt
      const player={x:x-.5+2.35*Math.sin(t*1.29),z:z-.36+2*Math.cos(t*.948)}
      const poses=[0,1,2,3].map(j=>pedestrian(x,z,j,t+(j<2?0:j*5.9),player,walls))
      passing(poses,x,player,walls)
      followCrowd(poses,previous,dt,player,walls)
      for(const [j,p] of poses.entries()){
        const label=[name,i,j].join(' ')
        assert.ok(!walls.height(p.x,p.z,.22),label+' 障碍')
        assert.ok(Math.hypot(p.x-player.x,p.z-player.z)>.608,label+' 让行')
        if(previous){
          const prev=previous[j]
          assert.ok(Math.abs(prev.yaw-p.yaw)<.088,label+' 转向')
          const step=Math.hypot(prev.x-p.x,prev.z-p.z)
          assert.ok(step<.08,label+' 步幅 '+step)
        }
      }
      for(const j of [0,2]){
        const a=poses[j],b=poses[j+1]
        const gap=Math.hypot(a.x-b.x,a.z-b.z)
        assert.ok(gap>(j?.77:.64),name+' '+i+' '+j+' 间距 '+gap)
      }
      previous=poses
    }
  }
})

test('八份餐点的接餐手套在器皿外缘弯曲，手指落在实际接触高度',()=>{
  for(const item of foodStalls){
    const {id}=item,{points,thumb}=contactRing(id)
    const {receive,y,z}=exchangePose(id,.91)
    const tips=[...points,thumb].map(p=>p.add(receive).sub(V(0,y,z)))
    for(const p of tips){
      const bowl=['noodles','hotdry','soup'].includes(id)
      const r=id==='soda'?.08:bowl?.093+(p.y-.018)*.1/.128:.183+.052*(p.y-.001)/.036
      near(Math.hypot(p.x,p.z)-.011,r)
      assert.ok(p.y>.012&&p.y<(id==='soda'?.27:bowl?.13:.037))
    }
    assert.ok(tips[4].x<tips[0].x&&tips[3].x>0)
  }
})

test('停车进食时保留单车、两脚着地、瓶口贴唇，重新骑行时收回餐具',()=>canvas(()=>{
  const keys=new Set(),player=explorer(new T.Scene(),new T.PerspectiveCamera(55,1.5,.09,2900),keys,footprints(),mat)
  const bike=player.root.getObjectByName('共享单车')
  player.setMobility('bike')
  for(const snack of foodStalls){
    keys.clear()
    player.spawn('city',snack)
    const start=player.position().clone()
    const wheels=bike.getObjectsByProperty('name','车轮')
    const angle=wheels[0].rotation.x
    for(let i=0;i<36;i++){
      const age=i/20
      player.update(age,.05,{snack,age})
      assert.ok(bike.visible)
      assert.equal(wheels[0].rotation.x,angle)
      near(start.distanceTo(player.position()),0)
      const local=(node,p=V())=>player.root.worldToLocal(node.localToWorld(p))
      const boots=player.root.getObjectsByProperty('name','探索者 · 鞋底')
      assert.equal(boots.length,2)
      for(const boot of boots)for(const z of [-.08,.175]){
        const p=local(boot,V(0,-.102,z))
        near(p.y,0)
        assert.ok(Math.abs(p.x)>.187)
      }
      if(i===18&&snack.id==='soda'){
        const lip=local(player.root.getObjectByName('唇口')).add(V(0,0,.007))
        near(lip.distanceTo(local(player.root.getObjectByName('出餐 · soda'),V(0,.409,0))),0,.003)
      }
    }
    keys.add('KeyW')
    player.update(2,.05,{snack:null})
    assert.ok(!player.root.getObjectByName('出餐 · '+snack.id).visible)
    assert.ok(bike.visible&&wheels[0].rotation.x!==angle)
  }
}))

test('所有方向慢帧候乘可见半开门，免费取消仍可再次登乘',()=>{
  for(const item of stops){
    const [x,z]=item.approach,p={x,z},life=createLife()
    for(const cancel of [true,false]){
      life.interact(p)
      let partial=false
      for(let i=0;i<12&&life.phase==='waiting';i++){
        life.update(life.frameStep(9),0)
        const s=life.state(p),motion=passage(s)
        if(motion.doors>.15&&motion.doors<.85){
          partial=true
          near(motion.move,0)
          assert.ok(s.age>=.72*waitSeconds)
          if(cancel){life.cancel();break}
        }
      }
      assert.ok(partial)
      assert.equal(life.state(p).wallet,100)
      assert.equal(life.phase,cancel?'walk':'boarding')
    }
    life.interact(p);life.interact(p)
    near(life.state(p).wallet,100-item.fare)
  }
})

test('401 双向过弯时前轮、方向盘与司机双手同步，521 保持直行',()=>canvas(()=>{
  const scene=new T.Scene(),travel=transport(scene,mat)
  const bus=scene.getObjectByName('公交 · 低地板客车')
  const palms=bus.getObjectByName('公交司机').getObjectsByProperty('name','手掌')
  const wheel=bus.getObjectByName('方向盘')
  assert.equal(palms.length,2)
  for(const item of stops.filter(s=>s.kind==='bus')){
    let turns=0
    for(let j=0;j<=200;j++){
      const progress=j/200
      travel({traveling:true,phase:'riding',progress,item},j/10)
      const {steering}=sampleRoute(item,progress)
      for(const tire of bus.getObjectsByProperty('name','公交 · 轮毂'))
        near(tire.rotation.y,tire.position.z>0?steering:0)
      if(Math.abs(steering)>.1)turns++
      for(const palm of palms){
        const p=wheel.worldToLocal(palm.getWorldPosition(V()))
        near(p.y,-p.z)
        near(p.length(),.197,.002)
      }
    }
    assert.ok(item.line==='401 路'?turns>10:turns===0)
  }
}))

test('地铁站台门框随站台离开，吊环等长并随起步和减速反向摆动',()=>canvas(()=>{
  const travel=transport(new T.Scene(),mat)
  for(const item of stops.filter(s=>s.kind==='metro')){
    const directions=[]
    for(const progress of [0,.255,.5,.745,1]){
      const {scene}=travel({item,progress,phase:'riding',traveling:true},0)
      const wall=scene.getObjectByName('站台灯箱')
      const frame=wall.getObjectByName('站台 · 固定门框')
      assert.ok(frame&&frame.parent===wall)
      assert.equal(wall.visible,progress!==.5)
      for(const panel of scene.getObjectsByProperty('name','站台屏蔽门')){
        assert.equal(panel.parent,wall)
        if(!progress||progress===1)assert.ok(Math.abs(panel.position.z)-.636>1.27)
      }
      const handles=scene.getObjectByName('地铁 · 吊环')
      const pivot=handles.localToWorld(V(.64,0,.865)),end=handles.localToWorld(V(.64,-.43,.865))
      near(pivot.y,2.36);near(pivot.z,.865);near(pivot.distanceTo(end),.43)
      directions.push(Math.sign(end.z-pivot.z))
    }
    assert.deepEqual(directions,[0,1,0,-1,0])
  }
}))

test('双向轮渡横摇时艏浪和尾迹停留在水面，停靠后消退',()=>canvas(()=>{
  const scene=new T.Scene(),travel=transport(scene,mat)
  const boat=scene.getObjectByName('江城号 · 双层轮渡')
  const wash=boat.getObjectByName('轮渡 · 船艏浪')
  const planes=boat.children.filter(o=>o.material?.uniforms?.speed===wash.material.uniforms.speed)
  assert.equal(planes.length,2)
  for(const id of ['ferry-zhonghua','ferry-wuhan'])for(let j=0;j<=80;j++){
    const item=byId.get(id),progress=j/80
    travel({item,progress,phase:'riding',traveling:true},j*tau/13)
    for(const plane of planes)for(const x of [-3,0,3]){
      near(plane.localToWorld(V(x,0,.04)).y,plane===wash?.078:.13)
    }
    if(j===0||j===80)near(wash.material.uniforms.speed.value,0)
  }
}))
