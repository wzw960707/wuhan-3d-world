import {V,tau} from './build.js'

const ivory=0xf2deaf,iron=0x253747,teak=0x734635,amber=0xffbf59
const polar=(x,y,z,r,a)=>V(x+r*Math.sin(a),y+r*Math.cos(a),z)
function arch(b,x,y,z,r,extent,width,ink,glow=0){
  const count=Math.ceil(Math.abs(extent)*5)
  for(let i=0;i<count;i++)b.beam(polar(x,y,z,r,extent*i/count),polar(x,y,z,r,extent*(i+1)/count),width,ink,glow)
}

// Street emblems hang from the same cable as the lanterns. Both faces
// are visible from the lane. Keep their lowest point above head height.
export function streetEmblem(b,{id,ink,point:[x,z]}){
  const front=z-4.12
  const enamel=id==='optics'?0x6de7ff:amber
  b.box(x,5.16,front-.01,3.47,.9,.015,ink,.33)
  for(const s of [-1,1]){
    const u=x+2.166*s,y=4.852
    b.box(x+1.31*s,5.991,front-.01,.036,.794,.035,iron)
    b.box(x,5.16+s*.431,front-.01,3.53,.041,.048,enamel,.88)
    b.beam(V(u,5.31,front),V(x+2*s,5.741,front),.022,iron)
    arch(b,u,y,front,.445,tau,.043,enamel,1.11)
    b.cyl(u,y-.535,front,.029,.066,.191,7,ink,.6)
    const p=(a,h)=>V(u+a,y+h,front)
    const bar=(a,h,c,d,col=ivory,r=.035)=>b.beam(p(a,h),p(c,d),r,col,.91)
    if(id==='hubu'){
      // Noodle bowl and parallel chopsticks.
      const rim=j=>polar(u,y+.04,front,.319,Math.PI*(.5+j/14))
      for(let j=0;j<14;j++)b.beam(rim(j),rim(j+1),.05,ivory,.98)
      bar(-.32,.04,.32,.04)
      for(const a of [-.04,.04])bar(a,-.02,a+.184,.311,enamel,.025)
    }else if(id==='liangdao'){
      bar(-.16,-.31,.024,.332,enamel)
      for(let i=0;i<4;i++)for(const q of [-1,1]){
        const a=-.127+.035*i,h=-.157+.108*i
        bar(a,h,a+.146*q,h+.103,ivory,.05)
      }
    }else if(id==='jianghan'){
      for(let i=0;i<12;i++)b.beam(polar(u,y,front,.31,i*tau/12),polar(u,y,front,.369,i*tau/12),.034,ivory,.83)
      bar(0,0,-.137,.122);bar(0,0,.095,.254)
    }else if(id==='jiqing'){
      // A barrel drum, studs and a pair of sticks.
      b.cyl(u,y-.106,front,.247,.217,.257,12,ink,.35)
      for(const h of [.022,-.224])b.cyl(u,y+h,front,.252,.252,.038,12,enamel,.84)
      for(const q of [-1,1])bar(-q*.221,.072,q*.163,.299)
    }else if(id==='zhong'){
      for(const q of [-1,1])bar(q*.25,-.219,q*.25,.219,enamel,.062)
      for(let j=-2;j<=2;j++)bar(-.251,.067*j,.251,.067*j,ivory,.016)
    }else if(id==='optics'){
      for(const q of [-1,1]){
        const at=t=>p(.299*Math.cos(t),.139*Math.sin(t)+q*.19*Math.cos(t))
        for(let i=0;i<16;i++)b.beam(at(i*tau/16),at((i+1)*tau/16),.022,enamel,1.65)
      }
    }else{
      for(let i=0;i<5;i++){
        const a=i*tau/5,c=polar(u,y,front,.198,a)
        arch(b,c.x,c.y,c.z,.122,tau,.038,0xffb9bf,.85)
      }
    }
  }
}

// Keep the distinguishing details on the shop's own batch. Window boxes
// and lower frames stay inside the collision apron beside the facade.
export function frontage(b,id,index){
  if(id==='jianghan'){
    for(const x of [-1.78,0,1.78]){
      for(const s of [-1,1]){
        b.cyl(x+.78*s,1.31,.31,.087,.117,2.41,10,ivory,.16)
        b.box(x+.78*s,2.36,.31,.31,.137,.364,ivory,.24)
        arch(b,x,5.26,.267,.677,Math.PI*s/2,.127,ivory,.19)
      }
      for(let j=-2;j<=2;j++)b.beam(V(x,5.26,.232),polar(x,5.26,.232,.655,j*.54),.043,teak)
      b.box(x,5.925,.356,.189,.283,.23,ivory,.33)
    }
    // Enamel dial and a wrought-iron balcony above the arcade.
    arch(b,0,6.52,.282,.414,tau,.066,iron)
    for(let j=0;j<12;j++)b.beam(polar(0,6.52,.29,.327,j*tau/12),polar(0,6.52,.29,.393,j*tau/12),.029,ivory,.91)
    b.box(0,6.52,.219,.594,.594,.064,0x203236,.1)
    for(const h of [6.4,7.12])b.box(0,h,.65,5.36,.066,.063,iron)
    for(let j=-12;j<=12;j++)b.box(j*.215,6.74,.65,.034,.73,.039,iron)
    b.box(0,6.34,.414,5.43,.139,.82,ivory)
  }else if(id==='optics'){
    for(let j=-5;j<=5;j++){
      const x=j*.459,h=1.19+.61*Math.cos(j*.71+index)
      b.box(x,4.32+h/2,.282,.097,h,.068,0x91e5ff,-1.43)
      b.box(x,4.21,.284,.257,.042,.053,0x57c8ff,1.76)
    }
    for(let j=0;j<3;j++)b.beam(V(-2.62,6.55+j*.19,.473),V(2.62,7.195+j*.19,.473),.063,0x61e6ef,-2.18)
  }else if(id==='eastlake'){
    for(const x of [-1.76,1.76]){
      arch(b,x,1.451,.29,.767,tau,.097,teak)
      for(let j=-2;j<=2;j++)b.box(x+j*.197,1.45,.286,.035,1.49-j*j*.055,.038,ivory,.2)
    }
    // Frame the entrance instead of screening the tea service and books.
    for(const side of [-1,1])for(let j=0;j<5;j++){
      const x=side*(.853+.109*j),h=1.7+.4*Math.sin(j*2+side)
      b.cyl(x,h/2,.325,.043,.048,h,7,0x717941,.09)
      for(let k=1;k<h/.38;k++)b.cyl(x,k*.38,.325,.051,.051,.032,7,0xb1a36f)
      const p=V(x,h-.108,.325)
      for(const s of [-1,1]){
        const tip=p.clone().add(V(s*.136,.052+.1*Math.sin(j),.053))
        b.face(p,p.clone().add(V(s*.055,.082,.016)),tip,
          p.clone().add(V(s*.08,-.009,.036)),j%2?0x7c9d53:0x476b43,.23)
      }
    }
  }else if(id==='jiqing'){
    for(let j=-6;j<=6;j++){
      const x=j*.389,y=4.066+.016*j*j
      b.box(x,y+.206,.421,.016,.413,.018,iron)
      b.cyl(x,y,.421,.09,.111,.18,10,j%2?amber:0xf44024,2.91)
      b.cyl(x,y-.12,.421,.044,.045,.071,8,amber,.91)
    }
    for(const x of [-1.72,1.72])for(let i=0;i<4;i++){
      b.box(x,1.23+i*.235,.241,1.243,.033,.245,teak)
      for(let j=-3;j<=3;j++)b.cyl(x+j*.152,1.33+i*.235,.29,.043,.062,.16,8,j%2?0x25604d:0xa84221,.37)
    }
  }else if(id==='zhong'){
    // Cast-iron flywheel and the steel cross bracing of a workshop.
    for(const x of [-1.78,1.78])for(const s of [-1,1]){
      b.beam(V(x-s*.63,.57,.269),V(x+s*.63,2.489,.269),.079,iron)
      b.beam(V(x-s*.625,3.96,.271),V(x+s*.625,5.47,.271),.069,iron)
    }
    arch(b,0,4.68,.384,.769,tau,.121,0xb77348,.34)
    for(let j=0;j<12;j++)b.beam(V(0,4.68,.386),polar(0,4.68,.386,.873,j*tau/12),.064,iron)
  }else if(id==='liangdao'){
    for(let j=-3;j<=3;j++){
      const x=j*.61
      b.box(x,2.237,.412,.581,.794+.086*Math.sin(j*2),.039,j%2?0xcc8735:0x8a392a,.2)
      b.box(x,1.97,.436,.55,.031,.013,ivory,.24)
    }
    for(const x of [-2.3,2.3])for(let j=0;j<6;j++){
      b.cyl(x,.24+j*.202,.321,.204,.214,.19,14,0xc68941,.16)
      b.cyl(x,.316+j*.202,.321,.217,.217,.032,14,teak)
    }
  }else{
    for(const x of [-1.76,0,1.76]){
      for(let i=-2;i<=2;i++){
        const a=x+i*.279
        for(const s of [-1,1]){
          b.beam(V(a,2.45,.247),V(a+s*.139,2.288,.247),.037,ivory,.24)
          b.beam(V(a,2.126,.247),V(a+s*.139,2.288,.247),.037,ivory,.24)
        }
      }
      b.box(x,.615,.311,1.536,.173,.26,teak)
      for(let j=-4;j<=4;j++){
        const u=x+j*.15
        b.beam(V(u,.654,.323),V(u+.056*Math.sin(j),.805+.062*Math.cos(j),.344),.086,0x527448)
        if(j%2)b.cyl(u,.87,.34,.047,.061,.063,7,0xe97e52,.28)
      }
    }
  }
}

// A narrow shelf behind the glass. Keep the contents and the pool of
// light within each recessed bay, including at the two open lane corners.
function display(b,id,index,s,color){
  const x=s*1.78,y=1.752,z=-1.421
  b.box(x,2.077,-1.451,1.28,.026,.226,color,1.21)
  b.box(x,1.895,-1.787,1.332,.286,.03,color,.31)
  for(let j=-2;j<=2;j++){
    const u=x+j*.246
    if(id==='jianghan'){
      // Brass lens and rangefinder on a leather camera case.
      b.box(u,y+.078,z,.191,.145,.13,iron,.12)
      b.box(u+.041,y+.165,z,.061,.032,.046,ivory,.38)
      for(let k=0;k<12;k++){
        const at=i=>polar(u,y+.078,z+.087,.049,i*tau/12)
        b.beam(at(k),at(k+1),.014,amber,.49)
      }
      b.box(u,y+.076,z+.079,.069,.068,.027,0x3e839a,.57)
    }else if(id==='eastlake'){
      b.cyl(u,y+.054,z,.083,.057,.106,10,0xc6d8bc,.46)
      b.cyl(u,y+.111,z,.071,.088,.019,10,teak,.15)
      b.cyl(u,y+.131,z,.024,.033,.025,8,ivory,.36)
    }else if(id==='optics'){
      const h=.132+.096*Math.cos(.91*j+index)
      b.box(u,y+.125,z,.176,.246,.083,iron)
      b.box(u,y+.124,z+.045,.149,.212,.012,0x135487,.31)
      b.box(u,y+.023+h*.38,z+.056,.094,h*.76,.014,j%2?0xf4b158:0x5decea,1.13)
    }else if(id==='zhong'){
      b.box(u,y+.081,z,.218,.151,.161,j%2?teak:iron,.13)
      for(let k=-2;k<=2;k++)b.box(u+.018*k,y+.074,z+.083,.007,.091,.013,amber,.47)
      b.box(u+.079,y+.072,z+.089,.027,.038,.02,ivory,.31)
    }else if(id==='jiqing'){
      b.cyl(u,y+.071,z,.059,.07,.141,8,j%2?0x943122:0x24594d,.19)
      b.cyl(u,y+.164,z,.024,.06,.048,8,0x64723e,.23)
      b.cyl(u,y+.213,z,.022,.022,.056,8,0x7b8d41,.18)
      b.box(u,y+.093,z+.066,.079,.056,.009,ivory,.44)
    }else{
      const bamboo=id==='liangdao'
      for(let k=0;k<2+((j+index)&1);k++){
        const v=y+.041+k*.078
        b.cyl(u,v,z,.091,bamboo?.091:.06,.076,10,bamboo?0xca8444:ivory,.34)
        b.cyl(u,v+.032,z,.095,.095,.014,10,bamboo?teak:0x246c82,.22)
      }
    }
  }
}

// Recessed display bays with a solid rear wall. Position in shop space,
// behind the sill, so the walking and camera footprint stays unchanged.
export function interior(b,id,index,wall,frame,height){
  const color=id==='optics'?0x84d9ef:id==='eastlake'?0xbbcb93:0xffbb68
  const paint=id==='jianghan'?0x795841:id==='optics'?0x294452:0x714531
  const books=id==='jianghan'||id==='optics'||id==='zhong'
  b.box(0,height/2-.35,-3.24,5.94,height+.7,2.68,wall,.06)
  b.box(0,(height+2.6)/2,-.96,5.94,height-2.6,1.88,wall,.06)
  b.box(0,-.29,-.961,5.94,.81,1.88,frame)
  b.box(0,1.32,-1.865,5.77,2.48,.063,paint,.27)
  for(const s of [-1,1]){
    b.box(s*2.806,1.34,-.956,.326,2.56,1.93,wall,.13)
    b.box(s*.887,1.36,-.923,.154,2.45,1.86,frame)
    b.box(s*1.78,.498,-.718,1.62,.802,1.464,paint,.2)
    b.box(s*1.78,.913,-.734,1.63,.084,1.51,ivory,.31)
    for(const y of [1.16,1.72])b.box(s*1.78,y,-1.48,1.568,.058,.53,frame)
    for(let j=0;j<6;j++){
      const x=s*1.78+(j-2.5)*.221
      const h=.177+.167*(.5+.5*Math.sin(j*2.21+index))
      const tint=[0xb14129,0xc49e6a,0x496459,0xd6c698][(j+index+2)%4]
      if(books){
        b.box(x,1.19+h/2,-1.492,.172,h,.248,tint,.36)
        b.box(x,1.222,-1.358,.172,.019,.016,ivory,.41)
      }else{
        b.cyl(x,1.19+h*.44,-1.48,.087,.097,h*.88,7,tint,.3)
        b.cyl(x,1.19+h*.93,-1.48,.074,.066,.041,7,ivory,.48)
      }
    }
    b.box(s*1.78,2.44,-.88,.024,.29,.024,iron)
    b.cyl(s*1.78,2.246,-.88,.092,.237,.166,10,frame)
    b.cyl(s*1.78,2.159,-.88,.185,.135,.039,10,color,2.8)
    display(b,id,index,s,color)
    for(let k=0;k<3;k++){
      const x=s*1.78+.414*(k-1),h=.207+.077*Math.cos(k+index)
      if(books)b.box(x,.969+h/2,-.44,.335,h,.156,k%2?0x587e90:tintFor(id),.46,.21*(k-1))
      else b.cyl(x,.97+h*.5,-.49,.176,.116,h,10,k%2?0xbc7341:ivory,.29)
    }
  }
  // The leaf, glazing and brass pull share one hinge. Open the door far
  // enough to see the worktop from either direction along the pavement.
  const swing=1.21+.065*index
  const door=(u,y,z,w,h,d,c,l)=>b.box(-.748+u*Math.cos(swing)+z*Math.sin(swing),y,
    .082-u*Math.sin(swing)+z*Math.cos(swing),w,h,d,c,l,swing)
  door(.39,1.327,0,.78,2.391,.112,frame,.08)
  door(.39,1.581,.062,.621,1.44,.041,0x47737b,.43)
  door(.712,1.107,.099,.058,.312,.076,amber,.69)
  b.box(.306,2.454,-.912,.79,.074,.304,frame,.14)
  b.box(.306,2.41,-.912,.719,.026,.236,color,2.39)
  b.box(.293,1.537,-1.734,.643,1.474,.106,color,.65)
}

function tintFor(id){return id==='optics'?0x2eabb8:id==='zhong'?0x904738:0x8e5933}

export function returnWall(b,s,id,height,frame){
  const x=s*2.98
  // Wrap the cornice, a downpipe and a blade sign around the exposed corner.
  for(const h of [.26,2.66,3.49,height])b.box(x,h,-2.19,.131,.128,4.54,frame,.13)
  b.cyl(x+s*.063,height*.5,-3.956,.055,.067,height,8,iron,.09)
  for(let y=1.38;y<height-.55;y+=2.46){
    for(const z of [-1.01,-2.693]){
      b.box(x,y,z,.067,1.42,1.13,frame)
      b.box(x+s*.041,y,z,.045,1.22,.991,y<2?0xc68d5a:0x376174,y<2?.61:.19)
      b.box(x+s*.092,y,z,.076,1.24,.047,frame)
      b.box(x+s*.092,y+.173,z,.076,.057,1.04,frame)
      b.box(x+s*.079,y-.713,z,.248,.103,1.232,ivory,.17)
    }
    b.box(x+s*.034,y,-3.956,.169,.087,.157,frame)
  }
  b.box(s*2.47,3.386,.562,.07,.079,.978,iron)
  b.box(s*2.47,2.81,.883,.128,.987,.656,tintFor(id),.17)
  for(const y of [2.322,3.309])b.box(s*2.47,y,.883,.138,.044,.703,amber,1.11)
}

// Side streets read at an oblique angle. Give each corner its own profile
// without encroaching on the opening or adding obstacles on the pavement.
export function corner(b,s,id,height,index){
  const x=s*3.076
  // A recessed utility cabinet, ceramic fuse holders and a metal conduit.
  // Keep the blade sign and windows clear of the service run.
  const patina=id==='optics'?0x487994:id==='eastlake'?0x67735a:0x5c6764
  b.box(x,.894,-3.541,.14,.641,.416,patina,.1)
  b.box(x+s*.077,1.036,-3.541,.026,.178,.337,iron)
  for(const k of [-1,1])b.box(x+s*.094,1.036,-3.541+k*.076,.02,.097,.112,ivory,.31)
  for(let j=0;j<4;j++)b.box(x+s*.081,.692+j*.048,-3.541,.03,.019,.299,iron)
  b.box(x,1.972,-3.607,.045,1.54,.047,patina)
  b.box(x,2.729,-3.773,.046,.047,.37,patina)
  const panel=(y,z,w,h,d,c,l=0)=>b.box(x,y,z,w,h,d,c,l)
  if(id==='jianghan'){
    // Masonry quoins and a fanlight over the tall side window.
    for(let i=0;i<height/.39;i++)panel(.195+i*.39,-.153,.174,.338,i%2?.54:.37,ivory,.16)
    const at=t=>V(x+s*.076,4.062+.516*Math.sin(t),-1.012+.52*Math.cos(t))
    for(let j=0;j<12;j++){
      b.beam(at(j*tau/24),at((j+1)*tau/24),.08,ivory,.18)
      if(j%2===0)b.beam(V(x+s*.076,4.062,-1.012),at(j*tau/24),.032,iron)
    }
  }else if(id==='optics'){
    for(let j=0;j<7;j++){
      const z=-.379-.538*j
      b.beam(V(x,3.66,z),V(x,Math.min(height-.13,5.1+1.43*Math.sin(.47*j)),z-.48),
        .055,j%2?0x84dffa:0x38c3bb,-1.68)
      panel(.39,z,.086,.04,.32,0x51dafa,1.64)
    }
  }else if(id==='eastlake'){
    for(let j=0;j<13;j++){
      const z=-1.91-.126*j
      b.cyl(x,1.774,z,.052,.055,1.351+.127*Math.sin(j*.31),7,j%2?0xbb915c:0xceaa6e,.14)
    }
    for(const y of [1.29,2.28])panel(y,-2.679,.142,.041,1.72,teak)
  }else if(id==='zhong'){
    for(const z of [-.31,-1.85,-3.51])panel(height/2,z,.122,height,.099,iron)
    for(const z of [-1.08,-2.67])for(const k of [-1,1]){
      b.beam(V(x,3.56,z+k*.73),V(x,5.04,z-k*.73),.075,0x954c32)
      for(const y of [3.56,5.04])b.box(x+s*.059,y,z+k*.73,.063,.106,.106,amber,.2)
    }
  }else if(id==='jiqing'){
    for(let j=0;j<9;j++){
      const z=-.23-j*.44,y=4.76+.28*Math.cos(j*.72)
      panel(y+.18,z,.051,.37,.041,iron)
      b.cyl(x+s*.079,y,z,.121,.139,.267,9,j%3?0xef4421:amber,2.17)
      panel(y-.23,z,.037,.184,.039,amber,.7)
    }
  }else{
    // Shuttered kitchens and a small drying rail under the eaves.
    for(const z of [-1.012,-2.692]){
      const tint=id==='hubu'?0x3b645c:0x864629
      for(let j=0;j<6;j++)panel(1.824+.07*j,z,.119,.035,1.12,tint,.12)
      for(const dz of [-.651,.651])panel(1.41,z+dz,.106,1.38,.15,tint)
    }
    b.box(x+s*.144,4.52,-1.91,.049,.055,3.18,iron)
    for(const z of [-.36,-3.47])panel(4.52,z,.346,.074,.059,iron)
    for(let j=0;j<3;j++){
      const z=-.843-j*.92,h=.623+.17*Math.cos(j+index)
      b.box(x+s*.144,4.53-h/2,z,.046,h,.64,[ivory,0x417485,0xaf5b43][j],.08)
      b.box(x+s*.15,4.618-h,z,.051,.047,.64,teak,.09)
    }
  }
}
