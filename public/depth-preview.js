import * as THREE from 'three';
import {eventDestinations} from './surface-markers.js';
import {previewTerrain} from './terrain-profile.js';
import {terrainMesh,terrainWalls} from './terrain-mesh.js';
import {slabOptions,slabSurface} from './terrain-slab.js';
import {localSlabMesh} from './terrain-slab-geometry.js';

// Render a single orthographic view in the live globe's WebGL context.
// The retained bitmap costs no draw calls while the globe is orbiting.
function draw(earth,canvas,event,plan,slab){
 const {width,steps,stride,heights,bottom}=plan,mid=steps/2;
 const scene=new THREE.Scene(),renderer=earth.renderer;
 const w=canvas.width,h=canvas.height;
 const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,width*6);
 const {terrain,positions}=terrainMesh(plan,heights);
 const gain=earth.scientific?1:5;
 for(let i=0;i<heights.length;i++)positions.setY(i,heights[i]*gain/1000);
 terrain.computeVertexNormals();
 terrain.setDrawRange(0,mid*steps*6);
 scene.add(new THREE.Mesh(terrain,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));
 const sun=new THREE.DirectionalLight(0xfff7df,3.4);
 sun.position.set(-1,.62,-.45);
 scene.add(sun,new THREE.AmbientLight(0x92caff,1.08));
 const walls=terrainWalls(scene,plan,bottom,positions);
 walls.front(mid*stride,1,steps);walls.back(0,1,steps);
 walls.west(0,stride,mid);walls.east(steps,stride,mid);
 if(slab){
   const mesh=slabSurface(slab,width,bottom,bottom>300?50:bottom>120?20:10);
   mesh.material.uniforms.cut.value=0;
   scene.add(mesh);
 }
 const height=heights[mid*stride+mid]*gain/1000;
 const origin=new THREE.Vector3(0,-event.depth,0),surface=new THREE.Vector3(0,height,0);
 // Frame the cut, including the raised top, without stretching the depth axis.
 camera.position.set(.31,.32,1).multiplyScalar(width*2);
 camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const bounds=new THREE.Box3();
 const top=heights.reduce((a,b)=>Math.max(a,b),0)*gain/1000;
 for(const x of [-width/2,width/2])for(const z of [-width/2,0])for(const y of [-bottom,top])
   bounds.expandByPoint(new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse));
 const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
 const half=Math.max(size.y*.55,size.x*.53*h/w);
 camera.left=center.x-half*w/h;camera.right=center.x+half*w/h;
 camera.bottom=center.y-half;camera.top=center.y+half;
 camera.updateProjectionMatrix();
 const target=new THREE.WebGLRenderTarget(w,h,{colorSpace:renderer.outputColorSpace,internalFormat:'RGBA8'});
 target.isXRRenderTarget=true;
 const prev=renderer.getRenderTarget(),bytes=new Uint8Array(w*h*4);
 try{
   renderer.setRenderTarget(target);renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,w,h,bytes);
 }finally{
   renderer.setRenderTarget(prev);target.dispose();
   scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
 }
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
 for(let y=0;y<h;y++)image.data.set(bytes.subarray((h-y-1)*4*w,(h-y)*4*w),y*4*w);
 ctx.putImageData(image,0,0);
 function project(p){
   const v=p.clone().project(camera);
   return [(1+v.x)*w/2,(1-v.y)*h/2];
 }
 const [x,y]=project(origin),[u,v]=project(surface);
 ctx.save();
 ctx.lineCap='round';ctx.shadowBlur=11;ctx.shadowColor='#ff7c31';
 ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(x,y);ctx.lineWidth=6;ctx.strokeStyle='#ff752c';ctx.stroke();
 ctx.lineWidth=2;ctx.strokeStyle='#ffefb2';ctx.stroke();
 const glow=ctx.createRadialGradient(x,y,1,x,y,46);
 glow.addColorStop(0,'#fff7be');glow.addColorStop(.23,'#ff9732');glow.addColorStop(.55,'#ff542582');glow.addColorStop(1,'#ff482000');
 ctx.fillStyle=glow;ctx.fillRect(x-46,y-46,92,92);
 for(const r of [7,15,26]){
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.strokeStyle=r===26?'#ff894b':'#fff8d9';ctx.stroke();
 }
 ctx.restore();
}

export function setupDepthPreview(earth,selectEvent,open){
 const card=document.createElement('section');
 card.className='depth-preview';card.hidden=true;
 card.innerHTML='<button class="depth-open"><canvas width="612" height="292" aria-hidden="true"></canvas><span>Deepest quake</span><b></b><i>3D ↗</i><em></em><small></small></button><button class="depth-locate"><strong></strong><span>Locate ↗</span></button>';
 const list=document.querySelector('#event-list'),rows=document.querySelector('#event-rows');
 const canvas=card.querySelector('canvas'),button=card.querySelector('.depth-open'),locate=card.querySelector('.depth-locate');
 const compact=matchMedia('(max-width:1024px), (max-height:899px)');
 let current,visible=false,timer,last='',slabId=null,version=0,cutoff;
 function arrange(){
   if(compact.matches)list.insertBefore(card,rows);
   else list.after(card);
 }
 arrange();compact.addEventListener('change',arrange);
 button.onclick=()=>{if(current)open(current,slabId);};
 locate.onclick=()=>{if(current)selectEvent(current);};
 function schedule(){
   clearTimeout(timer);
   if(!visible||!current||document.hidden||earth.spatialView?.active)return;
   timer=setTimeout(paint,120);
 }
 new IntersectionObserver(entries=>{
   visible=entries.at(-1).isIntersecting;
   schedule();
 }).observe(card);
 document.addEventListener('visibilitychange',schedule);
 const source=earth.slabSurfaces;
 async function paint(){
   if(!visible||!current||earth.spatialView?.active||last===card.dataset.key)return;
   const id=++version,event=current;
   const stale=()=>id!==version||!visible||earth.spatialView?.active;
   const note=card.querySelector('small');
   try{
     if(!earth.relief.grid){
       if(navigator.connection?.saveData)return;
       await earth.relief.load();
     }
     if(stale()||!(Date.parse(earth.relief.metadata.receivedAt)<=cutoff))return;
     const plan=previewTerrain(event,earth.relief.grid);
     const label=earth.scientific?'ETOPO':'ETOPO 5×';
     const show=slab=>{
       draw(earth,canvas,event,plan,slab);
       card.classList.add('drawn');
       note.textContent=label+(slab?' · Slab2':'')+' · depth 1×';
     };
     show(null);
     if(!source||navigator.connection?.saveData||!crypto.subtle)return;
     const meta=await source.manifest();
     if(stale()||!(Date.parse(meta.source.receivedAt)<=cutoff))return;
     const option=slabOptions(meta,event,plan.width)[0];
     if(!option?.bounds.central)return;
     const {r,bounds}=option;
     const cells=await source.readGrid(r);
     if(stale())return;
     const slab=localSlabMesh(r,cells,bounds,plan,plan.bottom);
     if(slab.indices.some(i=>slab.positions[3*i+2]<=0)){
       show(slab);slabId=r.id;
       button.title+=' · USGS Slab2 model · '+r.name;
     }
   }catch{
     if(!stale()){
       if(!card.classList.contains('drawn'))note.textContent='Terrain preview unavailable';
     }
   }finally{
     if(!stale())last=card.dataset.key;
   }
 }
 earth.depthPreview=(events,state)=>{
   cutoff=state.asOf;
   const e=state.future?null:eventDestinations(events).deepest;
   current=e&&e.depth>300?e:null;
   card.hidden=!current;
   const key=current?JSON.stringify([e.id,e.lat,e.lon,e.depth,e.mag,e.place,e.time,earth.scientific,state.live?'live':state.asOf]):'';
   if(card.dataset.key===key)return;
   version++;last='';card.dataset.key=key;
   card.classList.remove('drawn');slabId=null;
   clearTimeout(timer);
   if(!current)return;
   const label='M'+e.mag.toFixed(1)+' · '+e.place;
   locate.querySelector('strong').textContent=label;
   button.querySelector('em').textContent=label;
   locate.title=label+' · '+new Date(e.time).toISOString();
   locate.setAttribute('aria-label','Locate '+label+' on Earth');
   button.querySelector('b').textContent=e.depth.toFixed(1)+' km';
   button.querySelector('small').textContent='Open terrain';
   button.title='Open 3D terrain · '+label+' · '+e.depth.toFixed(1)+' km deep';
   button.setAttribute('aria-label',button.title);
   schedule();
 };
}
