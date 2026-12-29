import {cityHeight,cityWalkable} from './routes.js'
import {byId,onStreet} from './streets.js'

// A short grid search for local walking directions. Use the same collision
// checks at fractional positions as manual motion, including diagonal cuts.
export function clearStep(x,z,u,v,obstacles){
  const n=Math.ceil(Math.hypot(u-x,v-z)/.23)
  let height=cityHeight(x,z)
  for(let i=1;i<=n;i++){
    const px=x+(u-x)*i/n,pz=z+(v-z)*i/n
    if(!cityWalkable(px,pz,obstacles))return false
    const h=cityHeight(px,pz)
    if(Math.abs(h-height)>.72)return false
    height=h
  }
  return true
}

export function directions(origin,goal,obstacles){
  const [tx,tz]=goal,open=[],cost=new Map()
  function visit(x,z,g,prev){
    const id=x*1024+z
    if(g>=(cost.get(id)??Infinity))return
    if(prev&&!clearStep(prev.x,prev.z,x,z,obstacles))return
    const score=g+Math.hypot(tx-x,tz-z)*1.45
    cost.set(id,g)
    let a=0,b=open.length
    while(a<b){
      const m=(a+b)>>1
      if(open[m].score>score)a=m+1
      else b=m
    }
    open.splice(a,0,{x,z,g,score,prev,id})
  }
  const start={x:origin.x,z:origin.z}
  for(let x=Math.floor(origin.x);x<=Math.ceil(origin.x);x++)
    for(let z=Math.floor(origin.z);z<=Math.ceil(origin.z);z++)
      visit(x,z,Math.hypot(x-origin.x,z-origin.z),start)
  while(open.length&&cost.size<6500){
    let node=open.pop()
    const {x,z,g,id}=node
    if(g>cost.get(id))continue
    if(Math.hypot(x-tx,z-tz)<1.5&&clearStep(x,z,tx,tz,obstacles)){
      const result=[goal]
      while(node.prev){
        result.push([node.x,node.z])
        node=node.prev
      }
      return result.reverse()
    }
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      if(i||j)visit(x+i,z+j,g+Math.hypot(i,j)*(onStreet(x+i,z+j)?1:1.16),node)
    }
  }
  return null
}

// The stop here is the platform at which the passenger gets off. Each
// pair links a local speciality and a different service on the same bank.
const exits={
  'bus-hubu':['hotdry','metro-hubu'],
  'bus-optics':['soda','metro-optics'],
  'bus-zhong':['wowo','metro-zhong'],
  'bus-snake':['hotdry','metro-hubu'],
  'metro-jiyuqiao':['doupi','bus-hubu'],
  'metro-zhong':['wowo','bus-zhong'],
  'metro-hubu':['doupi','ferry-zhonghua'],
  'metro-jianghan':['soup','ferry-wuhan'],
  'metro-optics':['soda','bus-optics'],
  'metro-lake':['cherry','bike-eastlake'],
  'ferry-zhonghua':['hotdry','bus-hubu'],
  'ferry-wuhan':['soup','metro-jianghan']
}

export function walkLength({x,z},path){
  let length=0
  for(const [u,v] of path){
    length+=Math.hypot(u-x,v-z)
    x=u;z=v
  }
  return length
}

export function exitWalks(platform,obstacles){
  const [x,z]=platform.approach,origin={x,z}
  const walks=[]
  for(const id of exits[platform.id]){
    const item=byId.get(id)
    const path=directions(origin,item.approach,obstacles)
    if(path)walks.push({item,path,metres:Math.ceil(walkLength(origin,path))})
  }
  return walks
}
