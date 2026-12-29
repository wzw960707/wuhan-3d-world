// Diagnostic build only. Interleave full frames with one omitted category at
// the same camera. Differences include the cost of newly exposed pixels.
// No production flags, changes to the game clock, or changes to the scene.
import {build,preview} from 'vite'
import {chromium} from 'playwright-core'
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {distribution} from './probe.mjs'

const path=process.env.SHOTS||'test-results/layers'
const dir=await mkdtemp(join(tmpdir(),'wuhan-layers-'))
const root=process.env.SOURCE||process.cwd()
const rounds=Number(process.env.ROUNDS||4)
const categories=['all','trees','tower','static','live','unshadowed']
const shots=process.argv.length>2?process.argv.slice(2).map(Number):[0,12,13]
let server,browser
try{
  await build({root,configFile:join(process.cwd(),'vite.config.js'),build:{outDir:dir,emptyOutDir:true},
    publicDir:join(process.cwd(),'public'),plugins:[{name:'layer-sampler',enforce:'pre',transform(code,id){
      if(id.endsWith('/src/world.js')){
        const marker='const life=createLife()'
        assert.ok(code.includes(marker))
        return code.replace(marker,'window.observeLayers(renderer,scene,camera,{WebGLRenderTarget:T.WebGLRenderTarget,Scene:T.Scene,Color:T.Color,ShaderMaterial:T.ShaderMaterial,DoubleSide:T.DoubleSide,AdditiveBlending:T.AdditiveBlending,InstancedMesh:T.InstancedMesh});'+marker)
      }
    }}]})
  server=await preview({build:{outDir:dir},preview:{host:'127.0.0.1',port:0,open:false}})
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  const page=await browser.newPage({viewport:{width:960,height:640},reducedMotion:'reduce'})
  page.setDefaultTimeout(180000)
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>errors.push(r.failure().errorText))
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.status())})
  await page.addInitScript(()=>{
    window.observeLayers=(renderer,stage,eye,T)=>{
      const gl=renderer.getContext()
      const type=gl.getExtension('EXT_color_buffer_float')?gl.FLOAT:gl.UNSIGNED_BYTE
      const data=type===gl.FLOAT?new Float32Array(4):new Uint8Array(4)
      const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,type,data)
      const draw=renderer.renderBufferDirect,render=renderer.render
      const kinds=new WeakMap()
      const category=node=>{
        if(kinds.has(node))return kinds.get(node)
        let kind=node.material.transparent||node.material.isShaderMaterial||node.isInstancedMesh&&!node.userData.staticInstances?'live':'static'
        for(let p=node;p;p=p.parent){
          if(p.userData.dynamic)kind='live'
          if(p.isLOD&&/山林|春樱/.test(p.name))kind='trees'
          if(p.isLOD&&/黄鹤楼|楚天台/.test(p.name))kind='tower'
        }
        kinds.set(node,kind)
        return kind
      }
      // Count projected and surviving foliage fragments separately in
      // a diagnostic pass without depth rejection. This is an upper bound
      // on overdraw, not the driver's count of shaded samples.
      const coverage=()=>{
        const target=new T.WebGLRenderTarget(240,160,{depthBuffer:false})
        const layer=new T.Scene(),materials=new Map()
        const old=renderer.getRenderTarget(),clear=renderer.getClearColor(new T.Color())
        const alpha=renderer.getClearAlpha()
        stage.traverseVisible(n=>{
          if(!n.isInstancedMesh||category(n)!=='trees'||!n.count)return
          const map=n.material.map
          if(!materials.has(map)){
            const material=new T.ShaderMaterial({
              side:T.DoubleSide,transparent:true,forceSinglePass:true,depthTest:false,depthWrite:false,
              blending:T.AdditiveBlending,uniforms:{map:{value:map}},
              vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
              fragmentShader:'uniform sampler2D map;varying vec2 v;void main(){float a=texture2D(map,v,-2.).a;gl_FragColor=vec4(1./255.,step(.32,a)/255.,0.,1.);}'
            })
            materials.set(map,material)
          }
          const mesh=new T.InstancedMesh(n.geometry,materials.get(map),n.count)
          mesh.instanceMatrix.copy(n.instanceMatrix)
          mesh.matrixAutoUpdate=false
          mesh.matrix.copy(n.matrixWorld)
          layer.add(mesh)
        })
        const pixels=target.width*target.height,buffer=new Uint8Array(pixels*4)
        try{
          renderer.setRenderTarget(target)
          renderer.setClearColor(0,0)
          render.call(renderer,layer,eye)
          renderer.readRenderTargetPixels(target,0,0,target.width,target.height,buffer)
        }finally{
          renderer.setRenderTarget(old)
          renderer.setClearColor(clear,alpha)
          target.dispose()
          for(const m of materials.values())m.dispose()
          for(const n of layer.children)n.dispose()
        }
        let projected=0,leaves=0,covered=0,max=0
        for(let i=0;i<buffer.length;i+=4){
          projected+=buffer[i]
          leaves+=buffer[i+1]
          covered+=Number(buffer[i+1]>0)
          max=Math.max(max,buffer[i+1])
        }
        return {pixels,projected,leaves,covered,max}
      }
      let collect=null
      renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
        if(collect&&camera===eye){
          const kind=category(object)
          const stat=collect.draws[kind]??={calls:0,triangles:0}
          stat.calls++
          stat.triangles+=(geometry.index||geometry.attributes.position).count/3*(object.isInstancedMesh?object.count:1)
          if(kind===collect.omit)return
          if(kind==='trees'&&collect.omit==='unshadowed'){
            const saved=object.receiveShadow
            object.receiveShadow=false
            try{return draw.call(this,camera,scene,geometry,material,object,group)}
            finally{object.receiveShadow=saved}
          }
        }
        return draw.call(this,camera,scene,geometry,material,object,group)
      }
      renderer.render=function(scene,camera){
        if(scene!==stage||camera!==eye||!window.requestSample)return render.call(this,scene,camera)
        const {omit,done}=window.requestSample
        window.requestSample=null
        collect={omit,draws:{}}
        sync()
        const start=performance.now()
        render.call(this,scene,camera)
        sync()
        const sample={...collect,ms:performance.now()-start}
        collect=null
        if(omit==='coverage')sample.coverage=coverage()
        done(sample)
      }
    }
  })
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'})
  await page.waitForSelector('[data-ready=true]')
  const results={}
  await mkdir(path,{recursive:true})
  for(const shot of shots){
    const sample=omit=>page.evaluate(({omit,shot})=>new Promise(done=>{
      window.requestSample={omit,done}
      document.querySelector('[data-shot="'+shot+'"]').click()
    }),{omit,shot})
    const {coverage}=await sample('coverage')
    console.log('canopy',shot,coverage)
    assert.ok(coverage.projected>=coverage.leaves&&coverage.leaves>=coverage.covered)
    if(shot===13)assert.ok(coverage.covered>0&&coverage.max>1)
    const frames=[]
    for(let i=0;i<rounds;i++){
      for(const name of i%2?[...categories].reverse():categories)frames.push(await sample(name))
    }
    assert.deepEqual(errors,[])
    const ms=Object.fromEntries(categories.map(name=>[name,distribution(frames.filter(f=>f.omit===name).map(f=>f.ms))]))
    const summary=categories.map(kind=>({kind,...frames[0].draws[kind],...ms[kind],
      delta:Math.round(ms.all.median-ms[kind].median)}))
    console.log(shot)
    console.table(summary)
    results[shot]={coverage,summary,frames}
    await writeFile(join(path,'layers.json'),JSON.stringify(results,null,2)+'\n')
  }
  console.log('PASS layer sampling, zero console/page/HTTP/network errors')
}finally{
  await browser?.close()
  server?.httpServer.close()
  await rm(dir,{force:true,recursive:true})
}
