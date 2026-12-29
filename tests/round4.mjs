import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {cells,behindWall} from '../src/visibility.js'
import {sampleTransfer,passenger} from '../src/passenger.js'
import {byId,stops,foodStalls,districts,footprints,shopPlots} from '../src/streets.js'
import {transport} from '../src/transit.js'
import {laneOffset} from '../src/suspension.js'
import {meal,servingPose} from '../src/cuisine.js'
import {explorer} from '../src/explorer.js'
import {streetscape} from '../src/streetscape.js'
import {createLife} from '../src/life.js'
import {V} from '../src/build.js'

const mat=new T.MeshStandardMaterial()
const near=(a,b,margin=.0001)=>assert.ok(Math.abs(a-b)<margin,a+' ≠ '+b)
function canvas(fn){
  const ctx={fillRect(){},strokeRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{return fn()}finally{delete globalThis.document}
}
test('分块后索引不重不漏，包围盒完整，店面不误挡露出屋檐的楼和近物',()=>{
  const geometry=new T.BoxGeometry(26,13,7)
  const parts=cells(geometry,6)
  const indices=g=>Array.from(g.index.array)
  assert.ok(parts.length>1)
  assert.deepEqual(parts.flatMap(indices).sort(),indices(geometry).sort())
  for(const part of parts){
    assert.equal(part.attributes.uv,geometry.attributes.uv)
    for(const i of indices(part))assert.ok(part.boundingBox.containsPoint(V().fromBufferAttribute(part.attributes.position,i)))
  }
  for(const side of [-1,1]){
    const eye=V(0,3,0),wall={x:side*5,z:0,top:6}
    const box=(x,h,z)=>new T.Box3().setFromCenterAndSize(V(x*side,h,z),V(2,2,2))
    assert.ok(behindWall(box(14,4,1),eye,wall))
    for(const b of [box(8,9,0),box(6,4,0),box(14,2,10)])assert.ok(!behindWall(b,eye,wall))
  }
})

test('按三维弧长通过不等长路段，接近座位时平滑转身，回程共享落座位置',()=>{
  const route=[[0,0,0],[0,0,3],[.4,.3,3],[2.4,.3,3]]
  for(const end of [true,false]){
    let prev
    for(let i=0;i<=1000;i++){
      const t=i/1000
      const p=sampleTransfer(route,t,end,Math.PI/2)
      near(p.distance,5.5*Math.min(1,t/.89))
      if(prev){
        assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<.0063)
        assert.ok(Math.abs(Math.sin((p.yaw-prev.yaw)/2))<.032)
      }
      prev=p
    }
    near(prev.sit,1)
    near(Math.sin(prev.yaw),1)
  }
})

test('落座、迈步和扶杆各自保持四肢长度，支撑脚贴地',()=>{
  const {root,pose}=passenger(new T.Scene(),mat,undefined,true)
  for(const sit of [0,.1,.42,.78,1])for(const stride of [-1,0,1]){
    const grip=V(.47,1.29,.29)
    pose(0,0,0,0,sit,stride*(1-sit),grip)
    root.updateMatrixWorld(true)
    const shoes=root.children.filter(n=>n.name==='大腿').map(n=>n.getObjectByName('鞋底'))
    assert.equal(shoes.length,2)
    const ys=shoes.map(n=>n.getWorldPosition(V()).y-.058)
    near(Math.min(...ys),0,.002)
    for(const leg of shoes){
      near(leg.position.length(),.405)
      near(leg.parent.position.length(),.4)
      near(leg.getWorldQuaternion(new T.Quaternion()).angleTo(new T.Quaternion()),0)
    }
    if(sit===0){
      const hand=root.children.filter(n=>n.name==='上臂')[1].getObjectByName('前臂')
      near(hand.localToWorld(V(0,-.326,0)).distanceTo(grip),0)
    }
  }
})

test('公交相邻车道保留车宽和余量，反向让行连续，远离 401 后回到原车道',()=>{
  const rows=[-1.64,-.58,.58,1.64]
  let previous
  for(let d=-64;d<=64;d+=.125){
    const slots=rows.map(z=>laneOffset(z,d))
    for(let i=0;i<slots.length;i++){
      if(i)assert.ok(slots[i]-slots[i-1]>.62)
      if(previous)assert.ok(Math.abs(previous[i]-slots[i])<.018)
      if(Math.abs(d)<=9)assert.ok(slots[i]+.275<0)
      if(Math.abs(d)>=39)near(slots[i],rows[i])
    }
    previous=slots
  }
})

test('12 个方向的乘客机位随车体俯仰，双向船头通过桥孔且不改变定位',()=>canvas(()=>{
  const travel=transport(new T.Scene(),mat)
  for(const item of stops){
    for(let i=0;i<=200;i++){
      const state={item,progress:i/200,phase:'riding',traveling:true,waiting:1}
      const normal=travel(state,i*.05)
      const prior=normal.eye.clone(),pin=normal.anchor.clone()
      const {eye,target,forward,anchor}=travel({...state,windowView:true},i*.05)
      near(pin.distanceTo(anchor),0)
      assert.ok(prior.distanceTo(eye)>.5)
      if(item.kind==='metro')assert.ok(Math.abs(eye.x)<1.61&&eye.y>1&&eye.y<2)
      else assert.ok(target.clone().sub(eye).normalize().dot(forward)>.98)
      if(item.kind==='ferry')for(let j=0;j<=25;j++){
        const p=eye.clone().lerp(target,j/25)
        if(Math.abs(p.z)<3.1){
          assert.ok(Math.abs(p.x+12)<4.76,'桥墩 '+p.toArray())
          assert.ok(p.y>1&&p.y<5.46)
        }
      }
    }
  }
}))

test('八个摊位的餐具分别与双手、瓶口和筷尖对准，进食后收回',()=>canvas(()=>{
  const scene=new T.Scene()
  const player=explorer(scene,new T.PerspectiveCamera(55,1.5,.09,2900),new Set(),footprints(),mat)
  for(const item of foodStalls){
    const food=meal(new T.Group(),mat,item.id)
    for(let i=0;i<=18;i++){
      const age=i*.1
      const {left,right,lift,bowl,tilt,tip}=food.pose(age)
      for(const v of [left,right,bowl,tip])assert.ok(v.toArray().every(Number.isFinite))
      if(i===9){
        near(lift,1)
        if(item.id==='soda')near(bowl.clone().add(V(0,.409*.78,0).applyAxisAngle(V(1,0,0),tilt)).distanceTo(tip),0)
      }
    }
    player.spawn('city',item)
    player.update(.9,.016,{snack:item,age:.9})
    const node=player.root.getObjectByName('出餐 · '+item.id)
    assert.ok(node.visible)
    near(node.position.distanceTo(servingPose(item.id,.9).bowl),0)
    player.update(2,.016,{snack:null})
    assert.ok(!node.visible)
  }
}))

test('七个街区的店面具有近远两级和侧墙店招，取餐不会重复扣款',()=>canvas(()=>{
  const scene=new T.Scene()
  streetscape(scene,mat,footprints(),{lamps:{value:.75}},mat)
  for(const d of districts){
    const root=scene.getObjectByName(d.name)
    const shops=root.children.filter(n=>n.isLOD)
    assert.equal(shops.length,shopPlots(d).length)
    assert.ok(shops.some(lod=>lod.levels[0].object.children.length>2))
    for(const shop of shops){
      const [a,b]=shop.levels.map(({object})=>{
        let indices=0
        object.traverse(node=>{if(node.isMesh)indices+=node.geometry.index.count})
        return indices
      })
      assert.ok(a>b*4)
    }
    const life=createLife(),item=byId.get(d.food),[x,z]=item.approach
    life.interact({x,z});life.interact({x,z});life.cancel();life.cancel()
    const state=life.state({x,z})
    assert.equal(state.wallet,100-item.price)
    assert.match(state.toast,/打包/)
    assert.equal(state.bag[0].count,1)
  }
}))

test('两端登乘和驶离时镜头视线避开码头与公交站顶棚',()=>canvas(()=>{
  const travel=transport(new T.Scene(),mat)
  for(const item of stops.filter(s=>s.kind!=='metro')){
    const other=byId.get(item.destinationId)
    const shelters=[item,other].map(stop=>{
      const [x,z]=stop.point
      const across=Math.abs(Math.sin(stop.yaw))>.5
      return new T.Box3().setFromCenterAndSize(V(x,4.72,z),V(across?2:4.8,.22,across?4.8:2))
    })
    for(let i=0;i<=1000;i++){
      if(i>300&&i<700)continue
      const {eye,target}=travel({item,progress:i/1000,phase:'riding',traveling:true,waiting:1},i/60)
      const ray=new T.Ray(eye,target.clone().sub(eye).normalize())
      for(const box of shelters){
        const point=ray.intersectBox(box,V())
        if(point)assert.ok(point.distanceTo(eye)>eye.distanceTo(target),item.id+' '+i+' '+point.toArray())
      }
    }
  }
}))
