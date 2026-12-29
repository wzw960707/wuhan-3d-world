import * as T from 'three'
import { mainViewOnly, Batch, V, clamp, rand, pick, tau } from './build.js'
import { streets, onStreet } from './streets.js'
import { terrain, land } from './ground.js'

const climb=z=>z<22.3?14.65-(z-17)*.4:Math.max(1.36,13.45-(z-22.3)*.535,terrain(89,z)+.2)
export const trails={
  bund:{name:'汉口江滩',icon:'Waves',area:'江岸区',spawn:[-49,-145],yaw:.34,pitch:-.102,bounds:[-52.35,-45.65,-250,-76],height:()=>1.86},
  bridge:{name:'长江大桥',icon:'RailSymbol',area:'武昌区 · 汉阳区',spawn:[-26,3.46],yaw:1.53,pitch:-.06,bounds:[-53,53,2.72,4.14],height:()=>9.33},
  snake:{name:'蛇山步道',icon:'Mountain',area:'武昌区',spawn:[89,73],yaw:Math.PI,pitch:.123,bounds:[87.23,90.77,17.3,92],height:(_,z)=>climb(z)},
  lake:{name:'东湖绿道',icon:'Trees',area:'东湖风景区',spawn:[211,-289],yaw:.26,pitch:-.067,bounds:[208.68,213.32,-304,-180],height:()=>1.66},
  city:{name:'全城生活漫步',icon:'Footprints',area:'武汉三镇 · 自由街巷',spawn:[103.65,63.35],yaw:2.05,pitch:-.055,
    bounds:[-210,372,-338,152],height:cityHeight,canWalk:cityWalkable}
}

// The raised paths run outside the mathematical shoreline. Use the same
// footprint for walking, camera clearance and the old trail entry points.
const inside=(trail,x,z)=>{
  const [x0,x1,z0,z1]=trail.bounds
  return x>=x0&&x<=x1&&z>=z0&&z<=z1
}
const ramp=(x,z)=>Math.abs(Math.abs(x)-51)<1.2&&z>=3.4&&z<=46
const rampHeight=z=>9.33-7.47*clamp((z-4.5)/39,0,1)
export function cityWalkable(x,z,obstacles){
  if(x< -210||x>372||z< -338||z>152||obstacles?.height(x,z))return false
  if(inside(trails.bridge,x,z)||ramp(x,z)||inside(trails.bund,x,z)||
     inside(trails.snake,x,z)||inside(trails.lake,x,z))return true
  if(onStreet(x,z,-.31))return true
  if(!land(x,z))return false
  // Keep the pedestrian out of parallel traffic lanes and the solid railings.
  if(Math.abs(x-89)<2.9&&z>=17&&z<=93)return false
  if(Math.abs(x-211)<3.4&&z< -177&&z> -308)return false
  if(Math.abs(z-112)<3.5&&x>-100&&x<122)return false
  return true
}

export function cityHeight(x,z){
  if(inside(trails.bridge,x,z))return 9.33
  if(ramp(x,z))return rampHeight(z)
  if(inside(trails.bund,x,z))return 1.86
  if(inside(trails.snake,x,z))return climb(z)
  if(inside(trails.lake,x,z))return 1.66
  const pavement=onStreet(x,z)
  if(pavement)return pavement.height
  if(z< -73&&z> -253&&x< -53&&x> -69)return 1.81
  const r=Math.hypot(x-338,z+42)
  if(r<39)return 1.375+.09*Math.min(7,Math.floor((39-r)/3.5))
  return terrain(x,z)
}

// Layer forked twigs on a cutout card. Many oriented copies make a crown.
function sprig(pink,pine){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=384
  const c=canvas.getContext('2d')
  function branch(x,y,angle,len,w){
    const u=x+len*Math.sin(angle),v=y-len*Math.cos(angle)
    c.strokeStyle='#49352a';c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
    if(w>1.2){
      for(let i=0;i<5;i++)branch(x+(u-x)*(.32+i*.17),y+(v-y)*(.32+i*.17),angle+(i%2?1:-1)*(.3+rand()*.95),len*.54,w*.46)
    }else for(let j=0;j<(pine?26:16);j++){
      const t=rand(),a=angle+(j%2?1:-1)*(.34+rand()),r=rand()*(pine?24:17)
      c.fillStyle=pick(pink?['#ffd7ce','#f1a49f','#ffecdc','#cf7d76']:pine?['#223928','#456038','#648142']:['#577926','#a5b342','#809331','#354a20','#7f9e33'])
      c.beginPath();c.ellipse(x+(u-x)*t+Math.sin(a)*r,y+(v-y)*t-Math.cos(a)*r,pine?1.5:3+rand()*3,pine?15:pink?6:10,a,0,tau);c.fill()
    }
  }
  branch(192,383,0,172,8)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshLambertMaterial({map,alphaTest:.38,side:T.DoubleSide,emissiveMap:map,emissive:0x66635a})
  mat.shadowSide=T.DoubleSide
  return mat
}
function grove(scene,mats,compact){
  const bark=new Batch(scene,'樱树与松柏 · 主枝'),fronds=[[],[],[]],obj=new T.Object3D()
  function tree(x,y,z,size,kind=0){
    const point=(r,h,a)=>V(x+r*size*Math.cos(a),y+h*size,z+r*size*Math.sin(a))
    const trunk=point(.12,.45,1)
    bark.beam(V(x,y-.08,z),trunk,size*.055,0xffffff)
    for(let j=0;j<12;j++){
      const a=j*2.4+rand()*.42,base=trunk.clone().lerp(V(x,y,z),rand()*.28)
      const h=.53+j*.035, r=(1-j/16)*(.38+rand()*.17)*(kind===2?.55:1)
      const mid=point(r*.48,h*.9,a),end=point(r,h,a)
      bark.beam(base,mid,size*.025,0xffffff);bark.beam(mid,end,size*.014,0xffffff)
      for(let i=0;i<(compact?5:9);i++){
        const b=a+rand()*2.65-1.32,rad=rand()*.17
        obj.position.copy(end).lerp(mid,rand()*.7)
        obj.rotation.set(.3+rand()*1.45,-b+1.57,rand()-.5,'YXZ');obj.scale.setScalar(size*((compact?.31:.26)+rad));obj.updateMatrix()
        fronds[kind].push(obj.matrix.clone())
      }
    }
  }
  function finish(){
    const branches=bark.finish(mats.bark,48)
    const nearby=[]
    for(const mesh of branches.children)nearby.push([mesh,mesh.geometry.boundingBox])
    fronds.forEach((matrices,i)=>{
      const g=new T.PlaneGeometry(1,1).translate(0,.5,0)
      // Group nearby trees into separate bounds to avoid drawing the opposite
      // shore into every street and shadow pass.
      const material=sprig(i===1,i===2),clusters=new Map()
      for(const matrix of matrices){
        const id=Math.floor(matrix.elements[12]/48)*100+Math.floor(matrix.elements[14]/48)
        if(!clusters.has(id))clusters.set(id,[])
        clusters.get(id).push(matrix)
      }
      for(const cluster of clusters.values()){
        const mesh=new T.InstancedMesh(g,material,cluster.length)
        // These cutouts have no wind deformation or moving transforms.
        mesh.userData.staticInstances=true
        cluster.forEach((m,j)=>mesh.setMatrixAt(j,m))
        mesh.castShadow=mesh.receiveShadow=true
        mesh.computeBoundingBox()
        nearby.push([mesh,mesh.boundingBox])
        scene.add(mainViewOnly(mesh))
      }
    })
    return eye=>{
      for(const [node,bounds] of nearby)node.visible=bounds.distanceToPoint(eye)<(node.visible?155:144)
    }
  }
  return {tree,finish}
}
export function buildRoutes(scene,mats,lit,compact,obstacles){
  const {tree,finish}=grove(scene,mats,compact)
  const rocks=[],balusters=[]
  for(const key of Object.keys(trails)){
    const root=new T.Group();root.name=trails[key].name;scene.add(root)
    const bins={}
    const batch=name=>bins[name]??=new Batch(root,name)
    const box=(name,x,y,z,w,h,d)=>batch(name).box(x,y,z,w,h,d,0xffffff)
    const rail=(x,y,from,n,spacing,axis=false)=>{
      const at=(offset,h,t,w,height,d)=>axis?box('steel',t,y+h,x+offset,d,height,w):box('steel',x+offset,y+h,t,w,height,d)
      for(let i=0;i<=n;i++){
        const z=from+i*spacing
        at(0,.51,z,.084,1.02,.084);at(0,.11,z,.16,.22,.16);at(0,.98,z,.13,.06,.13)
        if(i<n)for(let j=1;j<9;j++){
          const t=z+j*spacing/9
          if(axis)box('balusters',t,y+.53,x,.019,.71,.019)
          else box('balusters',x,y+.53,t,.019,.71,.019)
        }
      }
      for(const [h,w] of [[.18,.04],[.88,.04],[1.03,.082]])at(0,h,from+n*spacing/2,w,w,n*spacing+.12)
    }
    function lamp(x,y,z){
      const b=batch('steel')
      for(const [h,r,d] of [[.19,.13,.38],[.45,.09,.2],[1.83,.05,2.7],[3.17,.17,.09],[3.76,.23,.085],[3.84,.1,.11]])b.cyl(x,y+h,z,r*.9,r,d,10,0xffffff)
      for(const a of [-.119,.119])for(const q of [-.119,.119])box('steel',x+a,y+3.44,z+q,.022,.57,.022)
      batch('lit').box(x,y+3.45,z,.235,.51,.235,0xffde9e,6)
    }
    if(key==='bund'){
      box('lawn',-61,1.54,-163,16,.51,180)
      box('path',-49,1.67,-163,8,.38,180)
      box('stone',-45.12,.84,-163,.54,2.02,180)
      for(let i=0;i<5;i++)box('stone',-44.65+i*.42,.79-i*.2,-163,.46,1.76-i*.39,180)
      for(const x of [-45.7,-52.42])box('stone',x,1.865,-163,.21,.018,180)
      rail(-45.18,1.86,-253,58,2.4)
      rail(-45.18,1.86,-107,14,2.4)
      for(let i=0;i<20;i++){
        const z=-249+i*9
        if(z>=-118&&z<=-106)continue
        obstacles.add(-53.6,z,.62,.62,6)
        obstacles.add(-58,z+2,.56,.56,6)
        tree(-53.6,1.74,z,7.4+rand()*3,i%4===1?1:0);tree(-58,1.72,z+2,6+rand()*4,2)
        if(i%2===0){lamp(-52.88,1.86,z+3);batch('lit').box(-44.83,1.6,z,.04,.11,18,0xffb754,-2.9)}
        if(i%3===0){
          obstacles.add(-52.85,z+5,.58,2.5,2.95)
          for(let k=0;k<4;k++)box('wood',-53+k*.12,2.31,z+5,.109,.053,2.44)
          for(let k=0;k<3;k++)box('wood',-53,2.52+k*.12,z+5,.052,.1,2.44)
          for(const j of [-.94,.94]){box('steel',-52.8,2.05,z+5+j,.48,.45,.082);box('steel',-53.03,2.52,z+5+j,.07,.57,.05)}
        }
      }
    }else if(key==='bridge'){
      box('road',0,9.11,0,150,.055,4.41)
      box('stone',0,9.18,3.42,108,.3,2.31)
      rail(4.49,9.33,-49.2,41,2.4,true);rail(2.37,9.33,-54,45,2.4,true)
      for(const x of [-51,51]){
        for(let i=0;i<82;i++){
          const z=4.5+i*.5,y=rampHeight(z)
          box('stone',x,y-.18,z,2.95,.36,.51)
          if(i%4===0){
            box('stone',x,y/2-.2,z,.64,y-.4,.72)
            for(const side of [-1,1]){
              const u=x+side*1.38
              box('steel',u,y+.45,z,.09,.9,.09)
              batch('lit').beam(V(u,y+.89,z),V(u,rampHeight(z+2)+.89,z+2),.066,0xffcb85,1.05)
            }
          }
        }
      }
      for(let i=-48;i<=48;i+=12)lamp(i,9.33,2.36)
    }else if(key==='snake'){
      for(let i=0;i<76*4;i++){
        const z=17+i*.25,y=climb(z)
        box('stone',89,y-.305,z,4.65,.61,.25)
        for(const x of [86.65,91.35]){
          if(x>89&&z>58.8&&z<64)continue
          if(i%6===0)box('stone',x,y+.24,z,.24,1.24,.24)
          if(i%6===0)batch('wood').beam(V(x,y+.77,z),V(x,climb(z+1.5)+.77,z+1.5),.11,0xffffff)
        }
      }
      for(let z=23;z<95;z+=7)for(const s of [-1,1]){
        if(s===1&&Math.abs(z-62)<6)continue
        tree(89+s*4.48,climb(z)-.48,z,6+rand()*4,pick([0,1,2]))
        box('lawn',89+s*5,climb(z)-2.38,z,6,4,7.01)
        for(let i=0;i<6;i++){
          const rock=new T.Mesh(new T.DodecahedronGeometry(.9,1),mats.rock)
          rock.position.set(89+s*(3.63+rand()),climb(z+i)-.5,z+i);rock.scale.set(1,1.6*rand()+.6,1.3);rock.rotation.y=rand()*tau
          rock.castShadow=rock.receiveShadow=true;root.add(mainViewOnly(rock));rocks.push(rock)
        }
      }
    }else if(key==='city'){
      // Slight offsets keep coplanar tiles at junctions from flickering.
      streets.forEach(({x,z,w,d,type,height},i)=>{
        box(type,x,height-.18+i*.00035,z,w,.36,d)
      })
      for(const x of [-65,63]){
        const z=x<0?-110:46
        for(let k=-3;k<=3;k++)box('stone',x+k*.61,1.88,z,.3,.025,3.6)
      }
    }else{
      box('road',211,1.46,-242,6,.4,130)
      box('lawn',206,1.06,-242,4,1.17,130)
      box('stone',211,.55,-242,6,1.48,130)
      for(const x of [208.27,213.73])box('stone',x,1.66,-242,.21,.05,130)
      rail(213.86,1.66,-307,65,2)
      for(let i=0;i<17;i++){
        obstacles.add(207,-304+i*7.6,.55,.55,7)
        tree(207,1.6,-304+i*7.6,6.5+rand()*3,i%3===0?1:2)
        if(i%2===0)lamp(208.16,1.66,-302+i*7.6)
        batch('lit').box(211,1.665,-304+i*7.6,.074,.01,3.76,0xf7cf7e)
      }
    }
    for(const [name,b] of Object.entries(bins)){
      const metal=name==='steel'||name==='balusters'
      const group=b.finish(metal?mats.steel:name==='lit'?lit:mats[name],metal?36:name==='stone'?68:0)
      if(metal)mainViewOnly(group)
      if(name==='balusters')balusters.push(...group.children)
    }
  }
  const foliage=finish()
  return camera=>{
    foliage(camera.position)
    for(const mesh of balusters)mesh.visible=mesh.geometry.boundingBox.distanceToPoint(camera.position)<(mesh.visible?80:73)
    for(const rock of rocks)rock.visible=rock.position.distanceToSquared(camera.position)<64*64
  }
}
