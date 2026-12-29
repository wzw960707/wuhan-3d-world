import {Batch,V,tau,movingGroup} from './build.js'

// Projecting signs on the west corner. Both faces are visible when walking
// up and down the lane. The pivot is the pin through the end of the bracket.
export function bladeSign(wall,lit,district){
  const {id,ink}=district
  const gold=0xe5ab54,cream=0xffebbc,iron=0x30343c
  const frame=id==='optics'?0x5ee6eb:id==='eastlake'?0x93c581:gold
  const x=-1.69,y=id==='eastlake'?4.13:5.01,z=1.65
  wall.box(x,y-.16,.18,.14,.73,.21,iron)
  wall.box(x,y,.96,.09,.086,1.87,iron)
  wall.beam(V(x,y-.51,.2),V(x,y,.91),.058,iron)
  wall.cyl(x,y-.01,z,.084,.084,.16,10,frame,.71)
  const b=new Batch(wall.group,'街角挑招 · '+district.name)
  const at=(a,r=.51,u=0)=>V(u,-.653+Math.cos(a)*r,Math.sin(a)*r)
  for(const side of [-1,1])b.beam(V(0,0,0),at(side*.46),.032,iron)
  for(let i=0;i<32;i++){
    const a=i*tau/32,t=(i+1)*tau/32
    b.beam(at(a),at(t),.044,frame,1.38)
    b.face(at(a,.488),at(t,.488),V(0,-.653,0),null,ink,.14)
  }
  const hands=[]
  for(const side of [-1,1]){
    const p=(u,v)=>V(side*.047,v-.653,u)
    function line(a,end,c=cream,w=.034,l=1.17){b.beam(p(...a),p(...end),w,c,l)}
    function arc(cx,cy,w,h,start,end,color=cream,size=.031,n=14){
      const point=i=>[cx+w*Math.cos(i),cy+h*Math.sin(i)]
      for(let j=0;j<n;j++)line(point(start+(end-start)*j/n),point(start+(end-start)*(j+1)/n),color,size)
    }
    if(id==='hubu'){
      // A blue porcelain bowl, with three curls of steam.
      arc(0,-.046,.335,.259,Math.PI,tau,cream,.052)
      line([-.37,-.044],[.37,-.044],gold,.047)
      line([-.131,-.327],[.131,-.327],cream,.049)
      for(let j=-1;j<=1;j++){
        const strand=i=>[j*.126+.022*Math.sin(i*.84),.031+i*(j?.028:.038)]
        for(let i=0;i<9;i++)line(strand(i),strand(i+1),cream,.022)
      }
    }else if(id==='liangdao'){
      for(const k of [-1,1]){
        line([k*.09,-.36],[k*.09,.27],cream)
        for(let j=0;j<5;j++){
          const h=j*.102-.21
          for(const d of [-1,1])line([k*.09,h],[k*.09+d*.067,h+.081],gold,.044)
        }
        line([k*.09,.242],[k*.09,.362],cream,.052)
      }
    }else if(id==='jianghan'){
      for(let j=0;j<12;j++){
        const a=j*tau/12
        b.beam(at(a,.385,side*.047),at(a,j%3?.326:.289,side*.047),.036,cream,1.3)
      }
      for(const [period,length] of [[12,.196],[1,.295]]){
        const hand=new Batch(b.group,period===12?'街钟 · 时针':'街钟 · 分针')
        hand.box(0,length*.43,0,.026,length*1.14,.034,period===12?gold:cream,1.7)
        const node=hand.finish(lit)
        node.position.set(side*(period===12?.074:.102),-.653,0)
        hands.push({node,period,side})
      }
    }else if(id==='jiqing'){
      arc(0,.013,.232,.283,0,tau,0xff5732,.047,24)
      for(const k of [-1,1]){
        arc(0,.013,.107,.283,k<0?Math.PI/2:-Math.PI/2,k<0?1.5*Math.PI:Math.PI/2,gold)
        line([-.127,.013+k*.284],[.127,.013+k*.284],cream,.042)
      }
      for(let j=-1;j<=1;j++)line([j*.046,-.297],[j*.063,-.394],gold,.022)
    }else if(id==='zhong'){
      // Strings and bridges of a qin.
      for(let j=-3;j<=3;j++)line([-.34,.052*j-.072],[.34,.052*j+.072],cream,.016)
      for(const k of [-1,1])line([k*.26,k*.054-.207],[k*.26,k*.054+.207],gold,.048)
    }else if(id==='optics'){
      for(let j=0;j<3;j++){
        const a=j*Math.PI/3
        const orbit=t=>[.401*Math.sin(t)*Math.cos(a)-.124*Math.cos(t)*Math.sin(a),
          .401*Math.sin(t)*Math.sin(a)+.124*Math.cos(t)*Math.cos(a)]
        for(let k=0;k<24;k++)line(orbit(tau*k/24),orbit(tau*(k+1)/24),j===2?cream:frame,.024,1.92)
      }
    }else{
      // Lotus petals and ripples on the tea shore.
      for(const k of [-1,0,1]){
        const tip=[k*.312,k?.185:.361]
        for(const d of [-1,1]){
          const mid=[k*.156+d*.087,.064-k*d*.082]
          line([0,-.163],mid,k?cream:0xffaf98,.042)
          line(mid,tip,k?cream:0xffaf98,.042)
        }
      }
      for(let j=0;j<2;j++)line([-.286+j*.125,-.235-j*.072],[.286-j*.125,-.235-j*.072],frame)
    }
  }
  const sign=movingGroup(b.finish(lit))
  sign.position.set(x,y,z)
  return (t,hour)=>{
    sign.rotation.z=.044*Math.sin(t*1.93+x)+.018*Math.sin(t*3.06+z)
    for(const {node,period,side} of hands)node.rotation.x=-side*tau*hour/period
  }
}
