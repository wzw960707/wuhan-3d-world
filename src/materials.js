import * as T from 'three'

// Textures are shared between surfaces. Planar UVs are measured in scene units.
const sets = {
  stone: ['granite_tile_02', 2.8, .6], road: ['asphalt_02', 3, .72],
  path: ['pavement_02', 3.8, .58], lawn: ['grass_ground', 3, 1],
  bark: ['sakura_bark', 1.4, 1], rock: ['rock_face', 3, .95], wood: ['coated_pine', 2, .45]
}
export function surfaces(renderer,software=false) {
  const loader=new T.TextureLoader(), result={}
  const pending=[]
  for(const [key,[name,period,strength]] of Object.entries(sets)) {
    function channel(suffix) {
      let tex
      pending.push(new Promise((resolve,reject)=>{
        tex=loader.load(import.meta.env.BASE_URL+'materials/'+name+'_'+suffix+'.jpg',resolve,undefined,reject)
      }))
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      // A grazing-angle normal or roughness sample can cost eight texture
      // fetches per fragment on a CPU rasterizer. Keep the detail on albedo.
      tex.anisotropy=Math.min(software?(suffix==='Diffuse'?2:1):8,renderer.capabilities.getMaxAnisotropy())
      if(suffix==='Diffuse')tex.colorSpace=T.SRGBColorSpace
      return tex
    }
    const mat=new T.MeshStandardMaterial({map:channel('Diffuse'),normalMap:channel('nor_gl'),roughnessMap:channel('Rough'),normalScale:new T.Vector2(strength,strength),roughness:key==='path'?.86:1,side:T.DoubleSide})
    if(software)mat.onBeforeCompile=roughSky
    mat.userData.period=period
    result[key]=mat
  }
  result.steel=new T.MeshStandardMaterial({color:0x484b4c,metalness:.78,roughness:.32})
  result.ready=Promise.all(pending)
  return result
}
export function planarUV(g,period){
  const p=g.attributes.position,n=g.attributes.normal,uv=[]
  for(let i=0;i<p.count;i++){
    const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i))
    if(y>Math.max(x,z))uv.push(p.getX(i)/period,-p.getZ(i)/period)
    else uv.push((x>z?p.getZ(i):p.getX(i))/period,p.getY(i)/period)
  }
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return g
}

// Bilinear PCF on the software path. Compare four texel centres before
// interpolating visibility. Interpolating packed depths would leak light.
const softShadows=T.ShaderChunk.shadowmap_pars_fragment.replace(
  '#if defined( SHADOWMAP_TYPE_PCF )',`
  #if defined( SHADOWMAP_TYPE_PCF_SOFT )
    vec2 stepUV=1./shadowMapSize;
    vec2 p=shadowCoord.xy*shadowMapSize-.5;
    vec2 uv=(floor(p)+.5)*stepUV;
    vec2 f=fract(p);
    float a=texture2DCompare(shadowMap,uv,shadowCoord.z);
    float b=texture2DCompare(shadowMap,uv+vec2(stepUV.x,0.),shadowCoord.z);
    float c=texture2DCompare(shadowMap,uv+vec2(0.,stepUV.y),shadowCoord.z);
    float d=texture2DCompare(shadowMap,uv+stepUV,shadowCoord.z);
    shadow=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
  #elif defined( SHADOWMAP_TYPE_PCF )`)
const compareDepth='uniform highp sampler2DShadow sunDepth;\n'+T.ShaderChunk.shadowmap_pars_fragment.replace(
  '#if defined( SHADOWMAP_TYPE_PCF )',`
  #if defined( SHADOWMAP_TYPE_PCF_SOFT )
    shadow=texture(sunDepth,shadowCoord.xyz);
  #elif defined( SHADOWMAP_TYPE_PCF )`)
export function filterShadows(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',shader.uniforms.sunDepth?compareDepth:softShadows)
}

// Low-frequency indirect lighting for rough surfaces on the software path.
export function roughSky(shader){
  filterShadows(shader)
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`
      #ifdef USE_ENVMAP
        vec3 up=viewMatrix[1].xyz;
        vec3 groundBounce=vec3(.135,.087,.061);
        vec3 skyBounce=vec3(.268,.329,.46);
        float upness=dot(geometryNormal,up)*.5+.5;
        iblIrradiance+=PI*envMapIntensity*mix(groundBounce,skyBounce,upness);
        float reflectY=dot(reflect(-geometryViewDir,geometryNormal),up);
        radiance+=envMapIntensity*mix(groundBounce,skyBounce,smoothstep(-.5,.65,reflectY));
      #endif
    `)
}
