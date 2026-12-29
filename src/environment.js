import * as T from 'three'
import { V, rand } from './build.js'
import {waterBounds,behindBank} from './water-view.js'
import { land } from './ground.js'

const moonDirection=V(.51,.29,-.82).normalize()

// The sun continues below the twilight glow as the moon takes over the
// shadow map. Preserve both bearings for the sky and the water highlights.
// Visible area of a circular sun cut by a horizontal horizon. The angular
// radius matches the filtered limb in the sky shader.
export function sunFraction(altitude){
  const y=T.MathUtils.clamp(altitude/.0205,-1,1)
  return (Math.acos(-y)+y*Math.sqrt(1-y*y))/Math.PI
}

export function skyLightDirections(hour,solar=V(),key=V()){
  const h=Math.abs(12-hour)
  const dusk=Math.exp(-((h-5.62)**2)/1.48)
  const night=T.MathUtils.smoothstep(h,5.7,7.3)
  const angle=(hour-12)*Math.PI/12
  // A small perpendicular offset keeps the azimuth defined at noon
  // without biasing the apparent size of sunrise versus sunset.
  const along=Math.sin(angle),offset=.025*Math.cos(angle)
  solar.set(-.916*along+.435*offset,Math.cos(angle)-dusk*.038,-.435*along-.916*offset)
  // Only the shadow camera must stay above the ground. Let the disc
  // descend all the way below the horizon independently of that camera.
  key.copy(solar)
  key.y=Math.max(.04,key.y)
  key.normalize().lerp(moonDirection,T.MathUtils.smoothstep(h,6.42,7.3)).normalize()
  solar.normalize()
  return {dusk,night,solar,key,moon:moonDirection,daylight:sunFraction(solar.y)}
}

const skyShader=/* glsl */ `
varying vec3 dir;
uniform float clock, night, dusk, mist;
uniform vec3 solarDirection,moonDirection;
uniform sampler2D afterglow, cumulus, ripples, clouds;

vec3 radiance(sampler2D source,vec2 uv){
  return max(vec3(0.),exp2(texture2D(source,uv).rgb*(255./22.)-6.)-.015625);
}
void main(){
  vec3 d=normalize(dir);
  float h=clamp(d.y,0.,1.);
  float altitude=asin(h)*.63662;
  float dist=length(d-solarDirection);
  vec2 sun=normalize(solarDirection.xz);
  float az=atan(d.x*sun.y-d.z*sun.x,dot(d.xz,sun))*.159155+.5;
  vec2 curl=texture2D(ripples,d.xz*.19+clock*.0007).rg-.5;
  vec3 west=dusk>.001?radiance(afterglow,vec2(az,altitude)):vec3(0.);
  vec2 cloudUv=vec2(az+.095+clock*.0015,altitude*1.58+.023);
  vec3 deck=radiance(cumulus,cloudUv+curl*.003);
  vec3 cirrus=radiance(cumulus,vec2(az-.31-clock*.00056,altitude*.62+.09)+curl*.002);
  float edge=smoothstep(.018,.113,h);
  float density=smoothstep(.18,.66,deck.r)*edge;
  float veil=smoothstep(.19,1.25,cirrus.r)*smoothstep(.04,.55,h);
  float towards=exp(-dist*1.65);
  float low=exp(-h*4.);
  vec3 blue=mix(vec3(.072,.28,.73),vec3(.66,.86,1.13),low);
  vec3 daylight=mix(blue,deck*1.13,.52+.44*density)+veil*.21;
  vec3 top=mix(vec3(.044,.119,.263),vec3(.152,.19,.328),towards);
  vec3 belt=mix(vec3(.78,.364,.21),vec3(2.13,.81,.181),towards);
  vec3 sunset=mix(top,belt,exp(-h*8.5));
  sunset+=min(west,vec3(7.,5.,2.))*vec3(.099,.046,.038);
  float lightEdge=clamp(deck.r-radiance(cumulus,cloudUv-vec2(0.,.009)).r,-.8,.8);
  vec3 lining=vec3(1.,.44,.126)*(.45+towards)*(.27+max(0.,lightEdge)*2.1);
  vec3 lit=vec3(.082,.103,.185)+lining*(1.-density*.83)+deck*.095;
  sunset=mix(sunset,lit,density*.95*smoothstep(.025,.24,dist));
  sunset+=veil*vec3(.21,.085,.055)*(.2+towards);
  sunset+=vec3(1.,.35,.042)*1.19*exp(-dist*9.5);
  // Intersect the view ray with the underside of two drifting weather decks.
  // Estimate the illuminated rim from density farther along the solar ray.
  vec2 wind=vec2(.0026,-.0013)*clock;
  vec2 plane=d.xz/(max(h,0.)+.092);
  vec2 base=plane*.089+wind;
  vec2 upper=plane*.191-wind*.57;
  float sheet=texture2D(clouds,upper).r;
  float vapor=texture2D(clouds,base+vec2(.13,.29)).r;
  float bulk=vapor*.78+sheet*.22;
  float body=smoothstep(.425,.695,bulk)*smoothstep(.012,.142,h);
  float shade=texture2D(clouds,base+vec2(.13,.29)+sun*.021).r;
  float rim=clamp(2.8*(vapor-shade),0.,1.)*(1.-.58*body);
  vec3 cover=mix(vec3(.77,.86,1.09),vec3(.096,.095,.177),dusk);
  cover+=mix(vec3(.5,.61,.78),vec3(.92,.305,.079),dusk)*(rim+.32*(1.-body))*(.85+towards);
  vec3 sky=mix(daylight,sunset,dusk);
  sky=mix(sky,cover,body*.8*smoothstep(.034,.23,dist));
  sky+=vec3(1.,.57,.19)*dusk*rim*body*towards;
  // Forward Mie lobe and a finite solar disc above the scattering horizon.
  // Use the same cloud column for the core and aureole. Broad forward
  // scattering survives thin cover longer than the direct solar disc.
  float direct=exp(-body*(2.7+sheet*1.6)-mist*.93);
  float footprint=clamp(fwidth(dist),.0015,.009);
  float horizon=smoothstep(-footprint,footprint,d.y);
  float disc=(1.-smoothstep(.0205-footprint,.0205+footprint,dist))*horizon;
  float aureole=.0016/pow(.003+dist*dist,1.16);
  sky+=vec3(1.,.57,.21)*(aureole*(.38+.62*direct)+16.*disc*direct);
  sky+=vec3(1.,.56,.28)*towards*(1.-direct)*(.24+.58*rim)*exp(-dist*5.3);
  // The Earth's shadow rises on the opposite horizon after sunset.
  // Its soft rose border follows solar depression and fades behind cloud.
  float depression=-solarDirection.y;
  float twilight=smoothstep(-.035,.032,depression)*(1.-smoothstep(.13,.28,depression));
  float opposite=smoothstep(.08,.91,-dot(d.xz,sun));
  float beltHeight=h-.83*max(0.,depression);
  float clearSky=twilight*opposite*(1.-.86*body)*(1.-.58*density);
  float shadow=1.-smoothstep(-.05,.046,beltHeight);
  sky=mix(sky,vec3(.084,.126,.265),.78*shadow*clearSky);
  float rose=1.-smoothstep(.0,.095,abs(beltHeight-.057));
  sky+=clearSky*rose*vec3(.31,.064,.085);
  if(night>.0){
  vec3 evening=mix(vec3(.003,.009,.036),vec3(.046,.082,.214),low);
  evening+=vec3(.01,.015,.034)*(density+.55*veil+body);
  vec2 grid=d.xz/(h+.15)*182.;
  float star=fract(sin(dot(floor(grid),vec2(12.9898,78.233)))*43758.545);
  float starWidth=min(1.,length(fwidth(grid)));
  float pin=1.-smoothstep(.02,.21+.44*starWidth,length(fract(grid)-.5));
  evening+=smoothstep(.993,1.,star)*pin*smoothstep(.08,.43,h)*.74*(1.-starWidth)*(1.-body);
  float moon=length(d-moonDirection);
  // The cloud layer crosses in front of the moon. Diffuse transmitted
  // light at the thinner cloud edges rather than painting stars over them.
  float glow=exp(-moon*14.);
  // Resolve the curved terminator in the moon's tangent plane. Filter the
  // limb in screen space, including in the reflected low-resolution sky.
  float width=clamp(fwidth(moon),.0006,.008);
  float limb=1.-smoothstep(.017-width,.017+width,moon);
  float radianceMoon=.26*glow;
  if(limb>0.){
    vec3 right=normalize(cross(moonDirection,vec3(0.,1.,0.)));
    vec2 p=vec2(dot(d,right),dot(d,cross(right,moonDirection)))/.017;
    vec3 normal=vec3(p,sqrt(max(0.,1.-dot(p,p))));
    float phase=smoothstep(-.09,.69,dot(normal,vec3(-.73,.28,.621)));
    radianceMoon+=limb*(.14+2.37*phase);
  }
  evening+=vec3(.64,.81,1.)*radianceMoon*(1.-.94*body);
  evening+=vec3(.29,.43,.64)*glow*(.18*body+.29*rim);
  sky=mix(sky,evening,night);
  }
  sky=mix(sky,mix(vec3(.71,.78,.93),vec3(.08,.126,.229),night),mist*.59);
  gl_FragColor=vec4(sky,1.);
}`

const waterShader=/* glsl */ `
varying vec3 world;
uniform sampler2D reflection,ripples,coast;
uniform mat4 mirrorVP;
uniform vec4 validArea;
uniform float clock,night,dusk,mirrorReady,daylight;
uniform vec3 solarDirection,moonDirection;
void main(){
  vec3 view=world-cameraPosition;
  float dist=length(view);
  vec3 ray=view/dist;
  vec2 p=world.xz;
  float lake=step(152.,p.x);
  float han=(1.-step(-47.,p.x));
  vec2 drift=mix(vec2(.017,.35),vec2(-.31,-.16),han);
  float t=clock*(1.-lake*.62);
  vec2 flow=p+drift*t;
  vec3 a=texture2D(ripples,flow*.024).rgb-.5;
  vec3 b=texture2D(ripples,mat2(.65,.76,-.76,.65)*p*.057-vec2(.007,.022)*t).rgb-.5;
  vec3 c=texture2D(ripples,p.yx*.15+t*vec2(.035,.012)).rgb-.5;
  // Long, crossing wave fronts carry the reflection along the river.
  // Fade the small ripples once a pixel covers multiple crests at grazing
  // angles. The smoother lake keeps a more legible reflected skyline.
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float fine=1.-smoothstep(.14,1.7,footprint);
  vec2 swell=cos(vec2(dot(flow,vec2(.61,.37)),dot(flow,vec2(-.19,.84)))+t*vec2(.58,-.82));
  vec2 tilt=(a.rg*.31+b.rg*.21+c.rg*(.155*fine)
    +swell*vec2(.026,.039)*(1.-smoothstep(1.4,5.,footprint)))*(1.-lake*.4);
  // Long waves share the same surface normal with reflections, streaks
  // and specular highlights. Compress their peaks on the sheltered lake.
  vec3 n=normalize(vec3(tilt.x,1.,tilt.y));
  float fres=.035+.965*pow(1.-clamp(dot(-ray,n),0.,1.),5.);
  vec4 clip=mirrorVP*vec4(world,1.);
  vec2 uv=clip.xy/max(.001,clip.w)*.5+.5;
  vec2 offset=vec2(dot(tilt,vec2(ray.z,-ray.x)),dot(tilt,ray.xz));
  offset*=vec2(.046,.31)*(.44+.56*smoothstep(.05,.5,-ray.y));
  // Fade displacement at the screen border to avoid long, stretched bands.
  vec2 edge=smoothstep(vec2(0.),vec2(.073),min(uv,1.-uv));
  vec2 sampleUV=clamp(uv+offset*edge,.001,.999);
  float coverage=mirrorReady*(1.-smoothstep(220.,370.,dist))*step(.01,clip.w)*smoothstep(-.004,.016,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  vec2 safe=min(sampleUV-validArea.xy,validArea.zw-sampleUV);
  coverage*=smoothstep(0.,.006,safe.x)*smoothstep(.014,.025,safe.y);
  vec3 reflected=texture2D(reflection,sampleUV).rgb;
  if(night>.01 || dusk>.01){
    // Both streak taps must stay in the part of the mirror drawn this
    // frame. In a cut or tight scissor, stale edge texels can be very hot.
    vec2 glint=vec2(.0017*tilt.x,.007+.013*abs(tilt.y));
    vec2 reach=max(safe-.003,vec2(0.));
    glint=clamp(glint,-reach,reach);
    vec3 streak=(texture2D(reflection,sampleUV+glint).rgb+texture2D(reflection,sampleUV-glint).rgb)*.5;
    reflected+=max(streak-.24,vec3(0.))*(.39*night+.17*dusk)*(.44+.56*fres);
  }
  vec3 deep=mix(vec3(.027,.113,.139),vec3(.024,.132,.139),lake);
  deep=mix(deep,vec3(.056,.093,.118),dusk*(1.-lake*.61));
  deep=mix(deep,vec3(.004,.015,.048),night);
  // At the frustum rim, blend towards sky radiance instead of smearing
  // the final texel. Preserve fine wave crests in the sun path.
  vec3 horizon=mix(mix(vec3(.46,.64,.84),vec3(.67,.31,.132),dusk),vec3(.025,.061,.148),night);
  reflected=mix(horizon,reflected,coverage);
  vec3 col=mix(deep*(1.+a.b*.75+b.b*.42),reflected,.24+.62*fres);
  vec3 r=reflect(ray,n);
  float sun=length(r-solarDirection);
  float along=max(0.,dot(normalize(ray.xz),normalize(solarDirection.xz)));
  float broad=pow(along,130.)*exp(-abs(ray.y+solarDirection.y)*3.);
  vec3 spec=mix(vec3(1.,.97,.86),vec3(1.,.46,.119),dusk);
  // Convolve the glint with the projected footprint. Broader, lower peaks
  // in distant water reduce sparkling when the camera skims the bridge.
  float spread=1.+.74*(1.-fine);
  // Conserve a broad glint under minification. A small core on near
  // crests traces the sun without a hard cutoff at the lake shore.
  float lobe=exp(-sun*29./spread)/(spread*spread);
  float glint=exp(-sun*72.)*fine;
  float crescent=clamp(.5+4.2*dot(tilt,ray.xz),0.,1.);
  // Preserve the width of the solar path as small waves recede. A
  // smooth far lobe replaces subpixel points without losing their energy.
  float glitter=smoothstep(.46,.86,a.b+b.b+c.b*fine+.09*swell.y*fine);
  glitter=mix(.046,glitter,fine);
  // The reflected city lights elongate along local wave slopes. Suppress
  // flat ambient light and keep the dark troughs between illuminated crests.
  float crest=smoothstep(-.11,.126,dot(tilt,ray.xz));
  vec3 lamps=max(reflected-vec3(.18,.2,.23),vec3(0.));
  col+=lamps*coverage*night*(.075+.185*crest)*(.42+.58*fres);
  // The direct glints disappear with the visible disc. A much softer
  // reflection of the warm sky remains through civil twilight.
  float path=dusk*broad*(.12+glitter*(2.8+2.4*crescent));
  col+=spec*((8.35*lobe+4.*glint)*daylight+path*(.17+.83*daylight))*(1.-night);
  // The shoreline mask is generated from the same river and lake outlines as the land.
  vec2 shoreUV=(p+vec2(448.,576.))/896.;
  float rim=texture2D(coast,shoreUV).r;
  float foam=smoothstep(.015,.48,rim)*smoothstep(.0,.43,a.b+b.b+c.b);
  // Thin secondary ripples lap against the quay. Broaden the moon's
  // reflection along the flow, leaving the unlit portions deep blue.
  float lap=.5+.5*cos(34.*rim-2.1*t+5.*a.b);
  col+=mix(vec3(.43,.54,.58),vec3(.045,.093,.125),night)*foam*(.68+.56*lap);
  if(night>0.){
    // During twilight the two paths can coexist at different bearings.
    float moon=length(r-moonDirection);
    float align=max(0.,dot(normalize(ray.xz),normalize(moonDirection.xz)));
    float silver=pow(align,105.)*exp(-abs(ray.y+moonDirection.y)*3.5);
    float lunar=exp(-moon*29./spread)/(spread*spread);
    col+=night*vec3(.39,.61,.98)*(.87*lunar+.29*exp(-moon*72.)*fine+
      silver*(.14+.39*glitter))*(.72+.28*c.b+.1*crescent);
  }
  gl_FragColor=vec4(max(col,vec3(0.)),1.);
}`

export function mirrorReusable(camera,eye,rotation,skipped,software){
  // One reprojected mirror is less sensitive to translation on an
  // elevated, continuous rail. Keep the second reuse and low passes tight.
  const elevated=software&&skipped===0&&camera.position.y>16
  const distance=Math.min(elevated?10:software?8:2.5,Math.max(.25,camera.position.y*(elevated?.34:.23)))
  return skipped<(software?2:1)&&camera.position.distanceToSquared(eye)<distance*distance&&
    rotation.angleTo(camera.quaternion)<(elevated?.119:software?.095:.035)
}

function shoreline(){
  const size=512,data=new Uint8Array(size*size)
  for(let i=0;i<data.length;i++)data[i]=land(i%size*896/size-448,Math.floor(i/size)*896/size-576)?255:0
  const tex=new T.DataTexture(data,size,size,T.RedFormat)
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// Keep a fixed point in the street on the same shadow texels during a
// tracking shot. Round in the light's image plane, not in world XZ, so
// slopes and vertical dolly moves receive exactly the same treatment.
export function shadowAnchor(anchor,direction,span,pixels){
  const right=V().crossVectors(V(0,1,0),direction)
  if(right.lengthSq()<1e-9)right.set(1,0,0)
  else right.normalize()
  const up=V().crossVectors(direction,right)
  const step=2*span/pixels
  const centre=anchor.clone()
  for(const axis of [right,up]){
    const d=anchor.dot(axis)
    centre.addScaledVector(axis,Math.round(d/step)*step-d)
  }
  return centre
}

export function environment(scene,renderer,uniforms,compact,software=false) {
  const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight()
  scene.add(hemi,sun,sun.target)
  scene.fog=new T.Fog(0x96abb7,185,700)
  const loader=new T.TextureLoader(),loads=[]
  function texture(name,repeatY=false){
    let map
    loads.push(new Promise((resolve,reject)=>{
      map=loader.load(import.meta.env.BASE_URL+'sky/'+name,resolve,undefined,reject)
    }))
    map.wrapS=T.RepeatWrapping
    if(repeatY)map.wrapT=T.RepeatWrapping
    return {value:map}
  }
  const ripples=texture('ripples.png',true)
  const solarDirection=uniforms.solarDirection,moon={value:moonDirection}
  const sky=new T.Mesh(new T.SphereGeometry(1600,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{...uniforms,solarDirection,moonDirection:moon,afterglow:texture('afterglow.webp'),cumulus:texture('cumulus.webp'),clouds:texture('clouds.png',true),ripples},
    vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
    fragmentShader:skyShader
  }))
  sky.frustumCulled=false;sky.renderOrder=6
  scene.add(sky)
  const ready=Promise.all(loads).then(()=>{
    const pmrem=new T.PMREMGenerator(renderer)
    const dome=new T.Scene()
    dome.add(sky.clone())
    uniforms.sunDirection.value.set(-.86,.24,-.42).normalize()
    uniforms.dusk.value=.42
    scene.environment=pmrem.fromScene(dome,.01,.1,2000,{size:compact?64:128}).texture
    pmrem.dispose()
  })
  const mirror=new T.PerspectiveCamera(),mirrorVP=new T.Matrix4()
  const target=new T.WebGLRenderTarget(1,1,{
    type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  })
  const mirrorReady={value:0},validArea={value:new T.Vector4()}
  const water=new T.Mesh(new T.PlaneGeometry(2300,2300),new T.ShaderMaterial({
    uniforms:{...uniforms,solarDirection,moonDirection:moon,ripples,mirrorReady,validArea,coast:{value:shoreline()},reflection:{value:target.texture},mirrorVP:{value:mirrorVP}},
    vertexShader:'varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}',
    fragmentShader:waterShader
  }))
  water.rotation.x=-Math.PI*.5
  water.name='两江与东湖 · 动态反射'
  // Issue a non-blocking visibility query after opaque land and façades.
  // A fixed camera behind a shop wall no longer pays for invisible mirrors.
  water.renderOrder=5
  scene.add(water)
  const gl=renderer.getContext(),query=gl.createQuery()
  const tested=new T.Matrix4(),sampled=new T.Matrix4(),view=new T.Matrix4(),lastMirror=new T.Matrix4()
  let pendingQuery=false,visible=true
  water.onBeforeRender=(_renderer,_scene,camera)=>{
    if(pendingQuery||!query)return
    sampled.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE,query)
  }
  water.onAfterRender=()=>{
    if(pendingQuery||!query)return
    gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)
    pendingQuery=true
  }
  let skipped=0,bounds
  const sampledEye=V(),sampledRotation=new T.Quaternion()
  function reflectionDue(camera,changed,periodic,continuous=false,inland=false){
    camera.updateMatrixWorld()
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(pendingQuery&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
      tested.copy(sampled)
      visible=!!gl.getQueryParameter(query,gl.QUERY_RESULT)
      pendingQuery=false
    }
    // An inland view has no reflection samples, even when it is moving.
    // A camera cut always re-tests the current frustum. In continuous
    // motion we can also trust the most recent completed occlusion query.
    // Fade to the analytic sky on newly revealed water, never a stale map.
    bounds=inland?null:waterBounds(view,camera.position)
    if(!bounds||continuous&&!visible){
      mirrorReady.value=0
      skipped=1
      return false
    }
    if(!visible&&tested.equals(view)&&lastMirror.equals(view)&&!changed)return false
    // Reproject a recent reflection only on a continuous camera rail.
    // Retain the original mirrorVP until a new texture has actually rendered.
    if(mirrorReady.value&&continuous&&!periodic&&mirrorReusable(camera,sampledEye,sampledRotation,skipped,software)){
      skipped++
      return false
    }
    return !mirrorReady.value||changed||periodic||!lastMirror.equals(view)
  }

  const warm=new T.Color(0xf4ae80),skyBlue=new T.Color(0xbfddec),dark=new T.Color(0x253e72)
  const amber=new T.Color(0xffad59),skyLight=new T.Color(0x709bfa),groundLight=new T.Color(0x41507a)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(compact?1024:2048)
  if(software){
    // Share the shadow pass's actual depth attachment. The colour target
    // stays packed for standard Three materials. A comparison sampler can
    // filter four visibility results in one lookup on the other surfaces.
    const {x,y}=sun.shadow.mapSize
    const depth=new T.DepthTexture(x,y,T.UnsignedIntType)
    depth.magFilter=depth.minFilter=T.LinearFilter
    depth.compareFunction=T.LessEqualCompare
    sun.shadow.map=new T.WebGLRenderTarget(x,y,{
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthTexture:depth
    })
    renderer.initRenderTarget(sun.shadow.map)
    uniforms.sunDepth={value:depth}
  }
  sun.shadow.bias=-.00019
  const shadow=sun.shadow.camera
  renderer.shadowMap.autoUpdate=false
  let span=0,lastHour=-1
  function update(hour,weather,anchor,close,lead=anchor){
    const h=Math.abs(12-hour)
    const direction=uniforms.sunDirection.value
    const {dusk,night,daylight}=skyLightDirections(hour,solarDirection.value,direction)
    uniforms.daylight.value=daylight
    const mist=weather==='mist'?1:0
    uniforms.night.value=night;uniforms.dusk.value=dusk;uniforms.mist.value=mist
    uniforms.lamps.value=Math.max(night,T.MathUtils.smoothstep(h,4.65,6.25)*.78)
    hemi.intensity=1.54-night*.98+mist*.34
    hemi.color.set(0xc2ddff).lerp(skyLight,night)
    hemi.groundColor.set(0xada7a3).lerp(groundLight,night)
    sun.color.set(0xfff3e1).lerp(amber,dusk).lerp(skyLight,night)
    sun.intensity=(3.4+dusk*2.8)*(1-night)*(.19+.81*daylight)*(1-mist*.74)+.41
    const r=close?17:104
    if(span!==r||Math.abs(lastHour-hour)>.05||anchor.distanceToSquared(sun.target.position)>(close?.15:software?144:12)){
      span=r;lastHour=hour
      sun.target.position.copy(shadowAnchor(lead,direction,r,sun.shadow.mapSize.x))
      sun.position.copy(sun.target.position).addScaledVector(direction,close?95:280)
      Object.assign(shadow,{left:-r,right:r,top:r,bottom:-r,near:.3,far:close?190:550})
      shadow.updateProjectionMatrix()
      sun.shadow.normalBias=close?.016:.086
      // A low sun can illuminate the scene through casters well outside
      // a sphere around the subject. Cull with the actual light volume.
      sun.updateMatrixWorld()
      sun.target.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      renderer.shadowMap.needsUpdate=true
    }
    scene.environmentIntensity=.42-night*.365
    scene.fog.color.copy(skyBlue).lerp(dark,night).lerp(warm,dusk*.5)
    scene.fog.near=mist?18:203
    scene.fog.far=mist?325:726
  }
  const dir=V(0,0,0),size=new T.Vector2(),horizon=new T.Plane(),clip=new T.Vector4(),corner=new T.Vector4()
  const waterNormal=V(0,1,0),viewUp=V()
  function reflect(camera,continuous=false,visibility){
    mirrorReady.value=1
    skipped=0
    sampledEye.copy(camera.position)
    sampledRotation.copy(camera.quaternion)
    lastMirror.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    mirror.copy(camera)
    // Lower the apparent resolution for LOD selection, retaining the exact
    // projection matrix used by the mirrored camera.
    mirror.zoom=.36
    mirror.position.y*=-1
    camera.getWorldDirection(dir);dir.y*=-1
    viewUp.set(0,1,0).applyQuaternion(camera.quaternion)
    mirror.up.set(-viewUp.x,viewUp.y,-viewUp.z)
    mirror.lookAt(dir.add(mirror.position));mirror.updateMatrixWorld()
    mirror.layers.set(0)
    // Oblique near plane at the river surface. Submerged hulls and bank
    // foundations cannot mask their own reflection from the mirrored eye.
    horizon.set(waterNormal,-.015).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(...horizon.normal.toArray(),horizon.constant)
    const m=mirror.projectionMatrix.elements
    corner.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14])
    const dot=clip.dot(corner)
    if(dot>.001){
      clip.multiplyScalar(2/dot)
      m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
    }
    mirrorVP.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    renderer.getDrawingBufferSize(size)
    const limit=software&&continuous?384:compact?512:1024
    size.multiplyScalar(Math.min(.62,limit/Math.max(size.x,size.y))).floor()
    target.setSize(Math.max(1,size.x),Math.max(1,size.y))
    mirror.userData.bufferHeight=target.height
    // Below the mirrored horizon rays cannot reach the water plane.
    // Include roll, plus a margin for ripples and the night streak filter.
    const e=mirror.matrixWorld.elements,projection=mirror.projectionMatrix.elements
    const low=e[5]>.01?(e[9]-Math.abs(e[1]/projection[0]))*projection[5]/e[5]:-1
    const [left,bottom,right,top]=bounds
    // Pad by the largest possible wave and streak displacement. Outside
    // this rectangle the previous frame's texels are no longer valid.
    const x=Math.max(0,Math.floor(target.width*(left-.032))-1)
    const y=Math.max(0,Math.floor(target.height*Math.max(bottom-.18,Math.min(.5*low+.32,top)))-1)
    const u=Math.min(target.width,Math.ceil(target.width*(right+.032))+1)
    const v=Math.min(target.height,Math.ceil(target.height*(top+.18))+1)
    validArea.value.set(x/target.width,y/target.height,u/target.width,v/target.height)
    target.scissorTest=true
    target.scissor.set(x,y,u-x,v-y)
    water.visible=false
    // Only the primary camera sees every shadow caster.
    const pending=renderer.shadowMap.needsUpdate
    renderer.shadowMap.needsUpdate=false
    try{
      visibility?.cull(mirror,null,false,validArea.value,behindBank)
      renderer.setRenderTarget(target)
      renderer.render(scene,mirror)
    }finally{
      visibility?.restore()
      renderer.setRenderTarget(null)
      renderer.shadowMap.needsUpdate=pending
      water.visible=true
    }
  }
  return {update,reflect,reflectionDue,ready,shadowVolume:sun.shadow.getFrustum(),petals:petalField(scene)}
}

function petalField(scene) {
  const g=new T.PlaneGeometry(.31,.18,2,2)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++) {
    if(p.getX(i)!==0)p.setY(i,p.getY(i)*.27)
    p.setZ(i,i%3===0?.054:0)
  }
  const count=750,mesh=new T.InstancedMesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,color:0xffbacf}),count)
  mesh.frustumCulled=false;scene.add(mesh)
  const seeds=Array.from({length:count},()=>[rand()*86-43,rand()*47,rand()*86-43,.4+rand()])
  const dummy=new T.Object3D()
  return (camera,t,visible)=>{
    mesh.visible=visible
    if(!visible)return
    mesh.position.copy(camera.position)
    seeds.forEach(([x,y,z,s],i)=>{
      dummy.position.set(x+Math.sin(t*.6+i)*2,23-T.MathUtils.euclideanModulo(y+t*s*2.15,47),z+Math.cos(t+i))
      dummy.rotation.set(i+s*t,Math.sin(t+i),t+z)
      dummy.scale.setScalar(s)
      dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate=true
  }
}
