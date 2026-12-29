// Front is +Z. Use one silhouette for passers-by, clerks and commuters,
// with an inset chin, cheekbones and a short bridge above the lip.
import {V,tau} from './build.js'

export function portrait(b,x,y,z,skin,hair,variant=0,blink=null){
  const enclosed=b.enclosed
  const width=1+.038*((variant%3)-1)
  const sections=[[-.109,.058,.066,.018],[-.084,.09,.092,.009],
    [-.024,.112,.103,.004],[.039,.117,.112,0],[.101,.11,.101,-.009]]
  const ring=([h,w,d,offset],i)=>V(x+Math.sin(i*tau/14)*w*width,y+h,z+Math.cos(i*tau/14)*d+offset)
  for(let j=1;j<sections.length;j++)for(let i=0;i<14;i++){
    const a=sections[j-1],c=sections[j]
    b.face(ring(a,i),ring(a,i+1),ring(c,i+1),ring(c,i),skin,.19)
  }
  for(let i=0;i<14;i++){
    b.face(ring(sections[0],i+1),ring(sections[0],i),V(x,y-.109,z),null,skin,.13)
    b.face(ring(sections[4],i),ring(sections[4],i+1),V(x,y+.101,z),null,skin,.15)
  }
  b.enclosed=enclosed
  const lip=variant%2?0x944634:0x9d5546
  for(const side of [-1,1]){
    const u=d=>x+side*d*width
    b.cyl(u(.114),y-.001,z-.007,.019,.016,.058,7,skin,.16)
    b.beam(V(u(.022),y+.045,z+.111),V(u(.069),y+.04,z+.093),.009,hair,.09)
    b.box(u(.044),y+.018,z+.105,.031,.012,.008,0xf1dcca,.24,side*.34)
    b.box(u(.041),y+.018,z+.11,.012,.015,.007,hair,.07,side*.34)
    b.box(u(.039),y+.022,z+.114,.004,.004,.003,0xfff2dd,.52)
    b.beam(V(x,y-.048,z+.108),V(u(.029),y-.044,z+.101),.007,lip,.19)
    if(blink){
      blink.box(u(.044),y+.018,z+.117,.037,.024,.006,skin,.16,side*.34)
      blink.box(u(.044),y+.014,z+.121,.033,.004,.004,hair,.13,side*.34)
    }
  }
  b.cyl(x,y-.006,z+.11,.008,.017,.04,7,skin,.18)
}

// Relax the four fingertips by different amounts below the cuff.
export function relaxedHand(b,side,skin){
  b.box(0,.012,0,.063,.074,.081,skin,.13)
  for(let j=0;j<4;j++){
    const z=(j-1.5)*.018,h=[.041,.053,.058,.048][j]
    b.beam(V(0,-.015,z),V(-side*.013,-h,z+.003),.016,skin,.11)
  }
  b.beam(V(-side*.021,.027,.033),V(-side*.042,-.016,.046),.025,skin,.14)
}
