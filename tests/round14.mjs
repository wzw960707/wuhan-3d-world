import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {Batch,V} from '../src/build.js'
import {districts,stops} from '../src/streets.js'
import {cornerVignette} from '../src/alley.js'
import {steam} from '../src/streetscape.js'
import {journeyDynamics,passage} from '../src/passage.js'
import {transport} from '../src/transit.js'
import {dish} from '../src/cuisine.js'
import {duration,sampleFilm} from '../src/cinema.js'

const lit=new T.MeshStandardMaterial({side:T.DoubleSide})
function canvas(fn){
  const context={fillText(){},fillRect(){},strokeRect(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={fonts:{load:()=>Promise.resolve()},createElement:()=>({getContext:()=>context})}
  try{return fn()}finally{delete globalThis.document}
}

test('七个街角各有触感铺装、排水沟和雨伞设施，全部落在原步行净空内',()=>{
  const signatures=new Set()
  for(const [index,district] of districts.entries()){
    const host=new T.Group(),batch=new Batch(host,'街角细节')
    const detail=cornerVignette(batch,district,index)
    assert.ok(Number.isFinite(detail.x)&&Number.isFinite(detail.z))
    assert.ok(Math.abs(detail.x-district.point[0])<5.8)
    assert.ok(Math.abs(detail.z-district.point[1])<7.2)
    assert.ok(batch.vertices.every((value,i)=>Number.isFinite(value)&&i%3!==1||value>1.84))
    signatures.add(detail.material)
  }
  assert.equal(signatures.size,7)
})

test('车船加减速共用连续动力信号，乘客倾斜与船艏浪在端点归零',()=>{
  const start=journeyDynamics(0),mid=journeyDynamics(.5),end=journeyDynamics(1)
  assert.equal(start.acceleration,1)
  assert.equal(end.acceleration,-1)
  assert.ok(Math.abs(mid.acceleration)<1e-9)
  assert.equal(start.heave,0)
  assert.equal(end.heave,0)
  assert.ok(mid.heave>.9)
  const item=stops.find(stop=>stop.kind==='ferry')
  for(const progress of [0,.1,.35,.5,.7,.9,1]){
    const state={item,phase:'riding',progress,waiting:1,traveling:true}
    const motion=passage(state)
    const dynamics=journeyDynamics(motion.move)
    assert.deepEqual({acceleration:motion.acceleration,heave:motion.heave},dynamics)
  }
})

test('轮渡尾迹暴露加速度 uniform，停靠时仍完全熄灭',()=>canvas(()=>{
  const ferry=stops.find(stop=>stop.kind==='ferry')
  const travel=transport(new T.Scene(),lit)
  const state={item:ferry,phase:'riding',progress:.31,waiting:1,traveling:true}
  const pose=travel(state,2)
  const vehicle=pose.scene.getObjectByName('江城号 · 双层轮渡')
  const wake=vehicle.children.find(node=>node.material?.uniforms?.acceleration)
  assert.ok(wake)
  assert.equal(wake.material.uniforms.acceleration.value,passage(state).acceleration)
  assert.equal(wake.material.uniforms.speed.value,passage(state).speed)
  const stopped=travel({...state,phase:'arrived',progress:1},2)
  const stoppedWake=stopped.scene.getObjectByName('江城号 · 双层轮渡').children.find(node=>node.material?.uniforms?.acceleration)
  assert.equal(stoppedWake.material.uniforms.speed.value,0)
}))

test('热食蒸汽有独立热度衰减 uniform，汤面保留可见汤层',()=>{
  const root=new T.Group(),mist=steam(root)
  assert.equal(mist.material.uniforms.heat.value,1)
  mist.material.uniforms.heat.value=.42
  assert.equal(mist.material.uniforms.heat.value,.42)
  assert.ok(mist.material.fragmentShader.includes('thermal'))
  const soup=dish(new T.Group(),lit,'soup')
  const noodles=dish(new T.Group(),lit,'noodles')
  const soupVertices=soup.children.reduce((n,node)=>n+(node.geometry?.attributes.position.count??0),0)
  const noodleVertices=noodles.children.reduce((n,node)=>n+(node.geometry?.attributes.position.count??0),0)
  assert.ok(soupVertices>noodleVertices)
})

test('电影巡游焦点随主体距离平滑呼吸，切镜时保持正值',()=>{
  const eye=V(),aim=V(),values=[]
  const indices=[]
  for(let i=0;i<=duration*12;i++){
    const pose=sampleFilm(i/12,eye,aim)
    assert.ok(Number.isFinite(pose.focus)&&pose.focus>3)
    values.push(pose.focus)
    indices.push(pose.index)
  }
  for(let i=1;i<values.length;i++)if(indices[i]===indices[i-1])
    assert.ok(Math.abs(values[i]-values[i-1])<85)
})
