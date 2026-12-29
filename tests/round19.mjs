import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {stops,byId,footprints} from '../src/streets.js'
import {signs,signView,signWalks} from '../src/lane-theatre.js'
import {pickPanel} from '../src/guide-panels.js'
import {streetscape} from '../src/streetscape.js'
import {transport} from '../src/transit.js'
import {createLife} from '../src/life.js'
import {brushDuration,brushPose,sauceBrush,contactHeight,cuts,peppers} from '../src/duck.js'
import {dish} from '../src/cuisine.js'

const lit=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
const near=(a,b=0,e=1e-5)=>assert.ok(Math.abs(a-b)<e,a+' ≠ '+b)
const canvas=fn=>()=>{
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){},strokeRect(){}})})}
  try{fn()}finally{delete globalThis.document}
}
const street=()=>{
  const scene=new T.Scene(),obstacles=footprints()
  const draw=streetscape(scene,lit,obstacles,{lamps:{value:.68}},lit)
  return {scene,obstacles,draw}
}

// Include the street, shelter, other passengers, and both sides of every
// panel. A ray limited to the sign itself cannot detect a blocked reader.
function lens({scene,eye,target,fov},aspect,draw){
  const camera=new T.PerspectiveCamera(fov,aspect,.09,2900)
  camera.position.copy(eye)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  draw?.(camera)
  scene.updateMatrixWorld(true)
  const ray=new T.Raycaster(),opaque=[]
  ray.layers.enable(1)
  scene.traverseVisible(m=>{if(m.isMesh&&!m.material.transparent)opaque.push(m)})
  return {camera,visible(node,p=V()){
    const world=node.localToWorld(p),screen=world.clone().project(camera)
    if(Math.max(Math.abs(screen.x),Math.abs(screen.y),Math.abs(screen.z))>=1)return false
    ray.set(eye,world.sub(eye).normalize())
    let hit=ray.intersectObjects(opaque,false)[0]?.object
    while(hit){
      if(hit===node)return true
      hit=hit.parent
    }
    return false
  }}
}

test('七个街口两面看牌，左右随视向反转，亮窗和点击仍对应同一家店',canvas(()=>{
  const {scene,obstacles,draw}=street()
  const visited=new Set()
  for(const sign of signs){
    const [x,z]=sign.food.approach,origin={x,z}
    const plan=scene.getObjectByName('街巷沙盘 · '+sign.name)
    for(let i=0;i<sign.pages.length;i++){
      const front=signWalks(sign,origin,obstacles,i)
      const walks=signWalks(sign,origin,obstacles,i,true)
      const panel=scene.getObjectByName('背面指路 · '+sign.name)
      for(const aspect of [.5,1.5]){
        const view=signView(sign,aspect,true)
        const state={item:sign,phase:'sign',reverseSign:true,walks}
        const {camera,visible}=lens({scene,...view},aspect,c=>draw(c,view.eye,2,17,true,state))
        for(const [index,{item,bearing,path}] of walks.entries()){
          const face=panel.children[index],lamp=plan.getObjectByName('亮窗 · '+(index+1))
          assert.equal(face.userData.exit,item.id)
          assert.deepEqual(front[index].path,path)
          assert.equal(lamp.visible,item.kind==='craft')
          for(const u of [-.78,0,.78]){
            const p=V(u,0,0)
            const ndc=face.localToWorld(p.clone()).project(camera)
            assert.ok(visible(face,p),sign.name+' '+item.name+' '+u)
            assert.equal(pickPanel(panel,camera,ndc.x,ndc.y),item.id)
          }
          if(item.kind!=='craft')continue
          assert.notEqual(bearing,front[index].bearing)
          assert.ok(face.userData.title.startsWith(bearing))
          assert.equal(bearing,item.point[0]<sign.point[0]?'左侧':'右侧')
          assert.equal(Math.sign(lamp.position.x),item.side)
          near(lamp.position.y,(sign.point[1]-item.point[1])*.042)
          assert.ok(visible(lamp))
          visited.add(item.id)
        }
      }
    }
  }
  assert.equal(visited.size,32)
}))

test('十二方向横竖屏近看验票，三个票面取样与付款勾都无遮挡，扶杆和背包各有可见镜头',canvas(()=>{
  const {scene,draw}=street(),travel=transport(scene,lit)
  for(const item of stops)for(const aspect of [.5,1.5]){
    const shot=t=>{
      const state={phase:t?'riding':'boarding',traveling:true,gateView:true,aspect,item,progress:t*1.88/item.duration,waiting:1}
      const pose=travel(state,0)
      const {visible}=lens(pose,aspect,c=>{if(pose.scene===scene)draw(c,pose.anchor,0,17,false,state)})
      const rider=pose.scene.getObjectsByProperty('name','乘客 · 橙色冲锋衣').find(g=>g.parent.visible)
      return {visible,rider,reader:rider.parent.getObjectByName('检票 · 票价')}
    }
    for(const t of [0,.18]){
      const {reader,visible}=shot(t)
      const price=reader.children.find(m=>m.isMesh),check=reader.getObjectByName('检票 · 已付')
      assert.equal(check.visible,!!t)
      if(t)assert.ok(visible(check,V(.01,-.015,.006)),item.id+' 支付勾')
      for(const x of [-.43,0,.43])assert.ok(visible(price,V(x*price.geometry.parameters.width,0,0)),item.id+' ¥ '+x)
    }
    const pack=shot(item.kind==='metro'?.55:.36)
    assert.ok(pack.visible(pack.rider.getObjectByName('乘客 · 双肩包'),V(0,.264,-.291)),item.id+' 背包')
    for(const t of [.68,.737]){
      const {rider,visible}=shot(t)
      const hand=rider.getObjectsByProperty('name','扶握').find(n=>n.visible)
      assert.ok(hand,item.id)
      assert.ok([0,.65,1.3,2.1,2.8].some(a=>[1,-1].some(s=>
        visible(hand,V(.049*Math.cos(a),s*.023,.049*Math.sin(a))))),item.id+' 扶杆 '+t)
    }
  }
}))

test('往返落座、加速、过弯、刹车，背包不穿过靠背或船舱侧壁',canvas(()=>{
  const travel=transport(new T.Scene(),lit)
  for(const item of stops){
    let gap=Infinity
    for(let i=0;i<=72;i++){
      const progress=(2+i/72*(item.duration-4))/item.duration
      const {scene}=travel({phase:'riding',traveling:true,progress,waiting:1,item},i/4)
      const rider=scene.getObjectsByProperty('name','乘客 · 橙色冲锋衣').find(g=>g.parent.visible)
      const pack=rider.getObjectByName('乘客 · 双肩包').children[0]
      const transform=new T.Matrix4()
      pack.updateWorldMatrix(true,false)
      transform.copy(rider.parent.matrixWorld).invert().multiply(pack.matrixWorld)
      const p=V(),verts=pack.geometry.attributes.position
      for(let j=0;j<verts.count;j++){
        p.fromBufferAttribute(verts,j).applyMatrix4(transform)
        const clearance=item.kind==='metro'?1.507-p.x:item.kind==='bus'?1.55-p.z:p.x-1.362
        gap=Math.min(gap,clearance)
      }
    }
    assert.ok(gap>0,item.id+' '+gap)
  }
}))

test('鸭脖三排刷毛分束回弹，刷根锁在铜箍，刷尖随辣椒和切面起伏',()=>{
  const parent=new T.Group(),move=sauceBrush(parent,lit)
  const brush=parent.getObjectByName('刷卤 · 竹柄'),hair=brush.getObjectByName('刷卤 · 刷毛')
  const verts=hair.children[0].geometry.attributes.position
  const heights=new Set(),directions=new Set()
  for(let n=0;n<=240;n++){
    const age=n/240*brushDuration,p=move(age,true)
    if(p.pressure!==1)continue
    const point=i=>V().fromBufferAttribute(verts,i)
    for(let j=0;j<15;j++){
      const start=j*120
      const root=point(start+96).lerp(point(start+98),.5)
      near(root.x);near(root.y,.053);near(root.z,(j-7)*.006)
      const tip=point(start+4).lerp(point(start+6),.5).applyQuaternion(brush.quaternion)
      assert.ok(tip.x*p.direction<0)
      directions.add(Math.sign(tip.x))
      tip.add(p.tip)
      near(tip.y,contactHeight(tip.x,tip.z,true))
      heights.add(Math.round(tip.y*1000))
    }
  }
  assert.ok(heights.has(123)&&heights.has(132)&&directions.size===2)
  for(const {x,z,index} of peppers){
    const [u,v]=cuts[index]
    near(Math.hypot(x-u,z-v),.025)
    near(contactHeight(x,z,true),.132)
    near(contactHeight(x,z,false),.123)
  }
})

test('湿润度只随卤汁前沿增加，骨芯留白，取消恢复干燥盘面',()=>{
  const plate=dish(new T.Group(),lit,'duck'),mesh=plate.children[0]
  const wet=mesh.geometry.attributes.wet
  let prev=wet.array.slice()
  for(let i=0;i<=100;i++){
    plate.userData.glaze(brushDuration*i/100)
    for(let j=0;j<wet.count;j++)assert.ok(wet.getX(j)>=prev[j])
    prev=wet.array.slice()
  }
  assert.ok(prev.includes(1)&&prev.includes(0)&&prev.some(x=>x>0&&x<.3))
  assert.notEqual(mesh.material,lit)
  plate.userData.glaze(null)
  assert.ok(wet.array.every(v=>v===0))
})

test('刷到一半加辣，收刷后再落料，直接付款仍保留两种选择且不重复扣款',()=>{
  const item=byId.get('duck'),[x,z]=item.approach
  for(const instant of [true,false]){
    const life=createLife(),state=()=>life.state({x,z})
    life.interact({x,z});life.brush();life.update(.82,0)
    assert.ok(brushPose(state().brushAge).pressure>0)
    life.garnish()
    assert.ok(state().garnishAge<0&&state().prompt.includes('收刷后撒辣椒'))
    if(!instant){
      while(state().brushing)life.update(life.frameStep(2),0)
      assert.ok(state().garnishAge>=0&&state().garnishAge<.14)
      while(state().garnishAge<.54)life.update(life.frameStep(2),0)
    }
    life.interact({x,z});life.cancel()
    assert.equal(state().wallet,82)
    assert.equal(state().bag[0].key,'duck-extra-glazed')
  }
})

import {shadowLead,shots,startOf,sampleFilm} from '../src/cinema.js'
import {land} from '../src/ground.js'
import {behindBank} from '../src/water-view.js'
import {streetVisibility} from '../src/visibility.js'

test('镜像只裁掉完全投在陆地上的包围盒，跨过岸线的楼顶仍可见',()=>{
  const eye=V(-121,-29,-172),c=V(),point=V()
  let hidden=0,kept=0
  for(const x of [-122,-80,0,185,268,318])for(const z of [-312,-203,-142,-46,88]){
    eye.set(x,-29,z)
    for(let a=-180;a<=180;a+=30)for(let b=-150;b<=150;b+=30){
      const box=new T.Box3().setFromCenterAndSize(c.set(x+a,17,z+b),V(9,27,15))
      if(!behindBank(box,eye)){kept++;continue}
      hidden++
      for(const y of [box.min.y,17,box.max.y]){
        for(const u of [box.min.x,c.x,box.max.x])for(const v of [box.min.z,c.z,box.max.z]){
          point.set(u,y,v).lerp(eye,(y-1.2)/(y-eye.y))
          assert.ok(land(point.x,point.z))
        }
      }
    }
  }
  assert.ok(hidden>350&&kept>350)
  assert.ok(!behindBank(new T.Box3(V(-9,2,-9),V(9,9,9)),V(0,-20,0)))
})

test('十六镜前移投影中心不越出原刷新半径，长轨道更新次数减少',()=>{
  let before=0,after=0
  const aim=V(),eye=V(),lead=V()
  for(const [i,shot] of shots.entries()){
    let old=null,now=null
    for(let t=0;t<shot.seconds;t+=.125){
      sampleFilm(startOf(i)+t,eye,aim)
      if(!old||old.distanceTo(aim)>12){old=aim.clone();before++}
      if(!now||now.distanceTo(aim)>12){
        now=shadowLead(i,aim,lead).clone()
        assert.ok(now.distanceTo(aim)<=11.00001)
        after++
      }
      assert.ok(now.distanceTo(aim)<=12)
    }
  }
  assert.ok(after<before)
})

test('画外投影随光锥选择，保留远处斜射遮挡体且镜像不污染主相机',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const mesh=new T.Mesh(new T.BoxGeometry(),lit)
  mesh.castShadow=true;mesh.position.set(0,0,215);scene.add(mesh)
  const visibility=streetVisibility(scene)
  const light=new T.OrthographicCamera(-104,104,104,-104,.3,550)
  light.position.z=280;light.updateMatrixWorld()
  const volume=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse))
  visibility.cull(camera,null,false)
  assert.ok(!mesh.visible)
  visibility.restore()
  visibility.cull(camera,volume,false)
  assert.ok(mesh.visible)
  visibility.restore()
})

test('低帧率验票近景至少有一帧停在实际扶杆区间，12 条行程都能完成',()=>{
  for(const item of stops){
    const life=createLife(),[x,z]=item.approach
    life.interact({x,z});life.update(6,0);life.interact({x,z})
    const times=[]
    while(life.phase==='riding'&&times.length<100){
      const dt=life.frameStep(3,true)
      assert.ok(dt>0)
      life.update(dt,0)
      times.push(life.state({x,z}).age)
    }
    assert.ok(times.includes(1.28)&&life.phase==='arrived')
    near(life.state({x,z}).wallet,100-item.fare)
  }
})
