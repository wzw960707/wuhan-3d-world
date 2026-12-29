import * as T from 'three'
import {CameraLOD} from './visibility.js'
import {rand,pick,tau} from './build.js'
import {filterShadows} from './materials.js'

// The distant tree mesh has several non-coplanar foliage sprays. The cutout
// texture includes branches, gaps in the crown, and sunlit clusters of leaves.
function canopy(cherry){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const tips=[]
  function fork(x,y,a,r,w){
    const x1=x+Math.sin(a)*r,y1=y-Math.cos(a)*r
    ctx.lineWidth=w;ctx.lineCap='round';ctx.strokeStyle='#49372a'
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1);ctx.stroke()
    if(w>1.55){
      for(const side of [-1,0,1])fork(x1,y1,a+side*(.43+rand()*.45)+rand()*.24-.12,r*(.58+rand()*.19),w*.51)
    }else tips.push([x1,y1])
  }
  fork(256,506,0,128,19)
  tips.sort((a,b)=>b[1]-a[1])
  for(const [x,y] of tips){
    const r=22+rand()*41
    for(let i=0;i<290;i++){
      const a=rand()*tau,d=Math.sqrt(rand())*r
      const shade=24+rand()*26+12*Math.cos(a)*d/r+13*(1-y/512)
      ctx.fillStyle=cherry?'hsl('+(338+rand()*32)+' 78% '+(shade*.77+43)+'%)':'hsl('+(74+rand()*25)+' 43% '+shade+'%)'
      ctx.beginPath()
      ctx.ellipse(x+d*Math.sin(a),y-d*Math.cos(a),2+rand()*4,3+rand()*7,a,0,tau)
      ctx.fill()
    }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  return map
}

// Fit horizontal strips to the silhouette, splitting the large transparent
// gaps between branches. Overlap the sampled alpha region by a mip footprint,
// but never overlap the geometry itself. All strips use the original UVs.
export function crownBands(alpha,step=32){
  const strips=[],n=512,margin=8
  for(let bottom=0;bottom<n;bottom+=step){
    const top=Math.min(n,bottom+step)
    let start=-1,right=-1
    for(let x=0;x<=n;x++){
      let painted=false
      for(let y=Math.max(0,bottom-margin);x<n&&y<Math.min(n,top+margin);y++){
        if(alpha[((511-y)*n+x)*4+3]){painted=true;break}
      }
      if(painted){
        if(start<0)start=Math.max(0,x-margin)
        right=Math.min(n,x+1+margin)
      }
      if(start>=0&&(x===n||x>right+2*margin)){
        const prev=strips.at(-1)
        if(prev&&prev[1]===bottom&&prev[2]===start/n&&prev[3]===right/n)prev[1]=top
        else strips.push([bottom,top,start/n,right/n])
        start=-1
      }
    }
  }
  return strips
}

// Keep a separate hysteresis band for the top spray. Reversing a camera
// move or alternating with the water mirror must not make a grove blink.
export function crownProfile(previous,sineSquared,pixels){
  const grazing=sineSquared<(previous ? (previous.grazing ? .16 : .12) : .14)
  const small=pixels<(previous ? (previous.small ? 50 : 42) : 46)
  return {grazing,small}
}

// Discarding transparent texels still runs a fragment shader. Bound each
// band by the actual painted branches with room for bilinear filtering.
// Leave the original UVs intact, including on the slanted overhead spray.
function sprays(alpha,count,trim,overhead=true){
  const geometry=new T.BufferGeometry(),verts=[],uv=[],index=[],normals=[]
  // Budget a finer silhouette only for trees large enough to show the
  // individual clusters. Coarser strips limit the cost in distant groves.
  const bands=crownBands(alpha,!trim?512:count===3?32:96)
  for(const [from,to,left,right] of bands){
    for(let plane=0;plane<count+Number(overhead);plane++){
      const a=plane*Math.PI/count,n=verts.length/3
      for(let i=0;i<4;i++){
        const u=i%2?right:left,k=u-.5,v=(i>1?to:from)/512
        if(plane===count)verts.push(k*1.66,1.54-k*.5,(v-.5)*1.65)
        else verts.push(k*2.05*Math.sin(a),v*2.25,k*2.05*Math.cos(a))
        uv.push(u,v)
        normals.push(.63*k*Math.sin(a),v+.35,.63*k*Math.cos(a))
      }
      index.push(n,n+1,n+3,n,n+3,n+2)
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  return geometry
}

// One buffer per grove, shared by all detail levels. Preserve the original
// instance order and colours while compacting boundary cells. A shadow
// refresh uses the entire cell, even if the mirror just saw a narrow sliver.
export function groveSelection(lod,items){
  const mesh=lod.levels[0].object
  const box=new T.Box3(),point=new T.Vector3(),scale=new T.Vector3()
  const spheres=items.map(([matrix])=>{
    point.setFromMatrixPosition(matrix).add(lod.position)
    scale.setFromMatrixScale(matrix)
    point.y+=1.125*scale.y
    // Includes the oblique overhead spray and maximum wind excursion.
    const radius=Math.hypot(1.125*scale.y,1.18*scale.x+.082*scale.y)
    const sphere=new T.Sphere(point.clone(),radius)
    box.union(sphere.getBoundingBox(new T.Box3()))
    return sphere
  })
  const indices=items.map((_,i)=>i)
  for(const {object} of lod.levels){
    // Never let WebGL compute permanent bounds from a temporary subset.
    object.boundingBox=box.clone().translate(point.copy(lod.position).negate())
    object.boundingSphere=object.boundingBox.getBoundingSphere(new T.Sphere())
  }
  return {box,select(frustum){
    let count=0,dirty=false
    for(let i=0;i<items.length;i++){
      if(frustum&&!frustum.intersectsSphere(spheres[i]))continue
      if(indices[count]!==i){
        indices[count]=i
        mesh.setMatrixAt(count,items[i][0])
        mesh.setColorAt(count,items[i][1])
        dirty=true
      }
      count++
    }
    for(const {object} of lod.levels)object.count=count
    if(dirty){
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor.needsUpdate=true
    }
  }}
}

// Vertical coverage of a typical 4.5 m crown in pixels. Use the projection
// matrix so a wide portrait lens and a dolly retain comparable detail.
export function crownPixels(camera,centre){
  const depth=Math.max(.1,camera.position.distanceTo(centre))
  return 2.25*(camera.userData.bufferHeight||640)*camera.projectionMatrix.elements[5]/depth
}

// Diffuse light and the broad transmission lobe change slowly across
// a spray. Interpolate them on software GPUs. Coverage, the full colour
// map, per-texel shadow filtering and the matching depth pass stay live.
function lightSprays(shader){
  const varyings='varying vec3 sunLeaf, skyLeaf; varying float transmission;\n'
  shader.vertexShader=varyings+shader.vertexShader
    .replace('#include <common>',`
      #include <common>
      #include <lights_pars_begin>
    `)
    .replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 n=normalize(transformedNormal);
      skyLeaf=ambientLightColor;
      #if NUM_HEMI_LIGHTS > 0
        skyLeaf+=getHemisphereLightIrradiance(hemisphereLights[0],n);
      #endif
      #if NUM_POINT_LIGHTS > 0
        IncidentLight lamp;
        getPointLightInfo(pointLights[0],mvPosition.xyz,lamp);
        skyLeaf+=lamp.color*max(0.,dot(n,lamp.direction));
      #endif
      sunLeaf=vec3(0.);
      transmission=0.;
      #if NUM_DIR_LIGHTS > 0
        vec3 heading=directionalLights[0].direction;
        sunLeaf=directionalLights[0].color*max(0.,dot(n,heading));
        float back=max(0.,dot(normalize(mvPosition.xyz),heading));
        transmission=back*back*back;
        transmission*=transmission;
      #endif
    `)
  shader.fragmentShader=varyings+shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>',`
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
    `)
    .replace('#include <lights_fragment_begin>',`
      reflectedLight.directDiffuse=RECIPROCAL_PI*diffuseColor.rgb*(skyLeaf+sunLeaf*getShadowMask());
    `)
    .replace('#include <lights_fragment_maps>','')
    .replace('#include <lights_fragment_end>','')
  filterShadows(shader)
}

export function forest(scene,trees,uniforms,software=false){
  const dummy=new T.Object3D(),vertex=new T.Vector3()
  for(const pink of [false,true]){
    const items=trees.filter(tree=>tree[4]===pink)
    const map=canopy(pink)
    const alpha=map.image.getContext('2d').getImageData(0,0,512,512).data
    const geometry=sprays(alpha,3,true),middle=sprays(alpha,2,true)
    // At grazing angles the sideways crown is nearly edge-on. Keep
    // both crossed branch planes and reserve the cap for aerial views.
    const horizon=software?sprays(alpha,2,true,false):middle
    const distant=sprays(alpha,2,false)
    const low=software?sprays(alpha,2,false,false):distant
    // Cutouts are the largest source of overlapping fragments in the hills.
    // Their rough leaves need diffuse light and shadow but little specular.
    const properties={map,side:T.DoubleSide,alphaTest:.32,alphaToCoverage:!software,
      emissive:0x403f38}
    const mat=software?new T.MeshLambertMaterial(properties):
      new T.MeshStandardMaterial({...properties,roughness:.94})
    // Wind displacement must match between colour and shadow silhouettes.
    const bend=shader=>{
      shader.uniforms.clock=uniforms.clock
      shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 base=modelMatrix[3].xz+instanceMatrix[3].xz;
        float front=clock*1.35+dot(base,vec2(.24,.117));
        float gust=.76*sin(front)+.24*sin(2.17*front+base.x*.57);
        transformed.x+=.035*position.y*gust;
        transformed.z+=.009*position.y*cos(front*.83);
      `)
    }
    const depth=new T.MeshDepthMaterial({map,alphaTest:.32,side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
    depth.onBeforeCompile=bend
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms)
      if(software)lightSprays(shader)
      // Translucent, back-lit leaves catch the sunset at the crown tips.
      shader.fragmentShader='uniform vec3 sunDirection; uniform float night,dusk;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        float scatter=${software?'transmission':'pow(max(0.,dot(normalize(-vViewPosition),mat3(viewMatrix)*sunDirection)),6.)'};
        float tip=smoothstep(.18,.95,vMapUv.y);
        // Bilinear filtering blends transparent black into leaf edges.
        // Restore part of the lost colour and retain cool shade below.
        diffuseColor.rgb*=(.77+.28*tip)*(1.+.53*(1.-sampledDiffuseColor.a));
        diffuseColor.rgb*=mix(vec3(.86,.94,1.04),vec3(1.045,1.01,.94),tip);
        totalEmissiveRadiance*=sampledDiffuseColor.rgb*(.72+.28*tip)*(1.-.63*night);
        totalEmissiveRadiance+=diffuseColor.rgb*scatter*tip*(1.-night)*mix(vec3(.12,.16,.06),vec3(.37,.16,.046),dusk);
      `)
      bend(shader)
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal *= faceDirection;
      `)
    }
    const groves=new Map()
    for(const [x,y,z,size] of items){
      const span=software?(pink?16:32):(pink?24:48)
      const id=Math.floor(x/span)*100+Math.floor(z/span)
      if(!groves.has(id))groves.set(id,[])
      dummy.position.set(x,y,z);dummy.scale.set(size,size*(.83+rand()*.33),size)
      dummy.rotation.y=rand()*tau;dummy.updateMatrix()
      const tint=pick(pink?[0xffeaef,0xffc1d4,0xffebde]:[0x849c91,0xb7ad82,0x70a096,0x728d7f,0x9fbaa2])
      groves.get(id).push([dummy.matrix.clone(),new T.Color(tint)])
    }
    for(const batch of groves.values()){
      const mesh=new T.InstancedMesh(geometry,mat,batch.length)
      const lod=new CameraLOD()
      lod.name=pink?'磨山樱园与江畔春樱':'山林与行道树'
      for(const [m] of batch)lod.position.add(vertex.setFromMatrixPosition(m))
      lod.position.divideScalar(batch.length)
      batch.forEach(([matrix,color],i)=>{
        matrix.setPosition(vertex.setFromMatrixPosition(matrix).sub(lod.position))
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color)
      })
      mesh.customDepthMaterial=depth
      mesh.castShadow=mesh.receiveShadow=true
      lod.addLevel(mesh,0)
      for(const [shape,range] of [[middle,software?19:75],[distant,software?90:155]]){
        const next=new T.InstancedMesh(shape,mat,batch.length)
        next.instanceMatrix=mesh.instanceMatrix
        next.instanceColor=mesh.instanceColor
        next.customDepthMaterial=depth
        next.castShadow=next.receiveShadow=true
        lod.addLevel(next,range,.1)
      }
      if(software){
        lod.userData.grove=groveSelection(lod,batch)
        const choose=lod.update.bind(lod),profiles=new WeakMap()
        lod.update=camera=>{
          choose(camera)
          const level=lod.getCurrentLevel()
          if(!level)return
          const dy=camera.position.y-lod.position.y
          const angle=dy*dy/lod.position.distanceToSquared(camera.position)
          const profile=crownProfile(profiles.get(camera),angle,crownPixels(camera,lod.position))
          profiles.set(camera,profile)
          lod.levels[level].object.geometry=level===1?(profile.grazing?horizon:middle):
            profile.small&&profile.grazing?low:distant
        }
      }
      scene.add(lod)
    }
  }
}
