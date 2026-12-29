import {V,tau} from './build.js'

// Low sill gardens at the ends of the arcade. Each piece remains within
// the solid apron of the façade and in the same near-detail draw call.
const gardens={
  hubu:[0x9a512e,0x618537,0xe64926,5],
  liangdao:[0x775141,0x589450,0xeeb34a,7],
  jianghan:[0x314747,0x375f46,0xffcbc7,4],
  jiqing:[0x6c3126,0x476c35,0xff5d38,6],
  zhong:[0x9b674d,0x2d675e,0xe1a7c1,3],
  optics:[0x2b5369,0x4aa995,0x98e6ee,5],
  eastlake:[0x865c3e,0x527649,0xf8a5c1,8]
}
export function windowGarden(b,id,s,index){
  const [pot,leaf,petal,number]=gardens[id]
  const x=s*1.802
  b.box(x,.567,.318,1.22,.172,.182,pot,.13)
  b.box(x,.655,.318,1.27,.037,.219,pot,.23)
  b.box(x,.672,.318,1.174,.009,.161,0x43372a)
  for(const d of [-.466,.466]){
    b.box(x+d,.533,.416,.046,.246,.027,0x394345,.15)
    b.box(x+d,.419,.287,.075,.046,.262,0x394345,.12)
  }
  for(let j=0;j<number;j++){
    const u=x-.487+.974*j/(number-1)
    const phase=2.45*j+index+2*s
    const t=V(u+.046*Math.sin(phase),.864+.086*Math.sin(phase*.67),.323+.036*Math.cos(phase))
    const base=V(u,.669,.313)
    b.beam(base,t,.014,leaf,.14)
    for(let k=0;k<3;k++){
      const a=phase+2.4*k
      const p=base.clone().lerp(t,.21+.18*k)
      const dx=.089*Math.cos(a),dz=.063*Math.sin(a)
      const tip=p.clone().add(V(dx,.072,dz)),mid=p.clone().lerp(tip,.58)
      mid.y+=.036
      const w=V(-dz*.41,0,dx*.41)
      b.face(p,mid.clone().add(w),tip,mid.sub(w),leaf,.12)
    }
    if(id==='hubu'||id==='jiqing'){
      const mid=t.clone().add(V(.032,-.068,.027))
      b.beam(t,mid,.035,petal,.31)
      b.beam(mid,mid.clone().add(V(.036,-.041,-.012)),.022,petal,.24)
    }else{
      for(let i=0;i<5;i++){
        const a=phase+i*tau/5
        b.box(t.x+.028*Math.sin(a),t.y+.026*Math.cos(a),t.z,.035,.036,.031,petal,.29,a)
      }
      b.box(t.x,t.y,t.z+.021,.031,.027,.023,0xffc963,.47)
    }
  }
}
