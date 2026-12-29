// Installed before Three creates its WebGL context. Count submitted primitives
// across all passes. Optional readback serializes the GPU at pass boundaries,
// so synchronized timings must be kept separate from normal frame intervals.
export function monitorFrames(sync){
  const proto=WebGL2RenderingContext.prototype
  let calls=0,triangles=0,passes=null,active
  // Count allocation and compilation on a frame, without synchronizing
  // with the driver or instrumenting production renderer code.
  let resources
  for(const op of ['compileShader','linkProgram','texStorage2D','renderbufferStorage','createFramebuffer']){
    const original=proto[op]
    proto[op]=function(...args){
      if(resources)resources[op]=(resources[op]||0)+1
      return original.apply(this,args)
    }
  }
  let width,height,bound
  const viewport=proto.viewport,bind=proto.bindFramebuffer
  const pixels=new Map()
  function finish(gl){
    if(!active)return
    if(sync){
      const type=gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE)
      const ArrayType=type===gl.FLOAT?Float32Array:type===gl.HALF_FLOAT?Uint16Array:Uint8Array
      if(!pixels.has(type))pixels.set(type,new ArrayType(4))
      gl.readPixels(0,0,1,1,gl.RGBA,type,pixels.get(type))
      active.stats.ms+=performance.now()-active.start
    }
    active=null
  }
  proto.viewport=function(x,y,w,h){
    width=w;height=h
    return viewport.call(this,x,y,w,h)
  }
  proto.bindFramebuffer=function(target,buffer){
    if(target!==this.READ_FRAMEBUFFER&&buffer!==bound){
      finish(this)
      bound=buffer
    }
    return bind.call(this,target,buffer)
  }
  for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    const draw=proto[key]
    proto[key]=function(...args){
      calls++
      const n=args[0]===this.TRIANGLES?args[key.includes('Arrays')?2:1]*(key.endsWith('Instanced')?args.at(-1):1)/3:0
      triangles+=n
      if(passes){
        if(!active){
          const pass=!bound||n===2&&width<this.drawingBufferWidth/1.99?'post':
            width===this.drawingBufferWidth&&height===this.drawingBufferHeight?'scene':
              width===height&&width>=1024?'shadow':'mirror'
          const stats=passes[pass]??={calls:0,triangles:0,...(sync?{ms:0}:{})}
          active={gl:this,stats,start:performance.now()}
        }
        active.stats.calls++
        active.stats.triangles+=n
      }
      return draw.apply(this,args)
    }
  }
  window.framesRendered=[]
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>raf(time=>{
    const start=performance.now(),prev=calls,count=triangles
    passes={}
    resources={}
    fn(time)
    if(active)finish(active.gl)
    if(prev!==calls)window.framesRendered.push({ms:start,submit:performance.now()-start,calls:calls-prev,triangles:triangles-count,passes,resources})
    passes=resources=null
  })
}

export function distribution(values){
  if(!values.length)return null
  const sorted=[...values].sort((a,b)=>a-b)
  const quantile=p=>Number(sorted[Math.ceil(sorted.length*p)-1].toFixed(1))
  return {median:quantile(.5),p95:quantile(.95)}
}
