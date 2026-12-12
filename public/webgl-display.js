// Windows WebKit can stop compositing a WebGL canvas after a backing-store
// resize. Keep the original WebGL context, orbit controls and hit target.
// Only this runtime needs a second presentation canvas after a real resize.
export function resizeDisplay(renderer,width,height,style=true){
  const source=renderer.domElement;
  const previous=renderer.displaySize;
  if(previous?.width===width&&previous.height===height)return;
  renderer.setSize(width,height,style);
  renderer.displaySize={width,height};
  if(!previous||globalThis.navigator?.platform!=='Win32'||navigator.vendor!=='Apple Computer, Inc.')return;
  if(!renderer.presentationContext){
    const mirror=document.createElement('canvas');
    mirror.setAttribute('aria-hidden','true');
    mirror.style.cssText='position:absolute;inset:0;pointer-events:none';
    const context=mirror.getContext('2d');
    if(!context)return;
    source.after(mirror);
    renderer.presentationContext=context;
  }
  const {canvas}=renderer.presentationContext;
  canvas.width=source.width;canvas.height=source.height;
  renderer.presentationContext.globalCompositeOperation='copy';
}

export function presentDisplay(renderer){
  renderer.presentationContext?.drawImage(renderer.domElement,0,0);
}
