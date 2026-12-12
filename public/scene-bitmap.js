import * as THREE from 'three';

// Capture without touching the visible frame or owning the scene's resources.
export function sceneBitmap(renderer,canvas,scene,camera){
 const {width:w,height:h}=canvas;
 const target=new THREE.WebGLRenderTarget(w,h,{colorSpace:renderer.outputColorSpace,internalFormat:'RGBA8'});
 target.isXRRenderTarget=true;
 const prev=renderer.getRenderTarget(),bytes=new Uint8Array(w*h*4);
 try{
   renderer.setRenderTarget(target);renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,w,h,bytes);
 }finally{
   renderer.setRenderTarget(prev);target.dispose();
 }
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
 for(let y=0;y<h;y++)image.data.set(bytes.subarray((h-y-1)*4*w,(h-y)*4*w),y*4*w);
 ctx.putImageData(image,0,0);
}
