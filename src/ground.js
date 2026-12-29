import { reserved } from './streets.js'
import { forest } from './trees.js'
import * as T from 'three'
import { Batch, V, rand, pick, tau, clamp } from './build.js'

export const channel = z => Math.sin(z/108)*11 + Math.sin(z/48)*3
export const bank = (z,side) => channel(z)+side*(50+Math.sin(z/36)*2+Math.cos(z/17))
export const han = x => -52+(x+50)*.29+12*Math.sin((x+50)/41)
const upper = x => han(x)-10-3*Math.cos((x+50)/23)
const lower = x => han(x)+11+2*Math.cos((x+50)/22)
const lakeCurve = new T.SplineCurve([
  [189,-197],[173,-221],[183,-255],[169,-273],[198,-281],[210,-308],[223,-296],[229,-315],[254,-330],[273,-315],[293,-339],[313,-305],[331,-300],[324,-286],[350,-271],[336,-249],[353,-219],[325,-224],[318,-194],[299,-211],[277,-249],[262,-243],[233,-233],[250,-212],[277,-203],[293,-184],[282,-160],[316,-143],[304,-118],[280,-124],[265,-152],[254,-140],[234,-132],[225,-160],[206,-180],[192,-155],[181,-161],[189,-197]
].map(([x,z])=>new T.Vector2(x,z)))
export const lake = lakeCurve.getPoints(260)
export function inLake(x,z) {
  if(x<160||x>362||z< -345||z> -105) return false
  let inside=false
  for(let i=1;i<lake.length;i++) {
    const a=lake[i-1],b=lake[i]
    if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x) inside=!inside
  }
  return inside
}
export function land(x,z) {
  if(x>=bank(z,1)) return !inLake(x,z)
  return x<=bank(z,-1)&&(z<upper(x)||z>lower(x))
}
const hills = [
  [89,7,37,29,13.3,-.08],[128,-7,51,19,10.6,-.38],[-95,8,43,29,15.2,.1],[-135,18,40,17,8,-.25],[261,-222,23,15,13.4,.15],[281,-217,26,12,9,.51],
]
export function terrain(x,z) {
  let value=0
  for (const [cx,cz,w,d,h,angle] of hills) {
    const u=x-cx,v=z-cz,c=Math.cos(angle),s=Math.sin(angle)
    const f=1-((u*c+v*s)/w)**2-((v*c-u*s)/d)**2
    if(f>0) value=Math.max(value,h*Math.pow(f,.68))
  }
  return 1.2+value
}
const grove=[0x426b4c,0x62804b,0x4a7642,0x345f51,0x53734a,0x618655,0x819244,0x3e694b]
export function ground(scene,mat,mats,uniforms,obstacles,software=false) {
  const b=new Batch(scene,'江岸与山体')
  // Cut the Han into the western bank. Solve the two intersections to keep
  // the separate shore polygons watertight even across the sinuous river bend.
  const edge=(start,end,fn,step=3)=>{
    const n=Math.ceil(Math.abs(end-start)/step)
    return Array.from({length:n+1},(_,i)=>fn(start+(end-start)*i/n))
  }
  const join=fn=>{let z=-55;for(let i=0;i<20;i++) z=fn(bank(z,-1));return z}
  const north=join(upper),south=join(lower)
  const western=z=>new T.Vector2(bank(z,-1),z)
  const east=edge(-950,950,z=>new T.Vector2(bank(z,1),z))
  const westNorth=edge(-950,north,western), westSouth=edge(south,950,western)
  const hanNorth=edge(bank(north,-1),-950,x=>new T.Vector2(x,upper(x)))
  const hanSouth=edge(-950,bank(south,-1),x=>new T.Vector2(x,lower(x)))
  function plateau(outer,holes=[]) {
    const shape=new T.Shape(outer)
    holes.forEach(h=>shape.holes.push(new T.Path(h)))
    const g=new T.ShapeGeometry(shape)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/5,uv.getY(i)/5)
    const surface=new T.Mesh(g,mats.lawn)
    surface.rotation.x=Math.PI/2;surface.position.y=1.2;surface.receiveShadow=true
    // The centres of these kilometre-scale polygons are a poor sort
    // key. Let the opaque roofs, paths and hills reject hidden grass
    // fragments before sampling its colour, normal and roughness maps.
    if(software)surface.renderOrder=4
    scene.add(surface)
    for (const outline of [outer,...holes]) for(let i=1;i<outline.length;i++) {
      const p=outline[i-1],q=outline[i]
      b.face(V(p.x,-.4,p.y),V(q.x,-.4,q.y),V(q.x,1.2,q.y),V(p.x,1.2,p.y),0x897964)
    }
  }
  plateau([...east,new T.Vector2(950,950),new T.Vector2(950,-950)],[lake])
  plateau([...westNorth,...hanNorth.slice(1),new T.Vector2(-950,-950)])
  plateau([...hanSouth,...westSouth.slice(1),new T.Vector2(-950,950)])
  for(const [x,z,w,d] of [[112,0,75,38],[-120,10,75,39],[270,-222,44,28]]) {
    for(let i=x-w;i<x+w;i+=2) for(let j=z-d;j<z+d;j+=2) {
      const points=[[i,j],[i,j+2],[i+2,j+2],[i+2,j]].map(([u,v])=>V(u,terrain(u,v)-.08,v))
      if(points.every(p=>p.y<1.2)||!land(i,j))continue
      b.face(...points,pick(grove))
    }
  }
  const trees=[]
  function tree(x,z,size,pink=false) {
    if(x< -38&&x> -70&&z< -71&&z> -254||Math.abs(x-89)<5&&z>15||Math.abs(x-211)<6&&z< -171)return
    if(!land(x,z)||Math.abs(z)<3.8&&Math.abs(x)<78)return
    const y=terrain(x,z)-.06
    if(Math.max(Math.abs(x-89),Math.abs(z-7))<12||Math.max(Math.abs(x-261),Math.abs(z+222))<10)return
    if(Math.abs(z-112)<5&&x>-92&&x<115||Math.hypot(x+70,z+22)<9||Math.hypot(x+95,z-8)<3)return
    if(reserved(x,z,1.1))return
    obstacles.add(x,z,size*.22,size*.22,y+size*1.9)
    trees.push([x,y,z,size,pink])
  }
  // Pink groves follow both sides of the winding path through the cherry garden.
  for(let i=0;i<410;i++){
    const x=292+rand()*57,z=-192+rand()*39
    if(Math.abs(z+171-Math.sin((x-300)*.14)*5)>2.2)tree(x,z,1.6+rand()*1.56,true)
  }
  for(let i=0;i<135;i++){
    const a=i*2.4
    tree(338+Math.cos(a)*(37+rand()*8),-42+Math.sin(a)*(37+rand()*8),1.5+rand()*1.7)
  }
  for(let i=0;i<2700;i++) {
    const [cx,cz,w,d,,a]=pick(hills),theta=rand()*tau,radius=Math.sqrt(rand())*1.1
    const x=cx+Math.cos(theta)*w*radius, z=cz+Math.sin(theta)*d*radius+(x-cx)*a
    if(Math.abs(x-89)<2.6&&z>7&&z<34)continue
    tree(x,z,1.1+rand()*1.54,rand()<(x>210?.32:.038))
  }
  for(let i=0;i<860;i++) tree(158+rand()*206,-350+rand()*225,1.28+rand()*1.92,rand()<.18)
  for(let i=0;i<lake.length;i++) {
    const p=lake[i];tree(p.x+rand()*4,p.y+rand()*4,1.5+rand())
  }
  for(const side of [-1,1]) for(let z=-435;z<351;z+=3) {
    if(side<0&&z< -71&&z> -254)continue
    if(side<0&&z>=north-2&&z<south)continue
    const prom=side<0&&z<north, start=bank(z,side),end=bank(z+3,side)
    const line=(o,y,w,h,col,lit=0)=>b.beam(V(start+side*o,y,z),V(end+side*o,y,z+3.015),w,col,lit,h)
    line(.65,1.23,1.35,.17,0xe0c194)
    line(.05,1.19,.13,.16,0xffbd66,1.4)
    line(prom?8:5,1.22,3.8,.07,0x48515a)
    line(prom?8:5,1.265,.08,.04,0xffebad,.39)
    tree(start+side*2.35,z,.88+rand()*.62)
    if(prom){
      line(4.64,1.25,1.8,.13,0xc0ad95)
      line(.18,1.47,.12,.17,0xffc777,-1.62)
      line(4.28,1.51,.1,.18,0xffcda3,-1.2)
      for(let i=0;i<3;i++) line(-.46-i*.49,1-i*.32,.51,.33,0xa69b91)
      tree(start-6.23,z,1.29+rand()*.58,rand()<.24)
    }
    if(z%6===0&&!reserved(start,z,1)){
      b.box(start+side*.9,2.1,z,.08,1.74,.08,0x344751)
      b.box(start+side*.9,3,z,.29,.29,.29,0xffd894,prom?-2.8:2.6)
    }
  }
  for(const points of [hanNorth,hanSouth])for(let i=1;i<points.length;i++) {
    const p=points[i-1],q=points[i]
    b.beam(V(p.x,1.28,p.y),V(q.x,1.28,q.y),.24,0xffca71,1.6)
  }

  b.finish(mat,96)
  forest(scene,trees,uniforms,software)
}
