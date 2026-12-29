import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {V} from '../src/build.js'
import {byId,stops,footprints} from '../src/streets.js'
import {openEnd,passage,passengerFlow} from '../src/passage.js'
import {crafts,frameCraft} from '../src/crafts.js'
import {createLife} from '../src/life.js'
import {transport} from '../src/transit.js'
import {explorer} from '../src/explorer.js'
import {meal} from '../src/cuisine.js'
import {crownBands,crownProfile} from '../src/trees.js'
import {sightlines} from './storefronts.mjs'

const mat=new T.MeshStandardMaterial({side:T.DoubleSide})
const near=(a,b=0,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)
function withCanvas(fn){
  const context={fillRect(){},strokeRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>context})}
  try{return fn()}finally{delete globalThis.document}
}

test('七街区 32 家店从人行道有连续可见的经营动作，含门扇、摊位和邻店遮挡',()=>{
  const rows=sightlines()
  assert.equal(rows.length,32)
  assert.equal(new Set(rows.map(r=>r.job)).size,8)
  for(const r of rows){
    assert.equal(r.best,12,r.name)
    assert.ok(r.clear>=5,r.name+' '+r.clear)
  }
  const fraction=rows.reduce((n,r)=>n+r.seen,0)/rows.reduce((n,r)=>n+r.samples,0)
  assert.ok(fraction>.74,'visibility '+fraction)
})

test('十二方向独立计班，取消不换班，连按不重复扣款，下一趟改变上下客人数',()=>{
  for(const item of stops){
    const life=createLife(),[x,z]=item.approach,p={x,z}
    const observed=new Set()
    for(let run=0;run<3;run++){
      life.interact(p)
      const flow=life.state(p).flow
      observed.add(flow.queue)
      assert.deepEqual(flow,passengerFlow(item,run))
      life.update(5,0)
      assert.match(life.state(p).prompt,new RegExp(flow.leaving+' 人'))
      life.cancel()
      life.interact(p)
      assert.deepEqual(life.state(p).flow,flow)
      life.update(6,0)
      assert.equal(life.state(p).wallet,100-run*item.fare)
      life.interact(p)
      life.interact(p)
      assert.equal(life.state(p).wallet,100-(run+1)*item.fare)
      assert.deepEqual(life.state(p).flow,flow)
      life.update(item.duration,0)
      const dest=life.interact(p)
      assert.equal(life.state(p).flow,null)
      const [u,v]=dest.approach
      life.interact({x:u,z:v})
      assert.deepEqual(life.state({x:u,z:v}).flow,passengerFlow(dest))
      life.cancel()
    }
    assert.equal(observed.size,3)
  }
})

test('拥挤班次先下后上，额外乘客与镜头、门扇、扶杆逐帧保持净空',()=>withCanvas(()=>{
  const street=new T.Scene(),travel=transport(street,mat)
  for(const item of stops){
    const indoor=item.kind==='metro',bus=item.kind==='bus'
    const flow={boarding:2,leaving:2,queue:3}
    const point=V(),line=new T.Line3()
    let distance=Infinity,pole=Infinity,door=Infinity,lens=Infinity,occlusion=Infinity
    for(const phase of ['waiting','enter','exit'])for(let i=0;i<=100;i++){
      const t=i/100
      const state={traveling:true,item,flow,phase:phase==='waiting'?'waiting':'riding',
        waiting:phase==='waiting'?.72+.28*t:1,
        progress:phase==='exit'?1-2*(1-t)/item.duration:phase==='waiting'?0:2*t/item.duration}
      const {scene,eye}=travel(state,t)
      const coach=indoor?scene:scene.getObjectByName(bus?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const fixed=scene.children.find(n=>n.name==='站台 · 客流'&&n.visible)||scene.getObjectByName('站台灯箱').getObjectByName('站台 · 客流')
      const riders=[coach.getObjectByName('乘客 · 橙色冲锋衣'),coach.getObjectByName('同行 · 上客'),
        ...fixed.children.filter(n=>n.visible)]
      assert.equal(riders.length,phase==='exit'?5:4)
      const positions=riders.map(n=>n.getWorldPosition(V()))
      const inverse=coach.matrixWorld.clone().invert()
      const leaves=coach.getObjectsByProperty('name',bus?'公交车门':indoor?'地铁车门':'船端安全门')
      if(indoor)leaves.push(...coach.getObjectsByProperty('name','站台屏蔽门'))
      const bounds=leaves.map(n=>new T.Box3().setFromObject(n,true))
      const doors=passage(state).doors
      if(phase==='waiting'&&state.waiting>=openEnd)assert.equal(doors,1)
      line.set(eye,positions[0].clone().add(V(0,.51,0)))
      for(let a=1;a<riders.length;a++){
        const p=positions[a]
        for(const q of positions.slice(0,a))distance=Math.min(distance,Math.hypot(p.x-q.x,p.z-q.z))
        const chest=p.clone().add(V(0,.47,0))
        lens=Math.min(lens,chest.distanceTo(eye))
        occlusion=Math.min(occlusion,line.closestPointToPoint(chest,true,point).distanceTo(chest))
        riders[a].updateWorldMatrix(true,true)
        riders[a].traverseVisible(n=>{
          if(!n.isMesh)return
          const vertices=n.geometry.attributes.position
          const matrix=inverse.clone().multiply(n.matrixWorld)
          // Scan each vertex near the door instead of a coarse axis-aligned
          // body box, which includes the gap between the arms.
          for(let j=0;j<vertices.count;j++){
            point.fromBufferAttribute(vertices,j).applyMatrix4(matrix)
            if(bus||indoor){
              const dx=Math.abs(point.x)-(bus?.896:1.14),dz=Math.abs(point.z)-(bus?.753:1.83)
              pole=Math.min(pole,dx*dx+dz*dz)
            }
            if(bus?Math.abs(Math.abs(point.x)-1.185)>.21:indoor?point.x<1.52||point.x>1.96:Math.abs(Math.abs(point.z)-4.42)>.18)continue
            point.applyMatrix4(coach.matrixWorld)
            for(const box of bounds)door=Math.min(door,box.distanceToPoint(point))
          }
        })
      }
    }
    const report=JSON.stringify({id:item.id,distance,pole:Math.sqrt(pole),door,lens,occlusion})
    assert.ok(distance>.59&&pole>.05**2&&door>.02&&lens>1.3&&occlusion>.25,report)
  }
}))

test('三类候乘人数重用同一套车站模型，往返切换后没有残留人物',()=>withCanvas(()=>{
  const street=new T.Scene(),travel=transport(street,mat)
  for(const item of stops)for(const run of [1,2,0,2,1]){
    const flow=passengerFlow(item,run)
    for(const phase of ['waiting','arrived']){
      const {scene}=travel({item,flow,phase,waiting:.9,progress:Number(phase==='arrived'),traveling:true},1)
      const vehicle=item.kind==='metro'?scene:scene.getObjectByName(item.kind==='bus'?'公交 · 低地板客车':'江城号 · 双层轮渡')
      const fixed=scene.children.find(n=>n.name==='站台 · 客流'&&n.visible)||scene.getObjectByName('站台灯箱').getObjectByName('站台 · 客流')
      assert.equal(fixed.children.filter(n=>n.visible).length,phase==='waiting'?flow.leaving:flow.queue)
      assert.equal(vehicle.getObjectByName('同行 · 上客').visible,flow.boarding===2)
    }
    travel(null,0)
    assert.ok(!street.children.some(n=>n.name==='站台 · 客流'&&n.visible))
  }
}))

test('汤面与热干面合筷后才离碗，挑面端接触两支筷子并避开加料油条',()=>{
  for(const id of ['soup','noodles','hotdry']){
    const root=new T.Group(),dish=meal(root,mat,id,true)
    const strands=root.getObjectByName('面条'),tips=['内','外'].map(key=>root.getObjectByName('竹筷 · '+key))
    const extra=root.getObjectByName('加料 · '+id),p=V()
    for(let i=0;i<=100;i++){
      const {bowl,tip}=dish.pose(i*.01)
      root.updateMatrixWorld(true)
      if(i<=22)near(tip.y-bowl.y,.12)
      if(i===60)assert.ok(tip.y-bowl.y>.165)
      if(i<22||i>73)continue
      const positions=strands.geometry.attributes.position
      tips.forEach((stick,k)=>{
        const at=stick.localToWorld(V(-.187,-.11,-.082+(k?1:-1)*.011))
        let closest=Infinity
        for(let n=0;n<4;n++)for(let j=0;j<6;j++){
          strands.localToWorld(p.fromBufferAttribute(positions,n*78+j))
          closest=Math.min(closest,at.distanceTo(p))
        }
        assert.ok(closest<.007,id+' '+i+' '+closest)
        if(id==='soup')assert.ok(extra.worldToLocal(at).z<.06)
      })
    }
  }
})

test('步行与停车时双手分别贴合碗和筷柄，品尝结束后收起',()=>withCanvas(()=>{
  const player=explorer(new T.Scene(),new T.PerspectiveCamera(55,1.5,.09,2900),new Set(),footprints(),mat)
  for(const id of ['soup','noodles','hotdry'])for(const mode of ['walk','bike']){
    const snack=byId.get(id),root=player.root
    player.spawn('city',snack);player.setMobility(mode)
    const left=root.getObjectByName('手套 · 托碗'),right=root.getObjectByName('手套 · 持筷')
    for(let i=0;i<180;i++){
      const age=i/100
      player.update(age,.01,{snack,age})
      root.updateMatrixWorld(true)
      const bowl=root.getObjectByName('出餐 · '+id),bite=root.getObjectsByProperty('name','挑面 · 竹筷').find(node=>node.visible)
      for(const [glove,object,socket] of [[right,bite,V(.187,.11,.082)],[left,bowl,V(-.144,.059,.013).divideScalar(.78)]]){
        assert.ok(glove.visible)
        near(glove.getWorldPosition(V()).distanceTo(object.localToWorld(socket)),0,.001)
        near(glove.getWorldQuaternion(new T.Quaternion()).normalize().angleTo(object.getWorldQuaternion(new T.Quaternion()).normalize()))
      }
    }
    player.update(2,.016,{snack:null})
    assert.ok(!left.visible&&!right.visible)
  }
}))

test('树冠剪裁覆盖稀疏分枝和纹理边缘，窄空隙不重复绘制，镜头临界点有回差',()=>{
  const alpha=new Uint8Array(512*512*4)
  const painted=[[0,0],[511,511],[15,94],[443,101],[264,457],[266,469],[77,117],[268,491]]
  for(const [x,y] of painted)alpha[((511-y)*512+x)*4+3]=255
  const bands=crownBands(alpha)
  for(const [x,y] of painted)for(const u of [-7,0,7])for(const v of [-7,0,7]){
    const a=x+u,h=y+v
    if(a<0||a>511||h<0||h>511)continue
    assert.equal(bands.filter(([from,to,left,right])=>h>=from&&h<to&&a>=left*512&&a<right*512).length,1)
  }
  let profile=crownProfile(null,.10,39)
  for(let i=0;i<32;i++)profile=crownProfile(profile,.14+.018*Math.sin(i),46+3*Math.cos(i))
  assert.deepEqual(profile,{grazing:true,small:true})
  profile=crownProfile(profile,.17,51)
  for(let i=0;i<32;i++)profile=crownProfile(profile,.14+.018*Math.cos(i),46+3*Math.sin(i))
  assert.deepEqual(profile,{grazing:false,small:false})
})


test('街边手艺在门外取景，横竖屏都包含操作台，切店不花钱、不改背包或借车状态',()=>{
  const life=createLife(),eye=new T.PerspectiveCamera()
  const at=id=>{const [x,z]=byId.get(id).approach;return {x,z}}
  const p=at('hotdry')
  life.interact(p)
  assert.ok(!life.inspect(crafts[0].id))
  life.garnish()
  life.interact(p)
  life.cancel()
  life.interact(at('bike-hubu'))
  const saved=life.state(p)
  assert.ok(!life.inspect('invalid')&&life.inspect(crafts[0].id))
  for(const shop of crafts){
    const {item,phase,flow,traveling}=life.state(p)
    assert.equal(phase,'craft')
    assert.equal(flow,null)
    assert.ok(!traveling)
    assert.equal(item,shop)
    const target=V()
    frameCraft(shop,eye.position,target)
    eye.lookAt(target)
    eye.updateMatrixWorld()
    for(const aspect of [.5,1.5]){
      eye.aspect=aspect
      eye.fov=2*Math.atan(Math.tan(21*Math.PI/180)*Math.max(1,1/aspect**.48))*180/Math.PI
      eye.updateProjectionMatrix()
      const [x,z]=shop.point
      for(const [height,depth] of [[1.018,.78],[1.845,1.29]])for(const u of [.09,.55]){
        const screen=V(x+shop.side*depth,1.86+height,z+shop.side*u).project(eye)
        assert.ok(Math.abs(screen.x)<.95&&Math.abs(screen.y)<.95,shop.name)
      }
    }
    life.interact(p)
  }
  assert.equal(life.state(p).item,crafts[0])
  life.cancel()
  const after=life.state(p)
  assert.equal(after.phase,'walk')
  assert.ok(after.bike)
  assert.equal(after.wallet,saved.wallet)
  assert.deepEqual(after.bag,saved.bag)
})
