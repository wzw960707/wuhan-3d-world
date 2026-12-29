import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {createLife,waitSeconds} from '../src/life.js'
import {byId,places,stops,foodStalls,districts,footprints} from '../src/streets.js'
import {cityWalkable,cityHeight,trails} from '../src/routes.js'
import {clearStep,directions} from '../src/walk.js'
import {sampleRoute,transport} from '../src/transit.js'
import {land,terrain} from '../src/ground.js'
import {city} from '../src/city.js'
import {Scene,MeshStandardMaterial} from 'three'

const position=([x,z])=>({x,z})
const at=id=>position(byId.get(id).approach)
const obstacles=footprints()
const cityMaterial=new MeshStandardMaterial()
city(new Scene(),cityMaterial,{},cityMaterial,obstacles)

test('每处摊台、车站和单车点都有可达且唯一的交互落点',()=>{
  assert.equal(byId.size,places.length)
  const life=createLife()
  for(const place of places){
    assert.ok(cityWalkable(...place.approach,obstacles),place.id)
    assert.equal(life.state(at(place.id)).item,place)
    assert.equal(cityWalkable(...place.point,obstacles),false,place.id)
  }
  for(const t of Object.values(trails)){
    assert.ok(cityWalkable(...t.spawn,obstacles))
    assert.equal(cityHeight(...t.spawn),t.height(...t.spawn))
  }
  assert.equal(cityWalkable(4,-62,obstacles),false)
  assert.equal(cityWalkable(-75,-92,obstacles),false)
  assert.equal(cityWalkable(135,-380,obstacles),false)
  assert.equal(clearStep(103,62,109,62,obstacles),false,'冲刺不能穿过摊位')
})

test('步道与各街区双向步行，途中不穿障碍或跳上桥面',()=>{
  const legs=[['hotdry','bus-hubu'],['hotdry','ferry-zhonghua'],['hotdry','doupi'],['hotdry','bus-snake'],
    ['hotdry','metro-hubu'],['doupi','metro-jiyuqiao'],['soup','duck'],['soup','metro-jianghan'],
    ['ferry-wuhan','noodles'],['soda','metro-optics'],['soda','bus-optics'],['wowo','metro-zhong'],
    ['wowo','bus-zhong'],['cherry','metro-lake'],['bund','noodles'],['snake','hotdry'],['lake','cherry'],['bridge','wowo']]
  for(const district of districts)legs.push([district.food,'bike-'+district.id])
  const point=id=>byId.get(id)?.approach||trails[id].spawn
  for(const leg of legs)for(const [a,b] of [leg,leg.slice().reverse()]){
    const path=directions(position(point(a)),point(b),obstacles)
    assert.ok(path,a+' → '+b)
    let p=point(a)
    for(const q of path){
      assert.ok(clearStep(...p,...q,obstacles))
      assert.ok(terrain(...q)<=cityHeight(...q)+.15,a+' → '+b+' ground at '+q)
      p=q
    }
    assert.deepEqual(p,point(b))
  }
  assert.equal(clearStep(53.9,4,52.8,4,obstacles),false)
})

test('点单、取消、打包、食用、用尽零钱与重复输入',()=>{
  for(const item of foodStalls){
    const life=createLife(),p=at(item.id),state=()=>life.state(p)
    life.interact(p)
    assert.equal(life.phase,'order')
    life.cancel()
    assert.equal(state().wallet,100)
    life.interact(p);life.interact(p)
    assert.equal(life.phase,'served')
    assert.equal(state().wallet,100-item.price)
    assert.equal(state().stamina,76)
    life.cancel()
    assert.equal(state().bag[0].count,1)
    assert.equal(life.eat(item.id),true)
    assert.equal(life.eat(item.id),false)
    assert.equal(state().bag.length,0)
    assert.equal(state().stamina,Math.min(100,76+item.heal))
    assert.equal(state().mood,80)
  }
  const life=createLife(),p=at('doupi')
  for(let i=0;i<10;i++){life.interact(p);life.interact(p);life.interact(p)}
  assert.equal(life.state(p).wallet,0)
  assert.equal(life.state(p).stamina,100)
  life.interact(p);life.interact(p)
  assert.match(life.state(p).toast,/不足/)
  assert.equal(life.state(p).bag.length,0)
  life.cancel()
  life.interact(at('bus-hubu'));life.update(waitSeconds,0);life.interact(at('bus-hubu'))
  assert.equal(life.phase,'boarding')
  assert.match(life.state(p).toast,/不足/)
  assert.equal(life.state(p).wallet,0)
})

test('六条线路双向候乘、扣费、到达与下车，提前操作不重复扣费',()=>{
  assert.equal(stops.length,12)
  for(const stop of stops){
    const life=createLife(),p=at(stop.id),dest=byId.get(stop.destinationId)
    assert.equal(dest.destinationId,stop.id)
    life.interact(at('bike-hubu'))
    assert.equal(life.bike,true)
    life.interact(p);life.interact(p)
    assert.equal(life.phase,'waiting')
    life.cancel()
    life.interact(p);life.update(waitSeconds,0)
    assert.equal(life.state(p).wallet,100)
    life.interact(p)
    assert.equal(life.bike,false)
    assert.equal(life.state(p).wallet,100-stop.fare)
    life.update(stop.duration/2,0)
    life.cancel();life.interact(p)
    assert.equal(life.state(p).progress,.5)
    assert.equal(life.phase,'riding')
    life.update(stop.duration/2,0)
    assert.equal(life.phase,'arrived')
    assert.equal(life.interact(p),dest)
    assert.equal(life.phase,'walk')
    assert.equal(life.state(at(dest.id)).wallet,100-stop.fare)
    assert.equal(life.state(at(dest.id)).item,dest)
  }
})

test('公交与桥面贴合，轮渡始终在水面且避开桥墩，地铁走地下',()=>{
  for(const stop of stops){
    const dest=byId.get(stop.destinationId)
    let prev
    for(let i=0;i<=500;i++){
      const t=i/500
      const {position:p,forward}=sampleRoute(stop,t)
      const reverse=sampleRoute(dest,1-t)
      assert.ok(p.distanceTo(reverse.position)<1e-6)
      assert.ok(forward.dot(reverse.forward)<-.9999)
      if(prev)assert.ok(p.distanceTo(prev)<1.25)
      if(stop.kind==='ferry'){
        assert.ok(!land(p.x,p.z))
        assert.ok(p.y<.1)
        if(Math.abs(p.z)<5)assert.ok(Math.abs(p.x+12)<1)
      }else if(stop.kind==='metro')assert.ok(p.y<0)
      else if(!land(p.x,p.z))assert.ok(p.y>9.6&&p.y<9.8)
      prev=p
    }
  }
})

test('各线路的站台、载具和车厢镜头都能创建并跟随行程',()=>{
  // Board lettering uses canvas in Chromium. Geometry tests only need a
  // drawing surface to exercise construction of all passenger viewpoints.
  const ctx={fillRect(){},strokeRect(){},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const scene=new Scene()
    const travel=transport(scene,cityMaterial)
    for(const item of stops){
      for(const [phase,progress] of [['waiting',0],['boarding',0],['riding',.5],['arrived',1]]){
        const state={item,phase,progress,traveling:true,waiting:.5}
        const pose=travel(state,3)
        assert.equal(pose.scene===scene,item.kind!=='metro')
        assert.ok(pose.eye.distanceTo(pose.target)>1)
        assert.ok(pose.anchor.distanceTo(sampleRoute(item,progress).position)<.01)
      }
    }
    assert.equal(travel(null,4),null)
  }finally{delete globalThis.document}
})
