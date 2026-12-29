import * as T from 'three'
import {Batch,V,tau} from './build.js'

const smooth=T.MathUtils.smoothstep
// Radius of the inside of the glass, from the heavy base to the bead.
const profile=[[.012,.072],[.271,.073],[.33,.028],[.394,.019]]
const slices=[]
for(let i=1;i<profile.length;i++){
  const [y,r]=profile[i-1],[top,end]=profile[i]
  const dy=(top-y)/96
  for(let j=0;j<96;j++){
    const radius=r+(end-r)*(j+.5)/96
    slices.push({y:y+(j+.5)*dy,radius,area:radius*radius*dy,dy})
  }
}
const volume=slices.reduce((sum,s)=>sum+s.area*Math.PI,0)

// Integrate the circular segment below the horizontal free surface.
// A quarter turn changes which side of the shoulder fills first.
// Antiderivative of the area of a circular segment of unit radius.
// Integrating over each slice avoids a stair-step at an upright pour.
function segmentIntegral(x){
  if(x<=-1)return 0
  if(x>=1)return Math.PI*x
  const chord=Math.sqrt(1-x*x)
  return x*Math.acos(-x)+chord*(2+x*x)/3
}
export function liquidFraction(tilt,height){
  const c=Math.cos(tilt),s=Math.abs(Math.sin(tilt))
  let total=0
  for(const {y,radius,area,dy} of slices){
    const width=Math.max(1e-8,radius*s)
    const d=(height-y*c)/width,half=Math.abs(c)*dy/(2*width)
    if(d-half>=1)total+=Math.PI*area
    else if(d+half> -1){
      const fraction=half>.00001?(segmentIntegral(d+half)-segmentIntegral(d-half))/(2*half):
        d>=1?Math.PI:d<=-1?0:Math.acos(-d)+d*Math.sqrt(1-d*d)
      total+=area*fraction
    }
  }
  return total/volume
}
export function sodaLevel(tilt,age){
  const fill=.93-.284*smooth(age,.73,1.24)
  let bottom=-.12,top=.41
  for(let i=0;i<15;i++){
    const middle=(bottom+top)/2
    if(liquidFraction(tilt,middle)<fill)bottom=middle
    else top=middle
  }
  return (bottom+top)/2
}

// The transparent glass, coloured liquid and its horizontal surface are
// separate. The same plane clips the sides and the foam at the meniscus.
export function orangeSoda(parent){
  const level={value:0},up={value:V(0,1,0)},clock={value:0}
  const lathe=points=>new T.LatheGeometry(points.map(([h,r])=>new T.Vector2(r,h)),32)
  const glass=new T.Mesh(lathe([[0,0],[.003,.071],[.012,.077],[.274,.078],[.334,.033],[.398,.024]]),
    new T.MeshStandardMaterial({color:0xffeaca,roughness:.12,metalness:.15,transparent:true,opacity:.24,depthWrite:false}))
  glass.name='汽水 · 玻璃'
  glass.renderOrder=2
  parent.add(glass)
  const centre={value:V()}
  const shader=surface=>new T.ShaderMaterial({
    uniforms:{level,up,clock,centre},side:T.DoubleSide,
    vertexShader:`varying vec3 p;
      uniform vec3 up,centre;
      void main(){
        // Sample the shoulder profile in bottle space even as the
        // plane geometry turns to remain horizontal in world space.
        p=${surface?'centre+vec3(position.x,up.z*position.y,-up.y*position.y)':'position'};
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 p;
      uniform vec3 up;
      uniform float level,clock;
      void main(){
        float d=level-dot(up,p);
        ${surface?`
        float r=.072+.001*clamp((p.y-.012)/.259,0.,1.);
        r-=.045*clamp((p.y-.271)/.059,0.,1.)+.009*clamp((p.y-.33)/.064,0.,1.);
        if(p.y<.012||p.y>.394||length(p.xz)>r)discard;
        float foam=smoothstep(-.008,0.,length(p.xz)-r);`
        :`
        if(d<0.)discard;
        float foam=1.-smoothstep(0.,.005,d);`}
        // Rise vertically through the drink, including when tipped.
        vec2 uv=vec2(atan(p.z,p.x)*4.775,d*70.);
        uv.y+=clock*(3.+fract(sin(floor(uv.x)*53.)*5.)*5.);
        float seed=fract(sin(dot(floor(uv),vec2(17.12,43.87)))*148.38);
        float bubble=smoothstep(.75,1.,seed)*(1.-smoothstep(.09,.22,length(fract(uv)-.5)));
        vec3 amber=mix(vec3(1.18,.28,.017),vec3(.67,.078,.004),smoothstep(0.,.27,d));
        gl_FragColor=vec4(mix(amber,vec3(1.44,.94,.42),max(.79*foam,bubble)),1.);
      }`
  })
  const body=new T.Mesh(lathe([[.012,0],...profile,[.394,0]]),shader(false))
  const surface=new T.Mesh(new T.PlaneGeometry(.167,.47),shader(true))
  body.name='汽水 · 橙汁'
  surface.name='汽水 · 液面'
  parent.add(body,surface)
  let lastTilt,portion
  function fill(tilt,age,time){
    clock.value=time
    const swallowed=smooth(age,.73,1.24)
    if(lastTilt===tilt&&portion===swallowed)return
    lastTilt=tilt
    portion=swallowed
    up.value.set(0,Math.cos(tilt),-Math.sin(tilt))
    level.value=sodaLevel(tilt,age)
    // Span the full intersection even with the bottle almost horizontal.
    surface.position.set(0,.203,0).addScaledVector(up.value,level.value-.203*up.value.y)
    centre.value.copy(surface.position)
    surface.rotation.x=-Math.PI/2-tilt
  }
  fill(0,0,0)
  return fill
}

export function bottleCap(b,y){
  b.cyl(0,y,0,.043,.043,.02,16,0x22679e,.37)
  b.cyl(0,y+.011,0,.032,.032,.004,16,0xffdb90,.23)
  for(let i=0;i<16;i++){
    const a=tau*i/16
    b.box(.043*Math.sin(a),y-.003,.043*Math.cos(a),.004,.014,.004,0x7ab8dc,.42,a)
  }
}

// Lift clear of the lip before pulling the crown cap towards the free hand.
export function capPose(age){
  const away=smooth(age,.114,.39)
  const cap=V(.073-.321*away,1.46+.008+.061*smooth(age,.04,.154)-.449*away,.442-.236*away)
  const turn=-1.29*smooth(age,0,.15)
  const wrist=V(-.067,.014,0).applyAxisAngle(V(0,1,0),turn).add(cap)
  return {position:cap,turn,wrist}
}
export function capGlove(elbow,lit){
  const b=new Batch(elbow,'手套 · 开瓶')
  b.box(-.009,0,0,.054,.065,.078,0x1b2735)
  for(let i=0;i<4;i++){
    const z=(i-1.5)*.017
    b.beam(V(0,.019,z),V(.062,.007,z),.016,0x273442)
    b.beam(V(.062,.007,z),V(.082,.003,z),.016,0x384657)
  }
  b.beam(V(.002,-.007,.032),V(.041,-.015,.036),.021,0x273442)
  b.beam(V(.041,-.015,.036),V(.063,-.021,.04),.018,0x384657)
  const glove=b.finish(lit)
  glove.position.y=-.355
  return glove
}
