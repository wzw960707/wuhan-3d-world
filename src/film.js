import * as T from 'three'

const fullscreen = /* glsl */ `
  varying vec2 coord;
  void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }`

// A half-resolution bright pass followed by progressively wider tent filters.
// Each level stays in linear space. Only the final image is exposed and encoded.
const scatter = /* glsl */ `
  varying vec2 coord;
  uniform sampler2D source, depthMap;
  uniform vec2 stepSize, range;
  uniform vec3 light;
  uniform float dusk, night, mist;
  uniform bool first, second, third, rays, bloom;
  vec3 readLight(vec2 p) {
    vec3 c=texture2D(source,p).rgb;
    if(!first) return c;
    float l=max(c.r,max(c.b,c.g));
    // Soft shoulder on emissive signs and the solar disc. Preserve the
    // ratios of RGB channels when a very bright source saturates.
    float shoulder=1./(1.+.108*max(0.,l-2.));
    return c*shoulder*smoothstep(.46,1.7,l);
  }
  void main(){
    vec2 d=stepSize, uv=coord;
    vec3 c;
    if(!bloom)c=vec3(0.);
    else if(first){
      // Threshold highlights before filtering so narrow highlights survive.
      #ifdef SOFTWARE_LENS
      // Keep a centre tap for pin lights. Four equidistant bilinear
      // samples match the full tent's second moment along both axes.
      d*=.81649658;
      c=readLight(uv)*.25+.1875*(readLight(uv+d)+readLight(uv-d)
          +readLight(uv+vec2(d.x,-d.y))+readLight(uv+vec2(-d.x,d.y)));
      #else
      c=readLight(uv)*4.;
      c+=2.*(readLight(uv+vec2(d.x,0.))+readLight(uv-vec2(d.x,0.))
            +readLight(uv+vec2(0.,d.y))+readLight(uv-vec2(0.,d.y)));
      c+=readLight(uv+d)+readLight(uv-d)+readLight(uv+vec2(d.x,-d.y))+readLight(uv+vec2(-d.x,d.y));
      c*=.0625;
      #endif
    }else{
      // On the linear levels, four bilinear taps approximate the same
      // separable tent. Match the second moment of the previous kernel.
      d*=.70710678;
      c=(texture2D(source,uv+d).rgb+texture2D(source,uv-d).rgb
        +texture2D(source,uv+vec2(d.x,-d.y)).rgb+texture2D(source,uv+vec2(-d.x,d.y)).rgb)*.25;
    }
    #ifdef SOFTWARE_LENS
    // Integrate the horizontal highlight spread while reading the
    // quarter-scale image. The two wide taps run only at the third level.
    if(bloom && third){
      vec2 dx=vec2(.019*stepSize.x/stepSize.y,0.);
      vec3 streak=(texture2D(source,uv-dx).rgb+texture2D(source,uv+dx).rgb)*.5;
      float e=max(streak.r,max(streak.g,streak.b));
      c+=streak*smoothstep(.43,1.49,e)*vec3(.45,.392,.342);
    }
    #endif
    float shaft=0.;
    // On software rasterizers store sky visibility beside the first
    // highlight level, then integrate it in the next pass. Filtering the
    // mask before marching keeps thin silhouettes from breaking up shafts.
    #ifdef SOFTWARE_LENS
    if(first && rays){
      float z=range.x*range.y/mix(range.y,range.x,texture2D(depthMap,uv).x);
      shaft=smoothstep(430.,1200.,z)*smoothstep(.18,1.38,texture2D(source,uv).r);
    }
    if(second && rays){
    #else
    if(first && rays){
    #endif
      vec2 path=light.xy-uv;
      float r=length(path*vec2(d.y/d.x,1.));
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      // Integrate transmittance between the pixel and the projected sun.
      for(int i=0;i<RAY_STEPS;i++){
        float t=(float(i)+jitter)/float(RAY_STEPS);
        vec2 q=uv+path*t*.94;
        // Outside the image there is no measured sky. Fade to zero near
        // the edge so off-screen highlights do not leave radial bands.
        float edge=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
        if(edge<=0.)break;
        #ifdef SOFTWARE_LENS
        float visible=textureLod(source,q,0.).a;
        #else
        float z=range.x*range.y/mix(range.y,range.x,textureLod(depthMap,q,0.).x);
        float visible=smoothstep(430.,1200.,z)*smoothstep(.18,1.38,textureLod(source,q,0.).r);
        #endif
        shaft+=smoothstep(.0,.036,edge)*visible*(1.-t*.68);
      }
      shaft*=2.016/float(RAY_STEPS)*exp(-r*3.65)*light.z*(1.-night)*(.13+dusk+mist*.26);
    }
    gl_FragColor=vec4(c,shaft);
  }`

// Two staggered rings with equal angular spacing. Each tap has an exact
// opposite so a defocused lamp keeps its centre during a focus pull.
// Bake the pattern once rather than evaluating trig for every pixel.
export const aperturePattern=[4,8].flatMap((n,ring)=>Array.from({length:n},(_,i)=>{
  const a=(i+(ring?.47:.12))*2*Math.PI/n,r=ring?.829:.419
  return [r*Math.cos(a),r*Math.sin(a),ring?.93:0]
}))
const taps=aperturePattern.map(v=>'vec3('+v.map(x=>x.toFixed(8)).join(',')+')').join(',\n')

// Diametrically opposed samples land on exact texel centres. Quantising
// the four axes once per resize avoids asymmetric depths on sloping walls.
export function contactOffsets(height){
  const scale=T.MathUtils.clamp(height/640,.72,2)
  return Array.from({length:4},(_,i)=>{
    const a=i*Math.PI/4+.16,r=(2.2+i)*scale
    return new T.Vector2(Math.round(Math.cos(a)*r),Math.round(Math.sin(a)*r))
  })
}

const resolve = /* glsl */ `
  const vec3 pupil[12]=vec3[12](${taps});
  varying vec2 coord;
  uniform sampler2D source,depthMap,nearGlow,midGlow,farGlow,veil;
  uniform vec2 pixel,range;
  uniform vec2 contact[4];
  uniform float night,dusk,mist,focus,iris,street,eyeHeight;
  uniform bool bloom,dof,rays;
  uniform vec3 solarDirection;
  uniform mat3 viewToWorld;
  uniform vec2 slope,shift;

  float depth(vec2 p){
    return range.x*range.y / mix(range.y,range.x,textureLod(depthMap,p,0.).x);
  }
  float grain(vec2 p){
    return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
  }
  void main(){
    vec2 uv=coord;
    float centreDepth=textureLod(depthMap,uv,0.).x;
    float z=range.x*range.y/mix(range.y,range.x,centreDepth);
    vec3 base=texture2D(source,uv).rgb;
    vec3 c=base;
    #ifdef SMOOTH_EDGES
      // Mild coverage reconstruction for targets without multisampling.
      vec2 halfPixel=pixel*.54;
      vec3 ne=texture2D(source,uv+halfPixel).rgb,sw=texture2D(source,uv-halfPixel).rgb;
      vec3 nw=texture2D(source,uv+halfPixel*vec2(-1.,1.)).rgb;
      vec3 se=texture2D(source,uv+halfPixel*vec2(1.,-1.)).rgb;
      // Favour samples along the ridge of a roof or suspension cable.
      // Reuse the same four taps for the low-frequency contrast estimate.
      vec3 a1=(ne+sw)*.5,a2=(nw+se)*.5;
      vec3 surround=(a1+a2)*.5;
      const vec3 lumaWeights=vec3(.2126,.7152,.0722);
      float d1=abs(dot(ne-sw,lumaWeights)),d2=abs(dot(nw-se,lumaWeights));
      vec3 filtered=mix(a1,a2,.5+.39*(d1-d2)/(.042+d1+d2));
      float peak=max(c.r,max(c.g,c.b));
      float edge=smoothstep(.035,.31,length(c-surround));
      // A bright wire can be many pixels long yet less than one wide.
      // Favour the continuous ridge over the isolated white-hot centre.
      float ridge=abs(d1-d2)/(.042+d1+d2);
      float highlight=smoothstep(.66,2.1,peak);
      c=mix(c,filtered,edge*mix(.53,.24+.27*ridge,highlight));
    #endif
    float radius=dof ? clamp(abs(1.-focus/z)-.27,0.,2.8)*iris : 0.;
    #ifdef SOFTWARE_LENS
    // For subpixel circles the existing edge-aware reconstruction gives
    // a small tent blur. Cross-fade into the full aperture without a jump.
    vec3 soft=mix(c,filtered,.26*smoothstep(.42,.85,radius));
    if(radius<=.6)c=soft;
    else {
    #else
    if(radius>.42){
    #endif
      // Feather the onset of defocus during a dolly or focus pull.
      // Gather bright out-of-focus points over the aperture, preserving
      // the in-focus silhouette of a hand against the stall lights.
      vec3 sum=c; float weight=1.;
      vec2 spread=pixel*radius;
      float glowWeight=smoothstep(.42,1.8,radius);
      for(int i=0;i<12;i++){
        vec2 p=uv+spread*pupil[i].xy;
        // Keep objects on the focal plane from bleeding onto a defocused
        // foreground railing, while protecting its silhouette on the sky.
        float neighbor=depth(p);
        float ratio=neighbor/z;
        float w=smoothstep(.52,.95,ratio);
        if(z<focus)w*=1.-smoothstep(1.1,1.65,ratio);
        vec3 tap=textureLod(source,p,0.).rgb;
        float energy=dot(tap,vec3(.2126,.7152,.0722));
        // Bright points spread to the rim of the aperture, without
        // a second sharp copy of a focused sign in the background.
        float rim=pupil[i].z;
        float defocus=smoothstep(.27,.58,abs(1.-focus/neighbor));
        w*=1.+smoothstep(.65,2.4,energy)*glowWeight*defocus*(.48+.68*rim);
        // Do not turn lamp highlights into a hard-edged white ring.
        // The shoulder compresses very hot samples while preserving hue.
        float shoulder=1./(1.+.052*max(energy-3.,0.));
        sum+=w*tap*shoulder; weight+=w;
      }
      c=mix(c,sum/weight,smoothstep(.42,.85,radius));
      #ifdef SOFTWARE_LENS
      c=mix(soft,c,smoothstep(.6,.83,radius));
      #endif
    }
    if(z<range.y*.98){
      // Short-range depth obscurance brings out window reveals and eave joints.
      float shadow=0.;
      // Projected reciprocal depth is affine over a plane. Symmetric
      // differences therefore vanish on flat, receding paving, even at
      // a grazing angle. No need to reconstruct eight camera-space Zs.
      float scale=z*(range.y-range.x)/(range.x*range.y);
      // Avoid drawing dark contact detail back over soft bokeh.
      float inFocus=1.-smoothstep(.9,2.3,radius);
      vec2 border=min(uv,1.-uv);
      if(inFocus>0.)for(int j=0;j<4;j++){
        vec2 offset=pixel*contact[j];
        // Clamping one tap to the frame edge breaks the symmetry and
        // draws a moving dark border on a continuous sloping surface.
        if(any(greaterThan(abs(offset),border)))continue;
        float a=(centreDepth-textureLod(depthMap,uv+offset,0.).x)*scale;
        float b=(centreDepth-textureLod(depthMap,uv-offset,0.).x)*scale;
        float gap=max(abs(a),abs(b));
        shadow+=smoothstep(.0015,.018,a+b)*(1.-smoothstep(.018,.115,gap));
      }
      // Slightly cooler contact shadows in warm, sunlit alleys.
      c*=1.-shadow*inFocus*mix(.081,.101,street)*mix(vec3(1.),vec3(1.06,1.,.9),dusk);
      // Lift indirect light close to the camera without greying the skyline.
      float nearField=street*(1.-smoothstep(7.,29.,z));
      float luma=dot(c,vec3(.2126,.7152,.0722));
      c+=nearField*sqrt(max(c,vec3(0.)))*(.082+.09*night)*(1.-smoothstep(.07,.42,luma));
      // A clear near field leaves the countertop, carriage and the first
      // span of a bridge crisp. Integrate exponential density along the
      // remaining ray, including downhill views from the high camera rails.
      if(z>15.){
        vec3 direction=viewToWorld*vec3((2.*uv-1.+shift)*slope,-1.);
        float rayLength=length(direction);
        vec3 ray=direction/rayLength;
        float forward=pow(max(0.,dot(ray,solarDirection)),7.)*smoothstep(-.14,.012,solarDirection.y);
        float path=max(0.,z*rayLength-32.);
        vec2 heights=max(vec2(0.),eyeHeight+ray.y*vec2(32.,32.+path));
        float low=min(heights.x,heights.y);
        float spread=abs(heights.x-heights.y);
        float scale=mix(36.,17.,mist);
        float span=spread/scale;
        // The series is stable for an almost horizontal ray.
        float mean=exp(-low/scale)*(span<.01?1.-.5*span+span*span/6.:(1.-exp(-span))/span);
        float density=.71+(.56+.67*mist)*mean;
        float air=1.-exp(-path*(.00125+mist*.0058)*density);
        vec3 haze=mix(vec3(.39,.59,.81),vec3(.19,.21,.29)+vec3(.77,.36,.15)*forward*.62,dusk);
        haze=mix(haze,vec3(.022,.047,.116),night);
        float scattering=air*(1.-air)*forward*dusk*(1.-night);
        c=mix(c,haze,air)+scattering*vec3(.18,.075,.018)*(1.+.72*mean);
      }
    }
    vec4 a=texture2D(nearGlow,uv);
    vec4 b=texture2D(midGlow,uv);
    if(bloom){
      vec3 halo=a.rgb*.19+b.rgb*.29+texture2D(farGlow,uv).rgb*.3+texture2D(veil,uv).rgb*.44;
      // Softer halation around lamps, retaining line work on nearby signs.
      c+=halo*mix(.125,.34,night)*(1.-.36*street*(1.-smoothstep(3.,24.,z)));
    }
    #ifdef SOFTWARE_LENS
    if(rays)c+=b.a*vec3(1.,.475,.13)*.29;
    #else
    if(rays)c+=a.a*vec3(1.,.475,.13)*.29;
    #endif
    // Subtle warm halation on high-energy edges. Limit the effect by
    // local luminance so white lettering and faces stay legible.
    if(bloom){
      float l=dot(c,vec3(.2126,.7152,.0722));
      c.r+=.036*max(0.,a.r-.45)*(1.-smoothstep(.22,1.4,l));
      // A neutral, low-energy veil around lamps softens the abrupt
      // contrast between a bright filament and its unlit housing.
      float diffusion=smoothstep(.19,1.47,max(a.r,max(a.g,a.b)));
      c=mix(c,a.rgb,diffusion*.025*(1.-smoothstep(.24,1.1,l)));
      // A low horizontal spread from saturated, out-of-focus practical
      // lights. Sample the quarter-scale glow to avoid thin, sharp ghosts.
      #ifndef SOFTWARE_LENS
      vec2 dx=vec2(.019*pixel.x/pixel.y,0.);
      vec3 spread=(texture2D(midGlow,uv-dx).rgb+texture2D(midGlow,uv+dx).rgb)*.5;
      float energy=max(spread.r,max(spread.g,spread.b));
      float haloWeight=smoothstep(.43,1.49,energy)*(1.-smoothstep(.36,1.42,l));
      c+=spread*haloWeight*mix(.018,.052,night)*vec3(1.,.87,.76);
      #endif
    }
    if(z<218.){
      float localLuma=dot(c,vec3(.2126,.7152,.0722));
      // A restrained local contrast pass brings out tiled roofs, fabrics
      // and foliage. Suppress it at silhouettes, luminous signs and sky.
      #ifdef SMOOTH_EDGES
      vec3 low=surround;
      #else
      vec3 low=(texture2D(source,uv+vec2(1.55*pixel.x,0.)).rgb
               +texture2D(source,uv-vec2(1.55*pixel.x,0.)).rgb
               +texture2D(source,uv+vec2(0.,1.55*pixel.y)).rgb
               +texture2D(source,uv-vec2(0.,1.55*pixel.y)).rgb)*.25;
      #endif
      float change=dot(base-low,vec3(.2126,.7152,.0722));
      float fine=(1.-smoothstep(.065,.22,abs(change)))*(1.-smoothstep(56.,218.,z))
        *(1.-smoothstep(.42,1.1,radius));
      c*=1.+fine*.117*change/(localLuma+.053);
    }
    vec2 radial=uv-.5;
    c*=1.-mix(.46,.32,street)*pow(dot(radial,radial)*1.55,1.45);
    // Split tone in the shadows, preserve the warm highlights of the key light.
    c*=mix(vec3(.91,1.015,1.075),vec3(1.03,1.,.98),smoothstep(.0,.47,c.r));
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb=clamp(1.089*(gl_FragColor.rgb-.32)+.32+(grain(gl_FragCoord.xy)-.5)*.013,0.,1.);
  }`

// A longer lens or closer subject increases the circle of confusion.
// Keep the counter and lip in focus, soften distant lamps in a close-up.
// The output radius is in render pixels so motion and stills match.
export function aperture(fov,focus,height,street,indoor){
  const lens=T.MathUtils.clamp(.445/Math.tan(fov*Math.PI/360),.73,1.42)
  const close=street?1-T.MathUtils.smoothstep(focus,1.12,3.4):0
  const scale=indoor?.64:street?1.34+1.62*close:.78
  return scale*Math.min(1.5,height/800)*lens
}

export function film(renderer,uniforms,mobile,software){
  renderer.toneMapping=T.ACESFilmicToneMapping
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const type=hdr?T.HalfFloatType:T.UnsignedByteType
  const target=new T.WebGLRenderTarget(1,1,{
    type,depthTexture:new T.DepthTexture(1,1),
    samples:!mobile&&!software&&renderer.capabilities.maxSamples>=4?4:0
  })
  const levels=Array.from({length:4},()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false}))
  const pass=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const u={...uniforms,source:{value:target.texture},depthMap:{value:target.depthTexture},
    pixel:{value:new T.Vector2()},light:{value:new T.Vector3()},range:{value:new T.Vector2()},contact:{value:contactOffsets(1)},
    stepSize:{value:new T.Vector2()},first:{value:true},second:{value:false},third:{value:false},slope:{value:new T.Vector2()},shift:{value:new T.Vector2()},viewToWorld:{value:new T.Matrix3()},
    nearGlow:{value:levels[0].texture},midGlow:{value:levels[1].texture},farGlow:{value:levels[2].texture},veil:{value:levels[3].texture},
    street:{value:0},eyeHeight:{value:0},rays:{value:true},dof:{value:true},bloom:{value:true},focus:{value:4},iris:{value:1}}
  function material(fragmentShader){
    return new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,vertexShader:fullscreen,fragmentShader})
  }
  const spill=material(scatter),grade=material(resolve)
  spill.defines.RAY_STEPS=software?24:32
  if(software)spill.defines.SOFTWARE_LENS=grade.defines.SOFTWARE_LENS=1
  if(software||mobile)grade.defines.SMOOTH_EDGES=1
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),spill)
  pass.add(quad)
  const size=new T.Vector2(),forward=new T.Vector3()
  let shafts=true
  return {hdr, set(key,value){
    if(key==='rays')shafts=value
    else u[key].value=value
  }, draw(scene,camera,focus,close,indoor,background){
    u.street.value=close?1:0
    renderer.getDrawingBufferSize(size)
    if(target.height!==size.y)u.contact.value=contactOffsets(size.y)
    target.setSize(size.x,size.y)
    u.pixel.value.set(1/size.x,1/size.y)
    u.range.value.set(camera.near,camera.far)
    u.eyeHeight.value=camera.position.y
    u.focus.value=focus
    u.iris.value=aperture(camera.fov,focus,size.y,close,indoor)
    camera.getWorldDirection(forward)
    const sun=u.solarDirection.value
    const proj=u.light.value.copy(camera.position).add(sun).project(camera).multiplyScalar(.5).addScalar(.5)
    proj.z=indoor?0:u.daylight.value*T.MathUtils.smoothstep(sun.dot(forward),.51,.89)*(1-T.MathUtils.smoothstep(u.night.value,.12,.38))
    u.rays.value=shafts&&proj.z>.001&&u.night.value<.96
    u.viewToWorld.value.setFromMatrix4(camera.matrixWorld)
    u.shift.value.set(camera.projectionMatrix.elements[8],camera.projectionMatrix.elements[9])
    u.slope.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
    if(background)background.draw(camera,target)
    else {renderer.setRenderTarget(target);renderer.render(scene,camera)}
    quad.material=spill
    let source=target
    for(const level of levels){
      const first=source===target,second=source===levels[0]
      if(!u.bloom.value&&!(u.rays.value&&(first||software&&second)))break
      u.first.value=first
      u.second.value=second
      u.third.value=source===levels[1]
      u.source.value=source.texture
      u.stepSize.value.set(1/source.width,1/source.height).multiplyScalar(first?.84:1.55)
      const scale=first&&software?2.5:2
      level.setSize(Math.max(1,Math.floor(source.width/scale)),Math.max(1,Math.floor(source.height/scale)))
      renderer.setRenderTarget(level);renderer.render(pass,lens)
      source=level
    }
    u.source.value=target.texture
    renderer.toneMappingExposure=1.01+.26*uniforms.night.value-.11*uniforms.dusk.value
    quad.material=grade
    renderer.setRenderTarget(null);renderer.render(pass,lens)
  }}
}

