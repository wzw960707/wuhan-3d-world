import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V,Batch} from '../src/build.js'
import {stops,byId,districts,shopPlots,footprints,foodStalls} from '../src/streets.js'
import {createLife} from '../src/life.js'
import {passage,openEnd,travelCue} from '../src/passage.js'
import {transport} from '../src/transit.js'
import {gangway,landing} from '../src/gangway.js'
import {canopy,canopyStyle} from '../src/shop-life.js'
import {bikeLane,closestRider,pedestrian,passing,followCrowd} from '../src/streetscape.js'
import {explorer} from '../src/explorer.js'
import {biteLift,meal} from '../src/cuisine.js'
import {checkout,exchangePose} from '../src/exchange.js'
import {streetVisibility} from '../src/visibility.js'
import {backdrop} from '../src/backdrop.js'

const mat=new T.MeshStandardMaterial()
const near=(a,b,tolerance=.00001)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)
function canvas(fn){
  const context={fillRect(){},strokeRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>context})}
  try{return fn()}finally{delete globalThis.document}
}

test('十二方向慢帧先下后上，门口放行前不能重复点击扣款，取消保留单车',()=>{
  for(const item of stops){
    const life=createLife()
    const at=({approach:[x,z]})=>({x,z})
    const p=at(item)
    life.interact(at(byId.get('bike-hubu')))
    for(const cancel of [true,false]){
      life.interact(p)
      let released=false,clearance=0
      for(let i=0;i<16&&life.phase==='waiting';i++){
        life.update(life.frameStep(12),0)
        const state=life.state(p),motion=passage(state)
        if(state.phase!=='waiting')break
        assert.equal(state.action,'')
        assert.equal(motion.clear,false)
        released||=motion.doors===1
        if(motion.alight){
          assert.ok(released&&motion.doors===1)
          assert.match(travelCue(state),/下车中|离船中/)
          clearance++
          life.interact(p)
          if(cancel){life.cancel();break}
        }
      }
      assert.ok(clearance>=(cancel?1:3))
      assert.equal(life.state(p).wallet,100)
      assert.equal(life.bike,true)
      assert.equal(life.phase,cancel?'walk':'boarding')
    }
    life.interact(p);life.interact(p)
    assert.equal(life.bike,false)
    assert.equal(life.state(p).wallet,100-item.fare)
  }
})

test('站台客流随车进站，门开后从另一侧离开，站台在发车后保持原位',()=>canvas(()=>{
  const street=new T.Scene(),travel=transport(street,mat)
  for(const item of stops){
    const sample=(phase,progress,waiting=1)=>{
      const state={item,phase,progress,waiting,traveling:true}
      const {scene}=travel(state,0)
      const vehicle=item.kind==='metro'?scene:street.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const queue=scene.children.find(n=>n.name==='站台 · 客流'&&n.visible)||scene.getObjectByName('站台灯箱')?.getObjectByName('站台 · 客流')
      const toLocal=node=>vehicle.worldToLocal(node.getWorldPosition(V()))
      const rider=toLocal(vehicle.getObjectByName('乘客 · 橙色冲锋衣'))
      const out=queue.getObjectByName('站台 · 下客')
      const aboard=vehicle.getObjectByName('同行 · 上客')
      return {out:toLocal(out),rider,aboard:toLocal(aboard),queue,pose:passage(state),world:out.getWorldPosition(V())}
    }
    const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
    const begin=sample('waiting',0,0)
    let min=Infinity,previous
    for(let j=0;j<=120;j++){
      const {out,pose,rider,aboard}=sample('waiting',0,j/120)
      if(j/120<=openEnd)near(gap(out,begin.out),0)
      else assert.equal(pose.doors,1)
      min=Math.min(min,gap(out,rider),gap(out,aboard),gap(aboard,rider))
    }
    const dock=sample('boarding',0)
    assert.ok(gap(dock.out,begin.out)>1)
    for(let j=0;j<=210;j++){
      const {out,aboard,rider,world,pose}=sample('riding',j*.01/item.duration)
      min=Math.min(min,gap(out,rider),gap(out,aboard),gap(rider,aboard))
      if(previous)assert.ok(gap(previous,aboard)<.05)
      previous=aboard
      if(item.kind!=='metro')near(gap(world,dock.world),0)
      if(item.kind==='bus'&&Math.abs(aboard.x)>1.03&&Math.abs(aboard.x)<1.35)
        assert.ok(Math.abs(aboard.z)<.44&&pose.doors===1)
      if(item.kind==='metro'&&aboard.x>1.45&&aboard.x<2.09)
        assert.ok(Math.abs(aboard.z)<.99&&pose.doors===1)
      if(item.kind==='ferry'&&-aboard.z>=gangway.lip&&-aboard.z<=landing){
        assert.equal(pose.doors,1)
        assert.ok(Math.abs(aboard.x)<.55)
      }
    }
    assert.ok(min>.59,item.id+' '+min)
    const end=sample('arrived',1)
    assert.ok(end.queue.getObjectByName('站台 · 候乘').visible)
    assert.ok(!end.queue.getObjectByName('站台 · 下客').visible)
    travel(null,0)
    assert.ok(!street.children.some(n=>n.name==='站台 · 客流'&&n.visible))
  }
}))


test('七街区 32 个有效店面使用不同篷沿，转角支架在头顶且不增加远景批次',()=>{
  const styles=new Set(),shapes=new Set()
  let plots=0
  for(const d of districts){
    for(const {side,i} of shopPlots(d)){
      const style=canopyStyle(d,side,i)
      styles.add(JSON.stringify(style))
      shapes.add(style.shape)
      plots++
      for(const end of [-1,0,1]){
        const b=new Batch(new T.Group(),'篷')
        canopy(b,style,end?-1.01:0,end)
        const batch=b.finish(mat)
        const g=batch.children[0].geometry
        g.computeBoundingBox()
        const {min,max}=g.boundingBox
        assert.ok(min.y>(end?2.34:3.34))
        if(end)assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x))<3.65)
        else assert.ok(max.z<1.64)
        assert.ok(g.index.count/3<360)
      }
    }
  }
  assert.equal(plots,32)
  assert.equal(styles.size,plots)
  assert.equal(shapes.size,7)
})

test('七区急转刹停再倒行，前后轮、行人和密集队列之间保留净空',()=>{
  const walls=footprints()
  let rear=Infinity,front=Infinity,crowd=Infinity,frame=Infinity
  for(const {point:[x,z]} of districts){
    let previous
    for(let i=0;i<960;i++){
      const t=i/60,stage=i%240
      const angle=2.5*t+.64*Math.sin(t*3.2)
      const speed=stage<55?8:stage<80?0:stage<161?-2.2:4.8
      const pos={x:x+1.88*Math.cos(angle),z:z+4.8*Math.sin(t*1.26)}
      const player=bikeLane(pos,angle+.64,speed)
      const people=Array.from({length:6},(_,j)=>pedestrian(x,z,j%4,t+(j<2?0:j*5.9),player,walls))
      passing(people,x,player,walls)
      followCrowd(people,previous,1/60,player,walls)
      for(const [k,p] of people.entries()){
        const axle=d=>Math.hypot(p.x-pos.x-d*player.dx,p.z-pos.z-d*player.dz)
        front=Math.min(front,axle(.57));rear=Math.min(rear,axle(-.57))
        const q=closestRider(player,p.x,p.z)
        frame=Math.min(frame,Math.hypot(p.x-q.x,p.z-q.z))
        for(const a of people.slice(0,k))crowd=Math.min(crowd,Math.hypot(p.x-a.x,p.z-a.z))
        assert.ok(!walls.height(p.x,p.z,.22))
      }
      previous=people
    }
  }
  assert.ok(front>.67&&rear>.67&&crowd>.60&&frame>.67,JSON.stringify({front,rear,crowd,frame}))
})

test('步行和停车逐帧喝汽水，橙片贴瓶颈，瓶沿对准唇口并避开护目镜和鼻尖',()=>canvas(()=>{
  const player=explorer(new T.Scene(),new T.PerspectiveCamera(55,1.5,.09,2900),new Set(),footprints(),mat)
  const snack={...byId.get('soda'),extra:true}
  let clear=Infinity,noseGap=Infinity,fruit=Infinity,neck=Infinity
  const root=player.root
  for(const mode of ['walk','bike']){
    player.spawn('city',snack)
    player.setMobility(mode)
    for(let i=0;i<180;i++){
      const age=i/100
      player.update(age,.01,{snack,age})
      root.updateMatrixWorld(true)
      const bottle=root.getObjectByName('出餐 · soda'),mouth=root.getObjectByName('唇口')
      const face=mouth.parent,nose=face.children[1]
      const lip=face.localToWorld(mouth.position.clone().add(V(0,0,.007)))
      if(biteLift(age)===1)near(bottle.localToWorld(V(0,.409,0)).distanceTo(lip),0)
      const lens=root.getObjectByName('探索者 · 护目镜')
      const transform=face.matrixWorld.clone().invert().multiply(bottle.matrixWorld)
      const point=V()
      for(const mesh of [bottle.children[0],bottle.getObjectByName('加料 · soda').children[0]]){
        const positions=mesh.geometry.attributes.position
        for(let k=0;k<positions.count;k++){
          point.fromBufferAttribute(positions,k)
          if(mesh!==bottle.children[0]){
            const r=.032-.008*T.MathUtils.clamp((point.y-.33)/.068,0,1)
            neck=Math.min(neck,Math.hypot(point.x,point.z)-r)
          }
          point.applyMatrix4(transform)
          if(mesh!==bottle.children[0])fruit=Math.min(fruit,point.distanceTo(mouth.position))
          noseGap=Math.min(noseGap,Math.hypot((point.x-nose.position.x)/.021,(point.y-nose.position.y)/.014,(point.z-nose.position.z)/.017))
          clear=Math.min(clear,Math.hypot(Math.max(0,Math.abs(point.x)-.104),
            Math.max(0,Math.abs(point.y-lens.position.y)-.036),Math.max(0,Math.abs(point.z-lens.position.z)-.026)))
        }
      }
    }
  }
  assert.ok(clear>.02&&noseGap>1&&fruit>.04&&neck>=0&&neck<.002,JSON.stringify({clear,noseGap,fruit,neck}))
}))

test('加料跟随实际拿走的食物，盘中保留剩余份量，进食结束收起全部部件',()=>{
  for(const {id} of foodStalls){
    const root=new T.Group()
    const serving=meal(root,mat,id,true)
    serving.pose(.9)
    const extra=root.getObjectByName('加料 · '+id)
    if(['wowo','doupi','cherry'].includes(id))assert.equal(extra.parent.name,'手持小食')
    else assert.equal(extra.parent,serving.plate)
    serving.show(false)
    assert.ok(root.children.every(c=>!c.visible))
  }
})

test('无投影更新时也能裁剪镜头背后的投影体，下一次完整阴影仍能使用',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const mesh=new T.Mesh(new T.BoxGeometry(),mat)
  mesh.castShadow=true
  mesh.position.z=3;scene.add(mesh)
  const visibility=streetVisibility(scene)
  visibility.cull(camera,null,false)
  assert.equal(mesh.visible,false)
  visibility.restore()
  visibility.cull(camera,V(),false)
  assert.equal(mesh.visible,true)
})

test('静态颜色深度层复用时仍绘制活动人物，机位、尺寸和阴影变化均触发重绘',()=>{
  const camera=new T.PerspectiveCamera(),scene=new T.Scene()
  camera.layers.enable(1)
  const still=new T.Mesh(new T.BoxGeometry(),mat)
  const live=new T.Group()
  live.userData.dynamic=true
  live.add(still.clone())
  scene.add(still,live)
  const calls=[]
  const renderer={autoClear:true,shadowMap:{needsUpdate:false},setRenderTarget(){},
    render(s,c){if(s===scene)calls.push([still,live.children[0]].map(n=>n.layers.test(c.layers)))}}
  const layer=backdrop(renderer,scene,T.UnsignedByteType)
  const target={width:640,height:480}
  function render(dirty){
    calls.length=0
    layer.draw(camera,target)
    assert.deepEqual(calls,dirty?[[true,false],[false,true]]:[[false,true]])
    assert.equal(camera.layers.mask,3)
    assert.ok(layer.valid&&renderer.autoClear)
  }
  assert.ok(!layer.valid)
  render(true);render(false)
  camera.position.x=1;render(true)
  target.width++;render(true)
  renderer.shadowMap.needsUpdate=true;render(true)
  layer.reset()
  assert.ok(!layer.valid)
})

test('连续接餐时五指始终在器皿外，递到手中后保持毫米级间距',()=>{
  for(const item of foodStalls){
    const root=new T.Group()
    const apply=checkout(root,mat,item,()=>{})
    const glove=root.getObjectByName('接餐手套'),vertices=glove.children[0].geometry.attributes.position
    const bowl=['hotdry','soup','noodles'].includes(item.id)
    const point=V()
    for(let j=79;j<=200;j++){
      const pose=exchangePose(item.id,j/200)
      apply(true,true,pose)
      glove.updateMatrixWorld()
      let closest=Infinity
      for(let k=0;k<vertices.count;k++){
        point.fromBufferAttribute(vertices,k).applyMatrix4(glove.matrixWorld)
        const y=point.y-pose.y
        if(y<0)continue
        const radius=item.id==='soda'?.08:bowl?
          (y>.159?0:y>.122?.201:.093+(y-.018)*.1/.128):
          (y>.045?0:y>.037?.225:.183+(y-.001)*.052/.036)
        closest=Math.min(closest,Math.hypot(point.x,point.z-pose.z)-radius)
      }
      assert.ok(closest>0,item.id+' '+j+' '+closest)
      if(pose.collect===1)assert.ok(closest<.002,item.id+' '+closest)
    }
  }
})
