import * as T from 'three'

// In software, a stationary camera spends most of its frame shading the
// same façades. Store just the opaque, stationary layer at native resolution.
// Copy *both* colour and depth before drawing actors, waves and cutout trees.
// Layer 0 (mirror) and 1 (main-only) stay intact for normal and moving views.
export function backdrop(renderer,scene,type){
  const still=2,live=3
  function classify(node,moving){
    moving=!!(moving||node.userData.dynamic)
    if(node.isMesh){
      const mat=node.material
      const instances=node.isInstancedMesh&&!node.userData.staticInstances
      node.layers.enable(moving||mat.transparent||mat.isShaderMaterial||instances?live:still)
    }else{
      node.layers.enable(still)
      node.layers.enable(live)
    }
    for(const child of node.children)classify(child,moving)
  }
  classify(scene,false)
  const layer=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1)})
  const copy=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  copy.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{source:{value:layer.texture},depthMap:{value:layer.depthTexture}},
    depthFunc:T.AlwaysDepth,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D source,depthMap;
      void main(){
        ivec2 pixel=ivec2(gl_FragCoord.xy);
        gl_FragColor=texelFetch(source,pixel,0);
        gl_FragDepth=texelFetch(depthMap,pixel,0).x;
      }`
  })))
  const vp=new T.Matrix4(),saved=new T.Matrix4()
  let valid=false
  return {
    get valid(){return valid},
    reset(){valid=false},
    draw(camera,target){
      camera.updateMatrixWorld()
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const mask=camera.layers.mask,clear=renderer.autoClear
      try{
        if(!valid||!saved.equals(vp)||renderer.shadowMap.needsUpdate||
          layer.width!==target.width||layer.height!==target.height){
          layer.setSize(target.width,target.height)
          renderer.setRenderTarget(layer)
          camera.layers.set(still)
          renderer.render(scene,camera)
          saved.copy(vp)
          valid=true
        }
        renderer.setRenderTarget(target)
        renderer.render(copy,lens)
        renderer.autoClear=false
        camera.layers.set(live)
        renderer.render(scene,camera)
      }finally{
        camera.layers.mask=mask
        renderer.autoClear=clear
      }
    }
  }
}
