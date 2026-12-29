import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {tower} from '../src/pagoda.js'
import {streetVisibility,cropProjection} from '../src/visibility.js'
import {byId,districts,footprints,stops,transitNames,foodStalls} from '../src/streets.js'
import {explorer} from '../src/explorer.js'
import {bikeLane,closestRider,followCrowd,passing,pedestrian} from '../src/streetscape.js'
import {createLife} from '../src/life.js'
import {passage,travelCue} from '../src/passage.js'
import {transport} from '../src/transit.js'
import {curtain,shopClock} from '../src/shop-life.js'
import {checkout,exchangePose} from '../src/exchange.js'

const near=(a,b,eps=.00001)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b)
const mat=new T.MeshStandardMaterial()
function canvas(fn){
  const context={fillRect(){},strokeRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>context})}
  try{return fn()}finally{delete globalThis.document}
}

test('主镜头与水面倒影交替绘制，往返穿过楼阁临界距离只各切换一次',()=>canvas(()=>{
  for(const chu of [true,false]){
    const lod=tower(new T.Scene(),mat,chu)
    lod.updateMatrixWorld(true)
    const camera=new T.PerspectiveCamera(),mirror=camera.clone()
    mirror.zoom=.36
    for(const [i,level] of lod.levels.entries()){
      if(!i)continue
      const levels=[]
      for(const direction of [1,-1])for(let j=-100;j<=100;j++){
        // Small oscillations about each threshold should not cause flicker.
        const r=level.distance*(1+direction*j*.0012+.009*Math.sin(j))
        camera.position.copy(lod.position).add(V(0,0,r))
        mirror.position.copy(camera.position)
        mirror.position.y*=-1
        for(const eye of [mirror,camera]){eye.updateMatrixWorld();lod.update(eye)}
        if(levels.at(-1)!==lod.getCurrentLevel())levels.push(lod.getCurrentLevel())
        assert.equal(lod.levels.filter(l=>l.object.visible).length,1)
      }
      assert.deepEqual(levels,[i-1,i,i-1])
    }
  }
}))

test('倒影裁剪保留波纹边界，不改变近远面，主相机重新看见边缘建筑',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(58,1.6,.09,900)
  const area=new T.Vector4(.28,.42,.82,.94)
  const cropped=cropProjection(eye.projectionMatrix.clone(),area)
  for(const x of [area.x,area.z])for(const y of [area.y,area.w]){
    const p=V(x*2-1,y*2-1,.57).unproject(eye).applyMatrix4(cropped)
    near(p.x,x===area.x?-1:1);near(p.y,y===area.y?-1:1);near(p.z,.57)
  }
  for(const x of [-.91,.05,.63]){
    const node=new T.Mesh(new T.BoxGeometry(.1,.1,.1),mat)
    node.position.copy(V(x,.33,.99).unproject(eye))
    scene.add(node)
  }
  const visibility=streetVisibility(scene)
  visibility.cull(eye,null,false,area)
  assert.deepEqual(scene.children.map(n=>n.visible),[false,true,true])
  visibility.restore()
  visibility.cull(eye,V(),false)
  assert.ok(scene.children.every(n=>n.visible))
})

const playerRig=()=>{
  const keys=new Set(),camera=new T.PerspectiveCamera(55,1.5,.09,2900)
  const player=explorer(new T.Scene(),camera,keys,footprints(),mat)
  player.spawn('city',byId.get('soda'))
  player.setMobility('bike')
  return {player,keys,camera,root:player.root}
}

test('单车起步、转弯、制动和倒行，鞋底与脚踏贴合，握把与两手同轴',()=>canvas(()=>{
  const {player,keys,root}=playerRig()
  const grips=root.getObjectsByProperty('name','手套 · 握把')
  const boots=root.getObjectsByProperty('name','探索者 · 鞋底')
  const steps=root.getObjectsByProperty('name','单车 · 脚踏')
  const bars=root.getObjectByName('单车 · 车把'),crank=root.getObjectByName('单车 · 曲柄')
  const wheels=root.getObjectsByProperty('name','车轮')
  assert.deepEqual([grips.length,boots.length,steps.length,wheels.length],[2,2,2,2])
  let forward=0
  for(let frame=0;frame<360;frame++){
    keys.clear()
    keys.add(frame<95?'KeyW':frame<165?'Space':'KeyS')
    keys.add(frame<100?'KeyD':'KeyA')
    player.update(frame/60,1/60,{})
    near(crank.rotation.x*2.04,wheels[0].rotation.x)
    near(wheels[1].rotation.y,bars.rotation.y)
    if(frame===100)forward=crank.rotation.x
    for(const [i,boot] of boots.entries()){
      const foot=steps[i].worldToLocal(boot.localToWorld(V(0,-.102,.076)))
      near(foot.distanceTo(V(0,.017,0)),0)
      assert.ok(grips[i].visible)
      const point=bars.worldToLocal(grips[i].getWorldPosition(V()))
      near(point.distanceTo(V(i?.231:-.231,0,0)),0)
      const axis=bars.worldToLocal(grips[i].localToWorld(V(1,0,0))).sub(point)
      near(axis.x,1)
    }
  }
  assert.ok(forward>1&&crank.rotation.x<forward)
}))

test('骑行导航中开包取汽水，换肩时镜头留在面前，手套跟随瓶身并与瓶壁分离',()=>canvas(()=>{
  const {player,keys,root,camera}=playerRig(),life=createLife()
  const at=id=>{const [x,z]=byId.get(id).approach;return {x,z}}
  life.interact(at('bike-optics'))
  life.interact(at('soda'));life.garnish();life.interact(at('soda'));life.cancel()
  assert.ok(player.walkTo(byId.get('bus-optics')))
  player.update(.1,.1,life.state(player.position()))
  assert.ok(player.destination&&player.speed>0)
  assert.ok(life.eat('soda-extra'))
  player.halt()
  const start=player.position().clone()
  let first,last
  for(let j=0;j<107;j++){
    life.update(1/60,player.speed)
    if(j===48)player.swap()
    player.update(j/60,1/60,life.state(player.position()))
    near(start.distanceTo(player.position()),0)
    const glove=root.getObjectByName('手套 · 瓶身')
    const bottle=root.getObjectByName('出餐 · soda')
    assert.ok(glove.visible&&bottle.visible&&!player.destination)
    const hand=bottle.worldToLocal(glove.getWorldPosition(V())).multiplyScalar(.78)
    near(hand.distanceTo(V(.087,.135,0)),0)
    const p=glove.children[0].geometry.attributes.position
    if(j%10===0)for(let i=0;i<p.count;i++){
      const q=bottle.worldToLocal(glove.localToWorld(V().fromBufferAttribute(p,i)))
      assert.ok(Math.hypot(q.x,q.z)>.079,'手套穿入瓶身')
    }
    if(j>=47&&j<=72){
      const eye=root.worldToLocal(camera.position.clone())
      assert.ok(eye.z>.21)
      first??=eye.x;last=eye.x
    }
  }
  assert.ok(first>1&&last< -1)
  keys.add('KeyW')
  life.update(.04,0)
  player.update(2,.05,life.state(player.position()))
  assert.ok(!root.getObjectByName('手套 · 瓶身').visible)
  assert.equal(life.state(player.position()).wallet,92)
  assert.equal(life.state(player.position()).bag.length,0)
}))

test('七街区骑行穿过队列，前轮和握把留出行人侧身空间',()=>{
  const walls=footprints()
  for(const {point:[x,z],name} of districts){
    let previous
    for(let i=0;i<720;i++){
      const t=i/60,angle=2.26*t
      const player=bikeLane({x:x-.53+1.73*Math.sin(angle),z:z+.3+2.86*Math.cos(angle)},Math.PI/2+angle,4)
      const poses=[0,1,2,3].map(j=>pedestrian(x,z,j,t+(j<2?0:j*5.9),player,walls))
      passing(poses,x,player,walls)
      followCrowd(poses,previous,1/60,player,walls)
      for(const p of poses){
        const near=closestRider(player,p.x,p.z)
        const d=Math.hypot(p.x-near.x,p.z-near.z)
        assert.ok(d>.67,name+' '+i+' '+d)
        assert.ok(!walls.height(p.x,p.z,.22))
      }
      previous=poses
    }
  }
})


test('十二方向候乘灯、文字提示与实际门缝同步，进出站时乘客身体反向倾斜',()=>canvas(()=>{
  const street=new T.Scene(),travel=transport(street,mat)
  for(const item of stops){
    const accelerate=(2+.11*(item.duration-4))/item.duration
    const brake=1-accelerate
    const signs=[]
    for(const [phase,progress,waiting] of [['waiting',0,.5],['waiting',0,.87],['boarding',0,1],
      ['riding',.055,1],['riding',accelerate,1],['riding',.5,1],['riding',brake,1],['arrived',1,1]]){
      const s={phase,progress,waiting,item,traveling:true},motion=passage(s)
      const {scene}=travel(s,0)
      const vehicle=item.kind==='metro'?scene:street.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const signal=vehicle.getObjectByName(transitNames[item.kind]+' · 通行灯')
      const {r,g}=signal.children[0].material.color
      assert.equal(g>r,motion.clear)
      assert.equal(motion.clear,phase!=='waiting'&&motion.doors===1)
      if(phase==='waiting'&&waiting>.8)assert.match(travelCue(s),/开门|伸出/)
      if(phase==='boarding')assert.match(travelCue(s),/已开|就位/)
      const rider=vehicle.getObjectByName('乘客 · 橙色冲锋衣')
      const upper=rider.getObjectByName('乘客 · 上身')
      const lean=V(0,1,0).applyQuaternion(upper.quaternion).applyQuaternion(rider.quaternion)
      if(progress===accelerate||progress===brake)signs.push(Math.sign(lean.z))
      if(phase!=='riding'||progress===.5)near(lean.z,0)
      if(item.kind==='bus'){
        const brake=vehicle.getObjectByName('公交 · 高位制动灯').children[0]
        assert.equal(brake.material.color.r>1,motion.end&&motion.speed<1||motion.move===0)
      }
      if(item.kind==='ferry')assert.equal(signal.scale.z,motion.end?1:-1)
    }
    assert.deepEqual(signs,item.kind==='metro'?[1,-1]:[-1,1])
  }
}))

test('七区各店门帘保留字间开缝、门口净空，江汉路钟面同步场景时刻',()=>canvas(()=>{
  for(const district of districts)for(const name of district.shops){
    const mesh=curtain(new T.Group(),district,name,{value:0},1)
    assert.ok(mesh.userData.dynamic)
    assert.equal(mesh.geometry.index.count,name.length*192)
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      assert.ok(p.getY(i)>2.02&&p.getY(i)<2.58)
      assert.ok(Math.abs(p.getX(i))<.71&&p.getZ(i)<.24)
    }
    for(let i=45;i<p.count;i+=45)near(p.getX(i)-p.getX(i-37),.014)
  }
  const g=new T.Group(),update=shopClock(g,mat)
  for(const h of [12,17.5,20.25,23.99]){
    update(h)
    near(g.getObjectByName('时针').rotation.z,-h*Math.PI/6)
    near(g.getObjectByName('分针').rotation.z,-h*2*Math.PI)
  }
}))

test('逐顶点检查八个摊位交接中指垫到盘沿、碗沿和瓶壁的净距',()=>{
  for(const {id} of foodStalls){
    const parent=new T.Scene()
    const apply=checkout(parent,mat,byId.get(id),()=>{})
    const hand=parent.getObjectByName('接餐手套')
    const pos=hand.children[0].geometry.attributes.position
    const bowl=['hotdry','soup','noodles'].includes(id)
    let closest=Infinity
    for(let i=40;i<=90;i++){
      const pose=exchangePose(id,i/100)
      apply(true,true,pose)
      hand.updateMatrixWorld()
      const center=V(0,pose.y,pose.z)
      for(let j=0;j<pos.count;j++){
        const p=V().fromBufferAttribute(pos,j).applyMatrix4(hand.matrixWorld).sub(center)
        if(p.y<0)continue
        const radius=id==='soda'?(p.y<.274?.08:0):bowl?
          (p.y>.159?0:p.y>.122?.201:.093+(p.y-.018)*.1/.128):
          (p.y>.045?0:p.y>.037?.225:.183+(p.y-.001)*.052/.036)
        closest=Math.min(closest,Math.hypot(p.x,p.z)-radius)
      }
    }
    assert.ok(closest>0&&closest<.002,id+' '+closest)
  }
})
