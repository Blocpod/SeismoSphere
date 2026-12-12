import * as THREE from 'three';
import {eventColor,markerMode} from './event-colors.js';

// A separate north-up view rendered once per hover. Reuse Earth's textures
// and WebGL context without moving the main camera or entering its scene.
function locator(earth,canvas){
 const size=canvas.width,renderer=earth.renderer;
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size);
 const bytes=new Uint8Array(size*size*4);
 const target=new THREE.WebGLRenderTarget(size,size,{depthBuffer:false,internalFormat:'RGBA8',colorSpace:renderer.outputColorSpace});
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1.12,1.12,1.12,-1.12,.1,6);
 const source=earth.cinematicMaterial;
 const material=new THREE.ShaderMaterial({
  uniforms:{land:{value:source.map},sea:{value:source.specularMap},depthGrid:earth.oceanDepth},
  vertexShader:`
   varying vec2 tex;
   varying vec3 n;
   void main(){
    tex=uv;
    n=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 tex;
   varying vec3 n;
   uniform sampler2D land,sea,depthGrid;
   void main(){
    vec3 normal=normalize(n);
    float coast=texture2D(sea,tex).r;
    vec4 topo=texture2D(depthGrid,tex);
    float d=topo.r;
    vec2 slope=topo.gb-vec2(.502);
    float relief=clamp(1.+dot(slope,vec2(-3.,2.))+(topo.a-.502)*2.,.45,1.8);
    vec3 ocean=mix(vec3(.013,.205,.236),vec3(.002,.017,.073),smoothstep(.01,.54,d));
    vec3 rgb=texture2D(land,tex).rgb;
    if(textureSize(depthGrid,0).x>1)rgb=mix(rgb,ocean,coast)*relief;
    float key=dot(normal,normalize(vec3(-.63,.57,.86)));
    rgb*=.68+.94*max(0.,key);
    rgb+=vec3(.08,.37,.95)*pow(1.-normal.z,2.6);
    rgb+=vec3(.52,.76,1.)*pow(1.-normal.z,9.);
    gl_FragColor=vec4(rgb,1.);
    #include <colorspace_fragment>
   }`
 });
 // Use screen output transfer in the offscreen pass, as in captureFigure.
 target.isXRRenderTarget=true;
 scene.add(new THREE.Mesh(new THREE.SphereGeometry(1,96,64),material));
 return row=>{
  const rad=Math.PI/180,lat=row.lat*rad,lon=row.lon*rad;
  camera.position.set(Math.cos(lat)*Math.cos(lon),Math.sin(lat),-Math.cos(lat)*Math.sin(lon)).multiplyScalar(3);
  camera.up.set(-Math.sin(lat)*Math.cos(lon),Math.cos(lat),Math.sin(lat)*Math.sin(lon));
  camera.lookAt(0,0,0);
  const previous=renderer.getRenderTarget();
  try{
   renderer.setRenderTarget(target);renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,size,size,bytes);
  }finally{renderer.setRenderTarget(previous);}
  for(let y=0;y<size;y++){
   const start=(size-y-1)*size*4;
   image.data.set(bytes.subarray(start,start+4*size),y*size*4);
  }
  ctx.putImageData(image,0,0);
 };
}

export function setupEventPreview(earth){
 const list=document.querySelector('#event-rows');
 const card=document.createElement('div');
 card.className='event-preview';card.hidden=true;card.setAttribute('aria-hidden','true');
 card.innerHTML='<div><canvas width="320" height="320"></canvas><i></i></div><strong></strong><b></b><small></small>';
 const pin=document.createElement('div');pin.className='preview-pin';pin.hidden=true;
 earth.container.append(pin,card);
 let hovered,focused,shown,draw,timer;
 function hide(){clearTimeout(timer);shown=null;card.hidden=pin.hidden=true;}
 function layout(){
  if(!shown)return;
  const {row,points,index,event}=shown;
  if(!row.isConnected||earth.points!==points||earth.mobile||earth.xray||earth.expanded||
    earth.scientific||earth.spatialView?.active||!earth.eventGroup.visible||
    !points.visible||earth.onSurfacePick||earth.selected||earth.watchInspection){hide();return;}
  const {left,right,top,bottom}=earth.labelBounds;
  const center=top+(bottom-top)*.5;
  const p=shown.position.fromBufferAttribute(points.geometry.attributes.position,index);
  const front=p.dot(earth.camera.position)>p.lengthSq();
  p.project(earth.camera);
  const x=(1+p.x)*earth.renderWidth/2,y=(1-p.y)*earth.renderHeight/2;
  const visible=front&&x>=left&&x<=right&&y>=top&&y<=bottom;
  const label=front?visible?'In view':'Outside view':'Far side';
  const title=label+' · M'+event.mag.toFixed(1)+' · '+Math.round(event.depth)+' km';
  if(card.querySelector('b').textContent!==title)card.querySelector('b').textContent=title;
  const h=card.offsetHeight,w=card.offsetWidth;
  const preferred=shown.rowY<center?top+12:bottom-h-12;
  const near=visible&&x<left+w+50&&y>preferred-30&&y<preferred+h+30;
  card.style.left=(left+12)+'px';
  card.style.top=(near?(y<center?bottom-h-12:top+12):preferred)+'px';
  pin.hidden=!visible;
  if(visible)pin.style.transform='translate('+(x-18)+'px,'+(y-18)+'px)';
 }
 function preview(){
  const row=hovered??focused;
  if(shown?.row===row&&row)return;
  hide();
  if(!row||earth.mobile||earth.xray||earth.scientific||earth.expanded)return;
  timer=setTimeout(()=>{
   const points=earth.points;
   if(earth.spatialView?.active||earth.renderer.getContext().isContextLost()||earth.selected||!row.isConnected||!points?.userData.projection||!earth.cinematicMaterial.map.image?.complete)return;
   const index=points.userData.events.findIndex(e=>e.id===row.dataset.event);
   if(index<0)return;
   const event=points.userData.events[index];
   const bounds=row.getBoundingClientRect(),host=earth.container.getBoundingClientRect();
   shown={row,points,index,event,position:new THREE.Vector3(),rowY:bounds.top-host.top+bounds.height/2};
   const tint=eventColor(event,markerMode(earth));
   for(const el of [card,pin])el.style.setProperty('--tone',tint);
   card.querySelector('strong').textContent=event.place||event.id;
   card.querySelector('small').textContent=new Date(event.time).toISOString().slice(0,16).replace('T',' ')+' UTC';
   draw??=locator(earth,card.querySelector('canvas'));
   draw(event);card.hidden=false;layout();
  },140);
 }
 const match=node=>node?.closest?.('.event-row');
 list.addEventListener('pointerover',e=>{if(e.pointerType!=='touch'){hovered=match(e.target);preview();}});
 list.addEventListener('pointerout',e=>{if(e.pointerType!=='touch'){hovered=match(e.relatedTarget);preview();}});
 list.addEventListener('focusin',e=>{hovered=null;focused=match(e.target);preview();});
 list.addEventListener('focusout',e=>{focused=match(e.relatedTarget);preview();});
 list.addEventListener('click',hide);
 list.parentElement.addEventListener('scroll',hide,{passive:true});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
 setupGlobePreview(earth,hide);
 earth.updateEventPreview=layout;
}


// Resolve once after the pointer settles. A held touch previews the same
// record as a tap, while leaving the current camera and time untouched.
function setupGlobePreview(earth,hideRow){
 const canvas=earth.renderer.domElement;
 const card=document.createElement('div'),pin=document.createElement('i');
 card.className='globe-readout';pin.className='globe-readout-pin';
 card.hidden=pin.hidden=true;
 card.setAttribute('aria-hidden','true');
 card.innerHTML='<b></b><span></span><strong></strong><small></small>';
 earth.container.append(pin,card);
 let pending,shown,timer;
 function clear(){
   clearTimeout(timer);pending=shown=null;
   card.hidden=pin.hidden=true;
   canvas.classList.remove('over-event');
 }
 function eligible(){
   return earth.points?.visible&&earth.points.userData.projection&&earth.eventGroup.visible&&
     !earth.onSurfacePick&&!earth.xray&&!earth.scientific&&!earth.spatialView?.active&&
     !earth.watchInspection&&!earth.selected&&!earth.resolvedWatch&&!earth.targetCamera&&
     !earth.geodesy?.group.visible&&!earth.controls.autoRotate&&!earth.flight?.moving&&
     !earth.onRecordingFrame&&!document.hidden;
 }
 function show(){
   const p=pending;pending=null;
   if(!p||!eligible()||document.querySelector('dialog[open]'))return;
   const rect=canvas.getBoundingClientRect();
   const hit=earth.nearestEarthquake(p,rect);
   if(earth.nearestVolcano(p,hit?.distance))return;
   const selection=hit??earth.surfaceMarkers.pickRing(p,rect);
   if(!selection)return;
   const {event}=selection,points=earth.points;
   const i=points.userData.events.indexOf(event);
   if(i<0)return;
   const projected=new THREE.Vector3().fromBufferAttribute(points.geometry.attributes.position,i).project(earth.camera);
   const x=(1+projected.x)*rect.width/2,y=(1-projected.y)*rect.height/2;
   hideRow();
   shown=p;
   const color=eventColor(event,markerMode(earth));
   for(const node of [card,pin])node.style.setProperty('--tone',color);
   card.querySelector('b').textContent='M'+event.mag.toFixed(1);
   card.querySelector('span').textContent=event.depth.toFixed(1)+' km deep';
   card.querySelector('strong').textContent=event.place||event.id;
   card.querySelector('small').textContent=(event.type==='earthquake'?'':(event.type||'Unclassified')+' · ')+new Date(event.time).toISOString().slice(0,16).replace('T',' ')+' UTC';
   card.hidden=pin.hidden=false;
   pin.style.transform='translate('+(x-14)+'px,'+(y-14)+'px)';
   const {left,right,top,bottom}=earth.labelBounds;
   const w=card.offsetWidth,h=card.offsetHeight;
   const gap=p.pointerType==='touch'?62:36;
   const minY=Math.min(y,p.clientY-rect.top),maxY=Math.max(y,p.clientY-rect.top);
   const above=minY-gap-h;
   const row=above>=top||above-top>bottom-maxY-gap-h?above:maxY+gap;
   const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
   const px=clamp(x-w/2,Math.max(6,left+4),Math.min(rect.width-w-6,right-w-4));
   const py=clamp(row,Math.max(4,top+4),Math.min(rect.height-h-4,bottom-h-4));
   card.style.transform='translate('+Math.round(px)+'px,'+Math.round(py)+'px)';
   if(p.pointerType==='touch')earth.cancelGlobePick();
   else canvas.classList.add('over-event');
 }
 canvas.addEventListener('pointerdown',p=>{
   clear();
   if(p.isPrimary&&p.pointerType==='touch'&&eligible()){
     pending=p;timer=setTimeout(show,420);
   }
 });
 canvas.addEventListener('pointermove',p=>{
   const last=shown??pending;
   if(last&&last.pointerId===p.pointerId&&Math.hypot(last.clientX-p.clientX,last.clientY-p.clientY)<=5)return;
   clear();
   if(!p.buttons&&p.pointerType!=='touch'&&eligible()){pending=p;timer=setTimeout(show,125);}
 });
 canvas.addEventListener('pointerup',p=>{
   if(shown?.pointerId===p.pointerId&&p.pointerType==='touch')timer=setTimeout(clear,2800);
   else clear();
 });
 canvas.addEventListener('pointerleave',p=>{if(p.pointerType!=='touch')clear();});
 canvas.addEventListener('pointercancel',clear);
 canvas.addEventListener('contextmenu',e=>{if(shown?.pointerType==='touch'||pending?.pointerType==='touch')e.preventDefault();});
 earth.controls.addEventListener('change',clear);
 document.addEventListener('keydown',clear);
 document.addEventListener('visibilitychange',clear);
 window.addEventListener('blur',clear);
 window.addEventListener('resize',clear);
 earth.clearGlobePreview=clear;
}
