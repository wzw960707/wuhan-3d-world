import {Batch,V,tau} from './build.js'
import {cuts} from './duck.js'

// Coordinates relative to the edge that meets the lips. The piece starts
// centred over its recess in the plate. Only the mouthful detaches, while
// the rest and the gripping hand keep their size on the return stroke.
export const snacks={
  doupi:{seat:[.073,.081,.071],radius:.054,depth:.052,top:.039,bottom:-.025},
  wowo:{seat:[.09,.063,.022],radius:.061,depth:.077,top:.026,bottom:-.016},
  duck:{seat:[cuts.at(-1)[0],.081,cuts.at(-1)[1]],radius:.034,depth:.034,top:.034,bottom:-.034},
  cherry:{seat:[.106,.084,0],radius:.056,depth:.069,top:.033,bottom:-.033}
}
export function pinch(id){
  const {radius,depth}=snacks[id]
  return V(radius+.042,0,depth+.012)
}

export function fingerFood(parent,lit,id,extra,glazed=false){
  const b=new Batch(parent,'手持小食')
  const bite=new Batch(b.group,'咬下的一口')
  const {depth}=snacks[id]
  if(id==='doupi'){
    // Irregular bite line through the egg crust and sticky rice.
    for(let j=-4;j<=4;j++){
      const x=j*.012,d=.004+.032*Math.max(0,1-(j/3)**2)
      for(const [batch,z,w] of [[b,(d+.104)/2,.104-d],[bite,d/2,d]]){
        batch.box(x,0,z,.012,.05,w,0xf1c991,.14)
        batch.box(x,.031,z,.012,.016,w,0xef9925,.23)
      }
      if(j%2===0)b.box(x,.003,d,.012,.019,.007,j?0x97552d:0x638a36,.23)
    }
    for(let i=0;i<12;i++)b.box(.041*Math.sin(i*4),.04,.069+.026*Math.cos(i*2),.009,.004,.01,i%2?0xffce6d:0xa4561d,.18,i)
  }else if(id==='wowo'){
    const edge=(i,r,h)=>V(Math.sin(tau*i/28)*r,h,depth-Math.cos(tau*i/28)*r)
    for(let i=0;i<28;i++){
      const part=i<4||i>=24?bite:b
      part.beam(edge(i,.061,0),edge(i+1,.061,0),.031,0xc67827,.16)
      part.beam(edge(i,.058,.014),edge(i+1,.058,.014),.024,i%4?0xe3a339:0xd99733,.24)
    }
  }else if(id==='duck'){
    // The bone stays in the hand after a crescent of meat comes away.
    b.cyl(0,0,depth,.011,.012,.072,10,0xefe1ad,.18)
    for(let j=0;j<16;j++){
      const p=(i,h,r)=>V(Math.sin(tau*i/16)*r,h,depth-Math.cos(tau*i/16)*r)
      const part=j<3||j>=13?bite:b
      const ring=(y,r)=>[p(j,y,.011),p(j,y,r),p(j+1,y,r),p(j+1,y,.011)].reverse()
      const meat=glazed?(j%3?0xc6391b:0xdb4823):(j%3?0x9e482b:0xad5632)
      part.prism(ring(-.034,.034),ring(.033,.03),meat,.26)
      if(extra&&j%5===1)part.box(.019*Math.sin(tau*j/16),.036,depth-.019*Math.cos(tau*j/16),.014,.005,.008,0xfe4921,.25,j)
    }
  }else{
    for(let j=0;j<5;j++){
      const a=tau*(j+.5)/5
      const part=j===0||j===4?bite:b
      part.cyl(.035*Math.sin(a),0,depth-.035*Math.cos(a),.034,.036,.066,12,0xf39da0,.23)
    }
    b.cyl(0,.028,depth,.027,.03,.017,10,0xffcf6f,.19)
  }
  if(extra&&id!=='duck'){
    const topping=new Batch(b.group,'加料 · '+id)
    for(let j=0;j<14;j++){
      const a=1.1+j*.31,r=id==='wowo'?.057:.035*Math.sqrt(j/14)
      topping.box(r*Math.sin(a),id==='wowo'?.027:id==='cherry'?.035:.042,
        depth-r*Math.cos(a),.012,.007,.008,id==='doupi'?0x80b848:0xffda79,.25,a)
    }
    topping.finish(lit)
  }
  bite.finish(lit)
  return {piece:b.finish(lit),mouthful:bite.group}
}

// The left hand cradles the foot of the plate and the right pinches
// the outside edge of the snack. Model each in its own wrist frame.
export function snackGlove(elbow,lit,id){
  const b=new Batch(elbow,id?'手套 · 捏取 '+id:'手套 · 托盘')
  const cloth=0x243343,pad=0x46566a
  if(!id){
    b.box(-.023,-.014,0,.063,.067,.098,cloth)
    for(let j=0;j<4;j++){
      const z=(j-1.5)*.023
      b.beam(V(-.025,-.012,z),V(.04,-.016,z),.021,cloth)
      b.beam(V(.04,-.016,z),V(.103,-.015,z),.018,pad)
    }
    b.beam(V(-.041,.009,.034),V(-.029,.042,.023),.024,cloth)
    b.beam(V(-.029,.042,.023),V(.007,.036,.021),.02,pad)
  }else{
    const {top,bottom}=snacks[id]
    b.box(.013,-.002,.004,.056,.074,.084,cloth)
    for(let j=0;j<4;j++){
      const z=(j-1.5)*.019,y=bottom-.009-.005*Math.abs(j-1)
      const x=-.068+.007*Math.abs(j-1)
      b.beam(V(.021,-.013,z),V(-.019,y-.008,z),.018,cloth)
      b.beam(V(-.019,y-.008,z),V(x,y,z),.017,pad)
    }
    b.beam(V(.021,.018,-.026),V(-.017,top+.016,-.022),.026,cloth)
    b.beam(V(-.017,top+.016,-.022),V(-.06,top+.011,-.012),.021,pad)
  }
  const hand=b.finish(lit)
  hand.position.y=-.355
  hand.visible=false
  return hand
}
