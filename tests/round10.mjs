import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {Batch,V} from '../src/build.js'
import {workshop,workByShop} from '../src/workshop.js'
import {stops,districts,shopPlots,byId} from '../src/streets.js'
import {passage} from '../src/passage.js'
import {transport} from '../src/transit.js'
import {gangway,landing,plankShoe} from '../src/gangway.js'
import {passenger,footfalls,sampleTransfer} from '../src/passenger.js'
import {createLife} from '../src/life.js'
import {meal,biteStage,biteLift} from '../src/cuisine.js'
import {tower} from '../src/pagoda.js'
import {CameraLOD,streetVisibility} from '../src/visibility.js'
import {crownPixels,groveSelection} from '../src/trees.js'

const mat=new T.MeshStandardMaterial({side:T.DoubleSide})
const near=(a,b,epsilon=.00001)=>assert.ok(Math.abs(a-b)<epsilon,a+' ≠ '+b)
function canvas(fn){
  const context={fillRect(){},strokeRect(){},fillText(){}}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>context})}
  try{return fn()}finally{delete globalThis.document}
}

test('32 家沿街店铺有八种经营动作，工具在门内，握点逐帧落在店员手中',()=>{
  const jobs=new Set()
  let count=0
  for(const d of districts)for(const {i,side} of shopPlots(d)){
    const name=d.shops[i+1+(side>0?3:0)]
    const parent=new T.Group(),b=new Batch(parent,'店面')
    const update=workshop(b,mat,name,d.ink,count++)
    const rig=parent.getObjectByName('店内 · '+name)
    const point=rig.getObjectByName('握点')
    const elbow=rig.getObjectByName('店员 · 小臂')
    assert.equal(point.parent.name,workByShop.get(name))
    jobs.add(point.parent.name)
    assert.equal(rig.userData.dynamic,true)
    const first=V(),bounds=new T.Box3()
    let movement=0
    for(let j=0;j<=160;j++){
      update(j/24,true)
      parent.updateMatrixWorld(true)
      const p=point.getWorldPosition(V())
      if(!j)first.copy(p)
      movement=Math.max(movement,p.distanceTo(first))
      const gap=p.distanceTo(elbow.localToWorld(V(0,-.321,0)))
      assert.ok(gap<.001,name+' '+gap)
      bounds.expandByObject(rig,true)
    }
    assert.ok(movement>.063,name+' '+movement)
    assert.ok(bounds.min.x>0&&bounds.max.x<.8&&bounds.max.z<-.46&&bounds.min.z> -1.7,name)
    update(0,false)
    assert.equal(rig.visible,false)
  }
  assert.equal(count,32)
  assert.equal(jobs.size,8)
})

test('双向上下坡和站台转角以弧长锁足，实测鞋底不随骨盆滑移，跳帧仍落在原处',()=>{
  const path=[[.43,gangway.pier,-7.04],[.43,gangway.pier,-landing],
    [.43,gangway.deck,-gangway.lip],[.49,gangway.deck,-3.98],[1.728,gangway.deck,-3.67]]
  for(const reverse of [false,true])for(const side of [-1,1]){
    const {root,pose}=passenger(new T.Scene(),mat)
    const feet=root.getObjectsByProperty('name','鞋底')
    let last,planted=0
    const at=j=>{
      const v=sampleTransfer(path,j/512*.89,reverse,0)
      const steps=footfalls(path,v,reverse,0,side)
      pose(v.x*side,v.y,v.z,v.yaw*side,0,v.stride,null,plankShoe,null,null,steps)
      root.updateMatrixWorld(true)
      return feet.map((shoe,i)=>{
        const foot=steps[i*2-1],p=shoe.getWorldPosition(V())
        near(p.x,foot.x)
        near(p.z,foot.z)
        near(p.y,plankShoe(foot.z,foot.yaw).height+foot.lift)
        return {planted:foot.lift<1e-10,tip:shoe.localToWorld(V(.0715,-.058,.1555))}
      })
    }
    for(let j=0;j<=512;j++){
      const sample=at(j)
      assert.ok(sample.some(f=>f.planted))
      if(last)sample.forEach((f,k)=>{
        if(!last[k].planted||!f.planted)return
        near(f.tip.distanceTo(last[k].tip),0)
        planted++
      })
      last=sample
    }
    assert.ok(planted>490)
    const before=at(177)
    at(500)
    at(177).forEach((foot,i)=>near(foot.tip.distanceTo(before[i].tip),0))
  }
})

test('十二方向关门和开门，手臂、手套与背包避开门扇、屏蔽门和升降栏',()=>canvas(()=>{
  const street=new T.Scene(),travel=transport(street,mat)
  for(const item of stops){
    let clearance=Infinity,checks=0
    const inspect=(phase,progress,waiting=1)=>{
      const state={traveling:true,phase,progress,waiting,item}
      const motion=passage(state)
      if(!motion.doors||motion.doors===1)return
      const {scene}=travel(state,0)
      const bus=item.kind==='bus',metro=item.kind==='metro'
      const vehicle=metro?scene:scene.getObjectByName(bus?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const leaves=vehicle.getObjectsByProperty('name',bus?'公交车门':metro?'地铁车门':'船端安全门')
      if(metro)leaves.push(...vehicle.getObjectsByProperty('name','站台屏蔽门'))
      const bounds=leaves.map(n=>new T.Box3().setFromObject(n,true))
      const companion=vehicle.getObjectByName('同行 · 上客')
      assert.equal(companion.userData.luggage,'pack')
      const actors=[companion,vehicle.getObjectByName('乘客 · 橙色冲锋衣')]
      const platform=scene.children.find(n=>n.name==='站台 · 客流'&&n.visible)||scene.getObjectByName('站台灯箱')
      actors.push(platform.getObjectByName(motion.end?'站台 · 候乘':'站台 · 下客'))
      for(const actor of actors){
        const point=V()
        actor.updateWorldMatrix(true,true)
        actor.traverseVisible(mesh=>{
          if(!mesh.isMesh)return
          const vertices=mesh.geometry.attributes.position
          for(let i=0;i<vertices.count;i++){
            point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld)
            for(const box of bounds)clearance=Math.min(clearance,box.distanceToPoint(point))
          }
        })
      }
      checks++
    }
    for(let i=0;i<=64;i++){
      inspect('waiting',0,.72+i*.0015)
      for(const end of [0,1])inspect('riding',end+(end?-1:1)*(1.34+i*.011)/item.duration)
    }
    assert.ok(checks>165)
    assert.ok(clearance>.025,item.id+' '+clearance)
  }
}))

test('两摊热干面与糊汤粉夹起时筷尖收紧，面束连接碗与唇口，碗内余量单调下降',()=>{
  for(const id of ['hotdry','noodles','soup']){
    const host=new T.Group(),snack=meal(host,mat,id,true)
    const strands=host.getObjectByName('面条')
    const sticks=['内','外'].map(s=>host.getObjectByName('竹筷 · '+s))
    const contents=host.getObjectByName('碗内余量'),extra=host.getObjectByName('加料 · '+id)
    let gap=Infinity,level=0,remaining=Infinity
    const centre=i=>{
      const position=strands.geometry.attributes.position
      const p=V()
      for(let k=0;k<6;k++)p.add(V().fromBufferAttribute(position,i*6+k))
      return strands.localToWorld(p.divideScalar(6))
    }
    for(let i=0;i<=180;i++){
      const age=i/100
      const {tip,bowl}=snack.pose(age)
      host.updateMatrixWorld(true)
      near(extra.position.y,contents.position.y)
      assert.ok(contents.position.y<=level)
      level=contents.position.y
      const ends=sticks.map((stick,k)=>stick.localToWorld(V(-.187,-.11,-.082+(k?1:-1)*.011)))
      const opening=ends[0].distanceTo(ends[1])
      if(i<=22)assert.ok(opening<=gap+.00001)
      if(!i)assert.ok(opening>.05)
      if(i>=22&&i<=110)near(opening,.022)
      gap=opening
      if(i===118)assert.ok(!strands.visible)
      if(!strands.visible)continue
      const head=centre(0),tail=centre(12)
      assert.ok(head.distanceTo(tip)<.007)
      if(i>=24&&i<=73){
        assert.ok(tail.distanceTo(bowl)<.15)
        near(tail.y,bowl.y+.125+level*.78)
      }
      if(i>=74){
        const length=head.distanceTo(tail)
        assert.ok(length<=remaining+.0001,id+' '+i+' '+length+' '+remaining)
        remaining=length
      }
    }
    assert.ok(level<-.017&&remaining<.0001)
    snack.pose(0)
    near(contents.position.y,0)
    assert.ok(strands.visible)
    snack.show(false)
    assert.ok(host.children.every(n=>!n.visible))
  }
})

test('楼阁中景实心木构剔除内部面，瓦垄保持双面且投影完整',()=>canvas(()=>{
  for(const chu of [false,true]){
    const lod=tower(new T.Scene(),mat,chu)
    const [frame,roof]=lod.levels[1].object.children
    assert.equal(frame.material.side,T.FrontSide)
    assert.equal(frame.material.shadowSide,T.DoubleSide)
    assert.equal(roof.material.side,T.DoubleSide)
    assert.ok(frame.castShadow&&roof.castShadow)
    assert.ok(frame.geometry.index.count>(chu?3:5)*7200)
  }
}))

test('镜像局部树冠裁剪后恢复全量投影与实例颜色，焦距和画幅决定屏幕覆盖',()=>{
  const scene=new T.Scene(),lod=new CameraLOD(),eye=new T.PerspectiveCamera(50,1,.09,300)
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),mat,3)
  const items=[-16,0,16].map((x,i)=>[new T.Matrix4().makeTranslation(x,-1,-12),new T.Color(i*.4,.2,.1)])
  items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
  lod.addLevel(mesh,0)
  const second=mesh.clone()
  second.instanceMatrix=mesh.instanceMatrix
  second.instanceColor=mesh.instanceColor
  lod.addLevel(second,8)
  scene.add(lod)
  lod.userData.grove=groveSelection(lod,items)
  const visibility=streetVisibility(scene)
  for(const [x,shadow,id] of [[0,false,1],[16,false,2],[-16,false,0],[0,true,0]]){
    eye.position.x=x
    visibility.cull(eye,shadow?V():null)
    lod.update(eye)
    assert.equal(second.count,shadow?3:1)
    for(let i=0;i<second.count;i++){
      const m=new T.Matrix4(),c=new T.Color()
      second.getMatrixAt(i,m);second.getColorAt(i,c)
      assert.ok(m.equals(items[i+id][0]))
      near(c.r,items[i+id][1].r)
    }
    visibility.restore()
  }
  const centre=V(0,0,-50),size=crownPixels(eye,centre)
  eye.userData.bufferHeight=320
  near(crownPixels(eye,centre),size*.5)
  eye.fov=32;eye.updateProjectionMatrix()
  assert.ok(crownPixels(eye,centre)>size*.75)
})

test('快慢帧按实际手腕高度区分挑面、入口与收筷，停在嘴边时不会提前标记收筷',()=>{
  const {approach:[x,z]}=byId.get('hotdry'),point={x,z}
  for(const elapsed of [1/120,1/30,.19,.25,.291,.3,2.8]){
    const life=createLife()
    for(let i=0;i<3;i++)life.interact(point)
    const seen=new Set()
    while(life.state(point).snack){
      const {age}=life.state(point),stage=biteStage(age),lift=biteLift(age)
      seen.add(stage)
      if(stage==='lift')assert.ok(lift>=.17&&age<.71)
      if(stage==='lower')assert.ok(age>1.24&&lift<=.75)
      if(lift===1)assert.equal(stage,'taste')
      life.update(life.frameStep(elapsed),0)
    }
    assert.deepEqual([...seen],['ready','lift','taste','lower'])
    assert.equal(life.state(point).wallet,88)
    assert.equal(life.state(point).bag.length,0)
  }
})
