import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {waterBounds} from '../src/water-view.js'
import {bank,han,inLake} from '../src/ground.js'
import {sampleFilm,shots,startOf} from '../src/cinema.js'
import {streetscape,pedestrian,passing} from '../src/streetscape.js'
import {districts,foodStalls,footprints,stops} from '../src/streets.js'
import {transport} from '../src/transit.js'
import {gangway,plankAxis,plankGrip} from '../src/gangway.js'
import {explorer} from '../src/explorer.js'
import {vessel} from '../src/exchange.js'
import {servingPose} from '../src/cuisine.js'

const mat=new T.MeshStandardMaterial()
const camera=()=>new T.PerspectiveCamera(52,1.5,.09,2900)
const near=(x,y,tolerance=.0001)=>assert.ok(Math.abs(x-y)<tolerance,x+' ≠ '+y)
function canvas(fn){
  const ctx={fillRect(){},strokeRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{return fn()}finally{delete globalThis.document}
}

test('逐镜检查水面投影，岸线与湖心不误裁，背向江湖时跳过倒影',()=>{
  const eye=camera(),target=V(),vp=new T.Matrix4(),samples=[]
  for(let z=-570;z<=490;z+=6){
    for(const s of [-1,0,1])samples.push(V(bank(z,s),0,z))
    if(z< -42)for(const v of [-7,0,9])samples.push(V(z,0,han(z)+v))
  }
  for(let x=161;x<=362;x+=4)for(let z=-344;z< -105;z+=4)if(inLake(x,z))samples.push(V(x,0,z))
  for(const [i,shot] of shots.entries())for(let j=0;j<12;j++){
    const pose=sampleFilm(startOf(i)+shot.seconds*j/12,eye.position,target)
    eye.fov=pose.fov;eye.updateProjectionMatrix()
    eye.lookAt(target);eye.rotateZ(pose.roll);eye.updateMatrixWorld()
    vp.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    const bounds=waterBounds(vp,eye.position)
    for(const p of samples){
      if(p.distanceTo(eye.position)>370)continue
      const ndc=p.clone().applyMatrix4(vp)
      if(Math.max(...ndc.toArray().map(Math.abs))>1)continue
      const u=.5+.5*ndc.x,v=.5-.5*ndc.y
      assert.ok(bounds&&u>=bounds[0]&&u<=bounds[2]&&v>=bounds[1]&&v<=bounds[3],shot.place.name+' '+p.toArray())
    }
  }
  eye.position.set(417,12,15);eye.lookAt(480,2,15);eye.updateMatrixWorld()
  assert.equal(waterBounds(vp.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse),eye.position),null)
})

test('七街区会车时给玩家留位，绕行单车架，避免两人挤向同侧',()=>{
  const obstacles=footprints()
  for(const {point:[x,z],name} of districts){
    for(const dx of [-3,-2.6,-2.2,-1.8,-1.5,-1.1,-.75,0,.65])for(const dz of [-6,0,6]){
      const player={x:x+dx,z:z+dz}
      if(obstacles.height(player.x,player.z))continue
      for(let i=0;i<560;i++){
        const poses=[0,1,2,3].map(j=>pedestrian(x,z,j,i*.05+(j<2?0:j*5.9),player,obstacles))
        passing(poses,x,player,obstacles)
        const [,,a,b]=poses
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.79,name+' '+i)
        for(const p of [a,b]){
          assert.ok(!obstacles.height(p.x,p.z,.22))
          assert.ok(Math.hypot(p.x-player.x,p.z-player.z)>.59)
        }
      }
    }
  }
})

test('八个摊位从亮码、收款、递出到接手，测量真实手腕和餐具外沿',()=>canvas(()=>{
  const scene=new T.Scene(),eye=camera()
  const draw=streetscape(scene,mat,footprints(),{lamps:{value:1}},mat)
  for(const item of foodStalls){
    const [x,z]=item.point
    eye.position.set(x-3.46,3.65,z+.32)
    const plate=scene.getObjectByName('出餐 · '+item.id),stall=plate.parent
    const hands=stall.getObjectsByProperty('name','摊主 · 扣住器皿')
    const phone=stall.getObjectByName('扫码付款'),glove=stall.getObjectByName('接餐手套')
    const {radius,height}=vessel(item.id)
    assert.equal(hands.length,2)
    let previous=0
    for(let j=-1;j<=100;j++){
      const age=j/100
      draw(eye,eye.position,7+age,17.5,true,{phase:j<0?'order':'served',item,age,extra:true})
      assert.equal(phone.getObjectByName('到账').visible,j>=0)
      assert.equal(phone.visible,j<66)
      assert.equal(glove.visible,j>39)
      assert.ok(plate.position.z>=previous&&plate.position.y>=1.0125)
      previous=plate.position.z
      for(const palm of hands){
        const p=plate.worldToLocal(palm.getWorldPosition(V()))
        near(Math.abs(p.x),radius+.032)
        near(p.y,height)
        near(p.z,-.017)
        const axis=plate.worldToLocal(palm.localToWorld(V(0,1,0))).sub(p)
        near(axis.y,1)
      }
    }
    near(glove.position.z-plate.position.z,radius+.036)
    draw(eye,eye.position,9,17.5,true,{phase:'walk',item})
    assert.ok(!phone.visible&&!glove.visible)
  }
}))

test('口型跟随头部，筷尖、食物和瓶口对准嘴唇，收餐时复原',()=>canvas(()=>{
  const player=explorer(new T.Scene(),camera(),new Set(),footprints(),mat)
  for(const item of foodStalls){
    player.spawn('city',item)
    player.update(3,.016,{snack:item,age:.9})
    const actor=player.root
    const lip=actor.worldToLocal(actor.getObjectByName('唇口').getWorldPosition(V())).add(V(0,0,.007))
    const sip=item.id==='soda',noodles=['soup','hotdry','noodles'].includes(item.id)
    const object=actor.getObjectByName(sip?'出餐 · soda':noodles?'挑面 · 竹筷':'手持小食')
    const p=actor.worldToLocal(object.localToWorld(V(0,sip?.409:0,0)))
    assert.ok(p.distanceTo(lip)<.003,item.id+' '+p.distanceTo(lip))
    if(noodles)for(const age of [0,.34,.82,.9,1.4]){
      const {tip,right,lift}=servingPose(item.id,age)
      near(right.distanceTo(tip.add(V(.187,.11,.082).applyAxisAngle(V(0,0,1),-.36*lift))),0)
    }
    player.update(4,.016,{snack:null})
    assert.ok(!actor.getObjectByName('进食 · 下颌').visible)
  }
}))

test('十二方向上下车每 10 毫秒检查手套环绕扶栏、公交踏板接触和地铁门净空',()=>canvas(()=>{
  const scene=new T.Scene(),travel=transport(scene,mat)
  for(const item of stops)for(const end of [0,1]){
    let contacts=0
    for(let j=0;j<=200;j++){
      const progress=end+(end?-1:1)*j*.01/item.duration
      const view=travel({item,progress,traveling:true,phase:'riding'},0)
      const vehicle=item.kind==='metro'?view.scene:scene.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const rider=vehicle.getObjectByName('乘客 · 橙色冲锋衣')
      const local=(node,point=V())=>vehicle.worldToLocal(node.localToWorld(point))
      for(const glove of rider.getObjectsByProperty('name','扶握').filter(n=>n.visible)){
        const p=local(glove),axis=local(glove,V(0,1,0)).sub(p)
        const rail=item.kind==='ferry'?plankGrip(rider.position):
          item.kind==='bus'?V(item.reverse?-.896:.896,1.65,.753):V(1.14,1.27,-1.83)
        near(p.distanceTo(rail),0,.004)
        const tangent=item.kind==='ferry'?plankAxis(rider.position):V(0,1,0)
        near(axis.dot(tangent),1)
        contacts++
      }
      if(item.kind==='metro'){
        const frames=vehicle.getObjectsByProperty('name','站台屏蔽门')
        assert.equal(frames.length,2)
        if(Math.abs(rider.position.x-1.823)<.37){
          for(const leaf of frames)assert.ok(Math.abs(leaf.position.z-rider.position.z)>.94)
        }
        if(j===200)for(const leaf of frames)near(Math.abs(leaf.position.z),.636)
      }else if(item.kind==='bus'&&j<82){
        let planted=false
        for(const shoe of rider.getObjectsByProperty('name','鞋底')){
          const corners=[-.0715,.0715].flatMap(x=>[-.0795,.1555].map(z=>local(shoe,V(x,-.058,z))))
          const floor=Math.min(...corners.map(q=>Math.abs(q.x)))<1.425?.4155:.32
          const gap=corners[0].y-floor
          assert.ok(gap>-.001)
          if(gap<.002)planted=true
        }
        assert.ok(planted)
      }else if(item.kind==='ferry'&&j===0){
        assert.equal(vehicle.getObjectByName('轮渡 · 船艏浪').material.uniforms.speed.value,0)
        near(vehicle.getObjectByName('轮渡登船板').position.y,gangway.deck)
      }
    }
    assert.ok(contacts>=40,item.id+' '+contacts)
  }
}))
