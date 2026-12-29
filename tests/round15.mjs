import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {Batch,V} from '../src/build.js'
import {createLife,waitSeconds} from '../src/life.js'
import {foodStalls,districts,stops,byId,footprints} from '../src/streets.js'
import {meal,dish} from '../src/cuisine.js'
import {canStir,stirDuration} from '../src/breakfast.js'
import {bladeSign} from '../src/lane-craft.js'
import {exitWalks} from '../src/walk.js'
import {trailMarks,routeMarks} from '../src/wayfinding.js'
import {streetscape} from '../src/streetscape.js'
import {transport} from '../src/transit.js'
import {passage,travelCue} from '../src/passage.js'
import {shadowAnchor} from '../src/environment.js'
import {aperture} from '../src/film.js'

const lit=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
const near=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)
const point=item=>({x:item.approach[0],z:item.approach[1]})

test('两摊原味、加料和拌面独立打包，重复拌面、取消和立即付款不多扣款',()=>{
  for(const item of foodStalls){
    const life=createLife(),p=point(item),state=()=>life.state(p)
    const supported=item.id==='hotdry'||item.id==='noodles'
    assert.equal(canStir(item.id),supported)
    assert.equal(life.stir(),false)
    life.interact(p)
    assert.equal(life.stir(),supported)
    life.cancel()
    assert.equal(state().wallet,100)
    assert.equal(state().mixed,false)
    if(!supported)continue
    for(const extra of [false,true])for(const mixed of [false,true]){
      life.interact(p)
      if(extra)life.garnish()
      if(mixed){
        assert.ok(life.stir())
        assert.equal(life.stir(),false)
        let frames=0
        while(state().stirring&&frames<20){
          life.update(life.frameStep(40),0)
          frames++
        }
        assert.ok(frames>=7&&frames<20)
        assert.ok(life.stir())
        assert.ok(state().repeated)
      }
      life.interact(p)
      assert.equal(state().mixed,mixed)
      assert.equal(life.stir(),false)
      life.cancel()
    }
    const bag=state().bag
    assert.equal(new Set(bag.map(f=>f.key)).size,4)
    for(const {key,count,name} of bag){
      assert.equal(count,1)
      assert.ok(life.eat(key))
      assert.equal(!!state().snack.mixed,name.includes('已拌'))
      assert.equal(!!state().snack.extra,name.includes(item.garnish))
    }
    assert.equal(state().wallet,100-4*item.price)
    assert.equal(state().bag.length,0)
  }
})

test('拌面在碗中绕行且材质逐渐裹酱，慢帧和打包后的面条形状相同，下一碗恢复',()=>{
  for(const id of ['hotdry','noodles']){
    const parent=new T.Group(),plate=dish(parent,lit,id)
    const {position,color}=plate.children[0].geometry.attributes
    const initial=position.array.slice(),plain=color.array.slice()
    const sticks=plate.getObjectByName('拌面 · 竹筷')
    let previous=Infinity
    for(let i=0;i<=32;i++){
      plate.userData.stir(stirDuration*i/32)
      if(i===16)assert.ok(sticks.position.length()>.07)
      const green=color.array.reduce((sum,v,i)=>sum+(i%3===1?v:0),0)
      assert.ok(green<=previous)
      previous=green
    }
    near(sticks.position.length())
    assert.notDeepEqual(color.array,plain)
    assert.notDeepEqual(position.array,initial)
    const packed=meal(parent,lit,id,true,true)
    const held=packed.plate.getObjectByName('碗内余量').children[0].geometry.attributes
    assert.deepEqual(held.position.array,position.array.slice(-held.position.array.length))
    assert.deepEqual(held.color.array,color.array.slice(-held.color.array.length))
    plate.userData.stir(null)
    assert.deepEqual(position.array,initial)
    assert.deepEqual(color.array,plain)
  }
})

test('汤面在面束之间真实可见，入口时涟漪消退且汤面随余量下沉',()=>{
  const root=new T.Group(),serving=meal(root,lit,'soup',true)
  const liquid=root.getObjectByName('糊汤粉 · 胡椒鱼汤')
  serving.pose(0)
  root.updateMatrixWorld(true)
  const before=liquid.getWorldPosition(V()).y-serving.plate.position.y
  let visible=0
  for(let i=0;i<48;i++){
    const angle=i*Math.PI/24
    const top=liquid.localToWorld(V(.17*Math.cos(angle),.2,.17*Math.sin(angle)))
    const ray=new T.Raycaster(top,V(0,-1,0))
    ray.layers.enable(1)
    if(ray.intersectObject(serving.plate,true)[0]?.object===liquid)visible++
  }
  assert.ok(visible>22)
  assert.equal(liquid.material.uniforms.contact.value,1)
  serving.pose(1.17)
  const after=liquid.getWorldPosition(V()).y-serving.plate.position.y
  near(before-after,.018*.78)
  assert.equal(liquid.material.uniforms.contact.value,0)
})

test('七块挑招双向可看，悬点固定且下缘高于行人，江汉路双面钟走时相反',()=>{
  const shapes=new Set()
  for(const district of districts){
    const wall=new Batch(new T.Group(),'墙')
    const tick=bladeSign(wall,lit,district)
    const sign=wall.group.children[0],pin=sign.position.clone()
    assert.ok(sign.userData.dynamic)
    shapes.add(sign.children.find(child=>child.isMesh).geometry.index.count)
    for(let j=0;j<64;j++){
      tick(j/4,12.25)
      near(pin.distanceTo(sign.position))
      assert.ok(new T.Box3().setFromObject(sign).min.y>2.7)
    }
    if(district.id==='jianghan'){
      const hands=sign.getObjectsByProperty('name','街钟 · 分针')
      assert.equal(hands.length,2)
      near(hands[0].rotation.x,-hands[1].rotation.x)
      near(Math.cos(hands[0].rotation.x))
    }
  }
  assert.equal(shapes.size,7)
})

test('24 个步行接续方向的引导箭头不移动、不跨层，退出后消失',()=>{
  const obstacles=footprints()
  const scene=new T.Scene(),update=routeMarks(scene)
  const mesh=scene.children[0]
  for(const stop of stops){
    const routes=exitWalks(stop,obstacles)
    assert.equal(routes.length,2)
    for(const {path} of routes){
      const p=point(stop),marks=trailMarks(p,path)
      assert.ok(marks.length>0&&marks.length<=8)
      update(p,path)
      assert.ok(mesh.visible&&mesh.userData.dynamic)
      assert.ok(mesh.geometry.drawRange.count<=mesh.geometry.index.count)
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
      const next=trailMarks({x:path[0][0],z:path[0][1]},path.slice(1))
      for(const mark of marks.slice(1)){
        near(Math.hypot(mark.dx,mark.dz),1)
        assert.ok(next.some(q=>Math.hypot(q.x-mark.x,q.z-mark.z)<1e-6))
      }
    }
  }
  update({},null)
  assert.equal(mesh.visible,false)
})

test('十二方向验票仅在付款后确认，停稳乘客回正，临站提示与开门方向一致',()=>{
  const ctx={fillText(){},fillRect(){},strokeRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const travel=transport(new T.Scene(),lit)
    for(const item of stops){
      const life=createLife(),p=point(item)
      life.interact(p)
      for(const phase of ['waiting','boarding','riding','arrived']){
        if(phase==='boarding')life.update(waitSeconds,0)
        if(phase==='riding')life.interact(p)
        if(phase==='arrived')life.update(item.duration,0)
        const state=life.state(p)
        assert.equal(state.phase,phase)
        const {scene,eye}=travel(state,1)
        const vehicle=item.kind==='metro'?scene:scene.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
        const reader=vehicle.getObjectByName('检票 · 票价')
        assert.equal(reader.visible,phase!=='arrived')
        if(reader.visible)assert.equal(reader.getObjectByName('检票 · 已付').visible,state.wallet<100)
        if(phase==='boarding'){
          scene.updateMatrixWorld(true)
          const opaque=[]
          scene.traverseVisible(n=>{if(n.isMesh&&!n.material.transparent)opaque.push(n)})
          const ray=new T.Raycaster()
          ray.layers.enable(1)
          const width=reader.children.find(n=>n.isMesh).geometry.parameters.width
          for(const offset of [-.35,0,.35]){
            const target=reader.localToWorld(V(offset*width,0,0))
            ray.set(eye,target.clone().sub(eye).normalize())
            const hit=ray.intersectObjects(opaque,false)[0]
            assert.ok(hit&&hit.object.parent===reader,item.id+' '+hit?.object.parent.name)
          }
        }
        near(passage(state).lean)
        for(const body of vehicle.getObjectsByProperty('name','乘客 · 上身'))near(body.quaternion.angleTo(new T.Quaternion()))
      }
      const progress=1-(2+(item.duration-4)*.11)/item.duration
      const state={item,phase:'riding',progress,waiting:1}
      assert.ok(passage(state).lean<0)
      assert.ok(travelCue(state).includes(item.kind==='ferry'?'船头':item.kind==='metro'||item.reverse?'右侧':'左侧'))
      assert.equal(life.state(p).wallet,100-byId.get(item.id).fare)
    }
  }finally{delete globalThis.document}
})

test('跟拍阴影锁定光源平面整像素，特写光圈随主体和视场连续变化',()=>{
  for(const [span,n] of [[17,1024],[104,2048]]){
    for(const light of [V(-.916,.04,-.41),V(.51,.29,-.82),V(0,1,-.025)]){
      light.normalize()
      const right=V().crossVectors(V(0,1,0),light).normalize(),up=V().crossVectors(light,right)
      const step=2*span/n
      for(let i=0;i<100;i++){
        const point=V(105+i*.02,1.7+i*.05,10-i*.07)
        const centre=shadowAnchor(point,light,span,n)
        for(const axis of [right,up]){
          const px=centre.dot(axis)/step
          near(px,Math.round(px))
        }
        assert.ok(point.distanceTo(centre)<=step*.71)
        near(point.sub(centre).dot(light))
      }
    }
  }
  const lens=(fov,focus,h=640)=>aperture(fov,focus,h,true,false)
  assert.ok(lens(44,1)>lens(44,5)&&lens(44,1)>lens(65,1))
  near(lens(44,1),2*lens(44,1,320))
})


test('两摊摊主实际持筷，转腕后仍能握牢，碗不随筷子平移',()=>{
  const ctx={fillText(){},fillRect(){},strokeRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const scene=new T.Scene(),camera=new T.PerspectiveCamera()
    const draw=streetscape(scene,lit,footprints(),{lamps:{value:1}},lit)
    for(const item of foodStalls.filter(f=>canStir(f.id))){
      const [x,z]=item.point,anchor=V(x,3,z)
      camera.position.set(x-.85,3.6,z)
      const plate=scene.getObjectByName('出餐 · '+item.id)
      const sticks=plate.getObjectByName('拌面 · 竹筷')
      const hand=plate.parent.getObjectsByProperty('name','摊主 · 扣住器皿')[1]
      const axis=new T.Line3(V(.0455,.186,.04),V(.2135,.331,-.162))
      const state={phase:'order',stirring:true,mixed:true,item}
      for(let i=16;i<=104;i+=2){
        state.stirAge=state.age=i/100
        draw(camera,anchor,state.age,17.5,true,state)
        const grip=sticks.worldToLocal(hand.getWorldPosition(V()))
        assert.ok(axis.closestPointToPoint(grip,true,V()).distanceTo(grip)<.001)
        near(plate.position.x)
        near(plate.position.z,.36)
      }
    }
  }finally{delete globalThis.document}
})
