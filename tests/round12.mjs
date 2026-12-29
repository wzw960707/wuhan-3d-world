import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {Batch,V} from '../src/build.js'
import {crafts,craftPlayer} from '../src/crafts.js'
import {byId,footprints,stops,districts,places,foodStalls} from '../src/streets.js'
import {createLife} from '../src/life.js'
import {passengerView} from '../src/ride-view.js'
import {passage} from '../src/passage.js'
import {transport} from '../src/transit.js'
import {workshop} from '../src/workshop.js'
import {windowGarden} from '../src/veranda.js'
import {explorer} from '../src/explorer.js'
import {garnish,season} from '../src/cuisine.js'
import {snacks,pinch} from '../src/snack.js'

const near=(a,b=0,error=.0001)=>assert.ok(Math.abs(a-b)<error,a+' ≠ '+b)
const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
const at=({approach:[x,z]})=>({x,z})
function withCanvas(fn){
  const context={fillText(){},fillRect(){},strokeRect(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>context})}
  try{fn()}finally{delete globalThis.document}
}

test('七区步行和骑行到 32 家店，退出仍在门前，原摊位与站点保持优先',()=>withCanvas(()=>{
  const walls=footprints()
  const player=explorer(new T.Scene(),new T.PerspectiveCamera(),new Set(),walls,mat)
  for(const shop of crafts)for(const bike of [false,true]){
    const d=districts.find(d=>d.name===shop.district)
    const life=createLife(),entry=byId.get(d.food)
    if(bike)life.interact(at(byId.get('bike-'+d.id)))
    player.spawn('city',entry)
    player.setMobility(bike?'bike':'walk')
    assert.ok(player.walkTo(shop),shop.name)
    for(let i=0;i<160&&player.destination;i++)player.update(i*.05,.05,{})
    assert.equal(player.destination,null)
    const p=player.position()
    near(Math.hypot(p.x-at(shop).x,p.z-at(shop).z))
    assert.equal(life.state(p).item,shop,shop.name)
    assert.equal(life.state(p).action,'近看手艺')
    life.interact(p)
    assert.equal(life.phase,'craft')
    life.cancel()
    assert.equal(life.state(p).item,shop)
    assert.equal(life.state(p).wallet,100)
    assert.equal(life.state(p).bike,bike)
  }
  const life=createLife()
  for(const place of places)assert.equal(life.state(at(place)).item,place)
}))

test('店铺演示能够定格、反向拖动、续播，换店和退出清除滑条状态',()=>{
  const player=craftPlayer()
  for(const shop of crafts){
    assert.equal(player.read(shop,3).manual,false)
    for(const value of [0,.63,.3,1,1.5,-.1]){
      player.seek(shop,6,value)
      const state=player.read(shop,11)
      assert.equal(state.manual,true)
      near(state.position,Math.max(0,Math.min(1,value)))
    }
    player.seek(shop,18,.21)
    player.seek(shop,37,null)
    near(player.read(shop,37).position,.21)
    assert.ok(player.read(shop,37.3).position>.21)
    player.seek(shop,40,.46)
  }
  assert.equal(player.read(null,41),null)
  assert.equal(player.read(crafts.at(-1),42).manual,false)
})

test('八种手艺同步响应工具，逆向操作保持手腕贴合，纸页弧长和握点不漂移',()=>{
  for(const [index,shop] of crafts.entries()){
    const parent=new T.Group(),update=workshop(new Batch(parent,'店面'),mat,shop.name,0x533526,index)
    const detail=parent.getObjectByName('手艺 · '+shop.job)
    const socket=parent.getObjectByName('握点'),arm=parent.getObjectByName('店员 · 小臂')
    assert.ok(detail)
    const sample=(turn,time)=>{
      update(time,true,turn)
      parent.updateMatrixWorld(true)
      const p=socket.getWorldPosition(V())
      near(p.distanceTo(arm.localToWorld(V(0,-.321,0))),0,.001)
      if(shop.job==='翻页'){
        const g=detail.children[0].geometry.attributes.position
        for(let i=0;i<g.count;i+=4)near(V().fromBufferAttribute(g,i).distanceTo(V().fromBufferAttribute(g,i+3)),.016,.00005)
      }
      return p
    }
    for(let j=0;j<=50;j++){
      const start=sample(j/50,1)
      sample(1-j/50,2)
      near(start.distanceTo(sample(j/50,30)))
    }
    if(shop.job==='揭笼'||shop.job==='斟茶'){
      const node=parent.getObjectByName(shop.job==='揭笼'?'蒸汽':'茶汤')
      sample(0,0);assert.ok(!node.visible)
      sample(.5,0);assert.ok(node.visible)
    }
  }
})

test('各区转角窗台植栽不越过原碰撞边界或门洞，左右都能保留人行净空',()=>{
  const signatures=new Set()
  for(const d of districts)for(const side of [-1,1]){
    const b=new Batch(new T.Scene(),d.name)
    windowGarden(b,d.id,side,1)
    for(let i=0;i<b.vertices.length;i+=3){
      const [x,y,z]=b.vertices.slice(i,i+3)
      assert.ok(x*side>1&&x*side<2.7&&z<.4385&&y<1.11,d.name+' '+[x,y,z])
    }
    signatures.add(b.colors.slice(0,3).join())
  }
  assert.equal(signatures.size,7)
})

test('双向车船转头不改变车位、观察点、焦距与行程，报站灯循实际里程',()=>withCanvas(()=>{
  const travel=transport(new T.Scene(),mat)
  const view=passengerView()
  for(const item of stops){
    view.set(true)
    const life=createLife(),p=at(item)
    life.interact(p);life.update(6,0);life.interact(p)
    for(const progress of [0,.08,.2,.46,.5,.66,.83,.97,1]){
      const state={item,phase:'riding',progress,waiting:1,traveling:true,windowView:true}
      const pose=travel(state,2)
      const eye=pose.eye.clone(),target=pose.target.clone(),anchor=pose.anchor.clone()
      const vehicle=item.kind==='metro'?pose.scene:pose.scene.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const display=vehicle.getObjectByName('车船 · 报站屏')
      const signs=display.children.filter(n=>n.isMesh&&n.visible)
      assert.deepEqual(signs.map(n=>n.name),[item.line+' → '+item.destinationName])
      const width=signs[0].geometry.parameters.width
      near(display.getObjectByName('线路 · 位置').position.x,(passage(state).move-.5)*width*.9)
      for(const side of [-1,1]){
        view.turn(item.kind,20*side,15*side)
        const rotated=travel({...state,look:view.update(.1,true)},2)
        near(anchor.distanceTo(rotated.anchor))
        near(eye.distanceTo(rotated.eye))
        near(eye.distanceTo(rotated.target),eye.distanceTo(target))
        assert.ok(rotated.target.distanceTo(target)>1)
        view.centre()
        near(view.update(2,false).length())
      }
    }
    view.set(false)
    life.update(item.duration,0)
    const arrival=life.state(p)
    assert.ok(arrival.prompt.includes(arrival.flow.queue+' 人候乘'))
    assert.equal(arrival.wallet,100-item.fare)
  }
}))

test('豆皮、面窝、花糕和鸭脖咬后保留原大小与余量，双手逐帧贴合，收起清空',()=>withCanvas(()=>{
  const player=explorer(new T.Scene(),new T.PerspectiveCamera(55,1.5,.09,2900),new Set(),footprints(),mat)
  const root=player.root
  for(const id of Object.keys(snacks))for(const mode of ['walk','bike']){
    const snack={...byId.get(id),extra:true}
    player.spawn('city',snack)
    player.setMobility(mode)
    for(let frame=0;frame<180;frame++){
      const age=frame/100
      player.update(age,.01,{snack,age})
      root.updateMatrixWorld(true)
      const plate=root.getObjectByName('出餐 · '+id)
      const piece=root.getObjectsByProperty('name','手持小食').find(n=>n.visible)
      const left=root.getObjectByName('手套 · 托盘'),right=root.getObjectByName('手套 · 捏取 '+id)
      assert.ok(left.visible&&right.visible&&plate.visible)
      assert.equal(piece.getObjectByName('咬下的一口').visible,age<.96)
      near(piece.scale.distanceTo(V(1,1,1)))
      for(const [glove,object,point] of [[left,plate,V(-.17,.005,.013).divideScalar(.78)],[right,piece,pinch(id)]]){
        near(glove.getWorldPosition(V()).distanceTo(object.localToWorld(point)),0,.001)
        near(glove.getWorldQuaternion(new T.Quaternion()).angleTo(object.getWorldQuaternion(new T.Quaternion())),0,.001)
      }
      const lip=root.getObjectByName('唇口')
      const gap=piece.getWorldPosition(V()).distanceTo(lip.parent.localToWorld(lip.position.clone().add(V(0,0,.007))))
      if(frame>=71&&frame<=95)near(gap)
      if(frame>=121)assert.ok(gap>.049,id+' '+gap)
    }
    player.update(2,.01,{})
    for(const name of ['手套 · 捏取 '+id,'手套 · 托盘','手持小食'])assert.ok(!root.getObjectsByProperty('name',name).some(n=>n.visible))
  }
}))

test('八摊加料可以撤回，慢帧可见落料，立即付款时配料不悬空或重复扣费',()=>{
  for(const item of foodStalls){
    const node=garnish(new T.Group(),mat,item.id)
    const vertices=node.children[0].geometry.attributes.position
    const original=vertices.array.slice()
    const life=createLife(),p=at(item)
    life.interact(p)
    life.update(8,0)
    life.garnish()
    let frames=0
    do{
      const {garnishAge}=life.state(p)
      season(node,item.id,garnishAge)
      if(garnishAge<.37)assert.ok(node.position.y>0||vertices.getY(0)>original[1])
      life.update(life.frameStep(2),0)
      frames++
    }while(life.state(p).garnishAge<.54)
    assert.ok(frames>=4)
    life.garnish()
    assert.ok(!life.state(p).extra)
    season(node,item.id,null)
    assert.deepEqual(vertices.array,original)
    life.garnish()
    season(node,item.id,0)
    life.interact(p)
    const state=life.state(p)
    assert.equal(state.wallet,100-item.price)
    assert.ok(state.extra&&state.garnishAge===null)
    season(node,item.id,state.garnishAge)
    near(node.position.length())
    near(node.rotation.z)
    assert.deepEqual(vertices.array,original)
    assert.equal(state.bag[0].key,item.id+'-extra')
  }
})
