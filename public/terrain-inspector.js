import * as THREE from 'three';
import {OrbitControls} from '/vendor/OrbitControls.js';
import {regionalManifest,loadTiles} from './regional-grid.js';
import {terrainPlan,fillTerrain,terrainObservations} from './terrain-profile.js';
import {eventColor,eventKeys} from './event-colors.js';

const html=`
 <header><div><small>LOCAL TERRAIN · ETOPO 2022</small><h2 id="terrain-title"></h2></div>
 <button class="icon-btn" aria-label="Close local terrain" autofocus>×</button></header>
 <div class="terrain-controls">
   <button class="secondary" data-cut aria-pressed="true">Cutaway</button>
   <label>Terrain <select aria-label="Terrain height"><option value="1">1× true</option><option value="5">5× raised</option><option value="10">10× raised</option></select></label>
   <button class="secondary" data-near aria-pressed="true">Nearby</button>
   <button class="secondary" data-home>Reset</button>
 </div>
 <div class="terrain-view">
   <div class="terrain-summary"></div>
   <div class="terrain-loading" role="status"></div>
   <div class="terrain-source"><b></b><span></span></div>
   <span class="terrain-north">N</span>
   <div class="terrain-scale"></div>
   <div class="terrain-help">Drag to rotate · pinch or scroll to zoom</div>
 </div>
 <footer>
 <div class="terrain-slice">
   <button class="secondary" data-sweep disabled>Sweep</button>
   <input type="range" min="1" aria-label="Cut face from north to south" disabled>
   <output></output>
 </div>
 <div class="terrain-count"></div>
 <div class="terrain-key" hidden></div>
 <div class="terrain-note"></div>
 <details><summary>Source and display limits</summary><p></p></details></footer>`;

export function openTerrain(earth,event,events,cutoff){
 const dialog=document.createElement('dialog');
 dialog.id='terrain-inspector';dialog.setAttribute('aria-labelledby','terrain-title');
 dialog.innerHTML=html;document.body.append(dialog);
 const find=s=>dialog.querySelector(s),view=find('.terrain-view'),status=find('.terrain-loading');
 find('h2').textContent=event.place||event.id;
 find('.terrain-source b').textContent='M'+event.mag.toFixed(1)+' · '+event.depth.toFixed(1)+' km';
 find('.terrain-source span').textContent='Catalog depth';
 find('.terrain-summary').textContent=new Date(event.time).toISOString().slice(0,19).replace('T',' ')+' UTC';
 status.textContent='Building local terrain…';
 find('header button').onclick=()=>dialog.close();
 const controller=new AbortController(),{signal}=controller;
 let dispose;
 dialog.addEventListener('close',()=>{
   controller.abort();dispose?.();dialog.remove();
   earth.needsFrame=true;
 },{once:true});
 dialog.showModal();
 for(const control of dialog.querySelectorAll('.terrain-controls :is(button,select)'))control.disabled=true;
 const plan=terrainPlan(event),heights=new Int16Array(plan.stride**2);
 const nearby=terrainObservations(plan,event,events,cutoff);
 async function build(){
   const regional=earth.relief.regional;
   const manifest=regional.manifest??await regionalManifest(signal);
   const ids=[...plan.tiles.keys()];
   for(let i=0;i<ids.length;i+=2){
     const pair=ids.slice(i,i+2),cache=new Map();
     for(const id of pair)if(regional.cache.has(id))cache.set(id,regional.cache.get(id));
     await loadTiles(pair,manifest,cache,signal);
     for(const id of pair)fillTerrain(heights,plan.tiles.get(id),cache.get(id));
   }
   signal.throwIfAborted();
   const received=Date.parse(manifest.receivedAt)>cutoff?' This terrain reference was received after the displayed catalog cutoff.':'';
   find('details p').textContent=`NOAA ETOPO 2022 · 1′ cells, rounded to metres relative to EGM2008. Local azimuthal equidistant projection, ${plan.spacing.toFixed(2)} km between mesh vertices. The exposed surface includes seafloor. Zero is a shared visual reference. Catalog depth may use a different datum. The block sides show depth only. Nearby points follow the active filters at ${new Date(cutoff).toISOString()}.${received}`;
   dispose=drawBlock({view,find,event,nearby,heights,plan,scientific:earth.scientific,reduced:earth.reduced});
   for(const control of dialog.querySelectorAll('.terrain-controls :is(button,select)'))control.disabled=false;
   status.hidden=true;
 }
 build().catch(error=>{
   if(signal.aborted)return;
   controller.abort();
   status.textContent='Local terrain unavailable. '+error.message+'. The global view is still available.';
 });
}

function drawBlock({view,find,event,nearby,heights,plan,scientific,reduced}){
 const {steps,stride,width,spacing}=plan,mid=steps/2,half=width/2;
 const deepest=heights.reduce((min,h)=>Math.min(min,h),0);
 const bottom=Math.max(width*.22,event.depth+width*.09,-deepest*.01+width*.025);
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
 const canvas=renderer.domElement;
 canvas.tabIndex=0;
 canvas.setAttribute('aria-label','3D terrain. Drag or use the arrow keys to rotate. Pinch, scroll or use plus and minus to zoom. Home resets.');
 view.prepend(canvas);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,width*12);
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;controls.minZoom=.7;controls.maxZoom=5;
 controls.minPolarAngle=.06;controls.maxPolarAngle=Math.PI*.495;
 controls.target.y=-bottom*.33;
 function home(){
   camera.position.set(width*.63,width*.82,width*1.75).add(controls.target);
   camera.zoom=1;camera.updateProjectionMatrix();controls.update();
 }
 home();
 const light=new THREE.DirectionalLight(0xffefd6,2.75);
 light.position.set(-1,.82,-.64);
 scene.add(light,new THREE.HemisphereLight(0xbbddff,0x7684a4,1.45));
 const terrain=new THREE.BufferGeometry(),positions=new THREE.BufferAttribute(new Float32Array(heights.length*3),3);
 const colors=new THREE.BufferAttribute(new Float32Array(heights.length*3),3),indices=[];
 const stops=[[-11000,0x071729],[-4800,0x13466a],[-1500,0x167b9b],[-1,0x50d9db],[0,0x358771],[800,0x8eb88c],[2300,0xd8ac74],[4400,0xab8779],[6000,0xe3eaff],[8900,0xffffff]].map(([h,c])=>[h,new THREE.Color(c)]);
 const tint=new THREE.Color();
 for(let i=0;i<heights.length;i++){
   const h=heights[i],row=Math.floor(i/stride),col=i%stride;
   const upper=stops.findIndex(([limit])=>limit>=h);
   if(upper<=0)tint.copy(stops[upper<0?stops.length-1:0][1]);
   else{
     const [a,ca]=stops[upper-1],[b,cb]=stops[upper];
     tint.copy(ca).lerp(cb,(h-a)/(b-a));
   }
   colors.setXYZ(i,tint.r,tint.g,tint.b);
   positions.setXYZ(i,(col-mid)*spacing,h/1000,(row-mid)*spacing);
   if(col<steps&&row<steps)indices.push(i,i+stride,i+1,i+1,i+stride,i+stride+1);
 }
 terrain.setIndex(indices);terrain.setAttribute('position',positions);terrain.setAttribute('color',colors);
 const top=new THREE.Mesh(terrain,scientific?new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}):
   new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93,side:THREE.DoubleSide}));
 scene.add(top);
 const sides=new THREE.Group();scene.add(sides);
 const wallMaterial=new THREE.ShaderMaterial({
   side:THREE.DoubleSide,uniforms:{base:{value:bottom},stepKm:{value:bottom>250?100:bottom>100?50:20}},
   vertexShader:`varying float depth;void main(){depth=-position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying float depth;uniform float base,stepKm;
   void main(){
     float f=clamp(depth/base,0.,1.);
     vec3 color=mix(vec3(.08,.23,.33),vec3(.085,.07,.18),f);
     float dist=abs(fract(depth/stepKm+.5)-.5)*stepKm;
     float grid=1.-smoothstep(0.,max(.01,fwidth(depth)*1.2),dist);
     color+=grid*vec3(.08,.16,.20);
     gl_FragColor=vec4(color,1.);
   }`
 });
 const edgeMaterial=new THREE.LineBasicMaterial({color:0x70cbe9,transparent:true,opacity:.7});
 function wall(){
   const geometry=new THREE.BufferGeometry(),outline=new THREE.BufferGeometry(),indices=[];
   const vertices=new THREE.BufferAttribute(new Float32Array(stride*6),3);
   const border=new THREE.BufferAttribute(new Float32Array((stride+3)*3),3);
   for(let k=2;k<stride*2;k+=2)indices.push(k-2,k-1,k,k,k-1,k+1);
   geometry.setAttribute('position',vertices);geometry.setIndex(indices);
   outline.setAttribute('position',border);
   sides.add(new THREE.Mesh(geometry,wallMaterial));
   sides.add(new THREE.Line(outline,edgeMaterial));
   return (start,step,end)=>{
     for(let j=0;j<=end;j++){
       const i=start+j*step;
       vertices.copyAt(j*2,positions,i);
       vertices.setXYZ(j*2+1,positions.getX(i),-bottom,positions.getZ(i));
       border.copyAt(j,positions,i);
     }
     border.copyAt(end+1,vertices,end*2+1);
     border.copyAt(end+2,vertices,1);
     border.copyAt(end+3,vertices,0);
     vertices.needsUpdate=border.needsUpdate=true;
     geometry.setDrawRange(0,end*6);outline.setDrawRange(0,end+4);
     geometry.computeBoundingSphere();outline.computeBoundingSphere();
   };
 }
 const back=wall(),front=wall(),west=wall(),east=wall();
 const dot=document.createElement('canvas');
 dot.width=dot.height=48;
 const ctx=dot.getContext('2d'),gradient=ctx.createRadialGradient(24,24,0,24,24,24);
 gradient.addColorStop(0,'white');gradient.addColorStop(.55,'white');
 gradient.addColorStop(.69,'#001426');gradient.addColorStop(1,'#00142600');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,48,48);
 const sprite=new THREE.CanvasTexture(dot);
 const clouds=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({
   map:sprite,vertexColors:true,transparent:true,size:8,sizeAttenuation:false,depthTest:false,depthWrite:false
 }));
 const key=find('.terrain-key');
 for(const [color,band] of eventKeys.depth){
   const item=document.createElement('span');
   item.style.color=color;item.textContent='● '+band.slice(band.indexOf(' ')+1);key.append(item);
 }
 clouds.renderOrder=2;scene.add(clouds);
 const source=new THREE.Vector3(0,-event.depth,0);
 const marker=new THREE.Mesh(new THREE.SphereGeometry(width*.011,24,16),new THREE.MeshBasicMaterial({color:0xff9354,depthTest:false}));
 marker.material.transparent=true;marker.renderOrder=5;marker.position.copy(source);scene.add(marker);
 const halo=new THREE.Mesh(new THREE.RingGeometry(width*.017,width*.020,48),new THREE.MeshBasicMaterial({color:0xffcd8e,side:THREE.DoubleSide,depthTest:false,transparent:true}));
 halo.position.copy(source);halo.renderOrder=6;scene.add(halo);
 const stem=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:0xffdc9a,dashSize:width*.012,gapSize:width*.006,transparent:true,depthTest:false}));
 stem.renderOrder=4;scene.add(stem);
 const cut=find('[data-cut]'),neighbors=find('[data-near]'),scale=find('select');
 const slider=find('.terrain-slice input'),distance=find('.terrain-slice output'),sweep=find('[data-sweep]');
 slider.max=steps;slider.value=mid;slider.disabled=false;
 sweep.hidden=reduced;sweep.disabled=false;
 const label=find('.terrain-source'),north=find('.terrain-north'),bar=find('.terrain-scale');
 function render(){
   const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
   halo.quaternion.copy(camera.quaternion);
   renderer.render(scene,camera);
   const p=source.clone().project(camera);
   const offscreen=Math.abs(p.y)>1;
   label.classList.toggle('outside',offscreen);
   label.querySelector('span').textContent=offscreen?'Off screen · use Reset':'Catalog depth';
   label.style.left=(1+p.x)*50+'%';label.style.top=Math.max(8,Math.min(h-85,(1-p.y)*h/2))+'px';
   const theta=controls.getAzimuthalAngle();
   north.style.transform='rotate('+Math.atan2(Math.sin(theta),Math.cos(theta)*Math.cos(controls.getPolarAngle()))+'rad)';
   const pixels=w*camera.zoom/(camera.right-camera.left);
   const km=[500,200,100,50,20,10,5].find(n=>n*pixels<Math.min(120,w*.29))??5;
   bar.style.width=km*pixels+'px';bar.textContent=km+' km';
 }
 function resize(){
   const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
   renderer.setSize(w,h,false);
   const size=Math.max(width*.43+bottom*.35,width*.73*h/w);
   camera.left=-size*w/h;camera.right=-camera.left;camera.top=size;camera.bottom=-size;
   camera.updateProjectionMatrix();render();
 }
 const surface=heights[mid*stride+mid]/1000;
 // Keep a single point buffer sorted north to south. Moving the cut changes
 // only the draw ranges and the walls, never the terrain normals or catalog.
 const points=nearby.filter(p=>p.row.depth<=bottom).sort((a,b)=>a.z-b.z);
 clouds.geometry.setFromPoints(points.map(p=>new THREE.Vector3(p.x,-p.row.depth,p.z)));
 const rgb=points.flatMap(p=>new THREE.Color(eventColor(p.row,'depth')).toArray());
 clouds.geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
 function slice(){
   const rows=slider.valueAsNumber,z=(rows-mid)*spacing;
   const position=rows===steps?'Full surface':rows===mid?'Epicenter':Math.round(Math.abs(z))+' km '+(z<0?'north':'south');
   distance.textContent=position;
   slider.setAttribute('aria-valuetext',position);
   cut.setAttribute('aria-pressed',String(rows!==steps));
   terrain.setDrawRange(0,rows*steps*6);
   front(rows*stride,1,steps);west(0,stride,rows);east(steps,stride,rows);
   let count=0;
   while(count<points.length&&points[count].z<=z+1e-7)count++;
   clouds.geometry.setDrawRange(0,count);
   clouds.visible=neighbors.getAttribute('aria-pressed')==='true'&&count>0;
   key.hidden=!clouds.visible;
   find('.terrain-note').textContent=(rows<mid?'Selected event outside cut. ':'')+
     `Depth grid every ${wallMaterial.uniforms.stepKm.value} km. `+
     (neighbors.getAttribute('aria-pressed')==='true'?`${count} of ${nearby.length} nearby earthquakes shown through terrain. `:'')+
     'Depths stay at 1×.';
   stem.visible=rows>=mid;
   render();
 }
 function rebuild(){
   const gain=Number(scale.value);
   for(let i=0;i<heights.length;i++)positions.setY(i,heights[i]*gain/1000);
   positions.needsUpdate=true;terrain.computeVertexNormals();terrain.computeBoundingSphere();
   back(0,1,steps);
   stem.geometry.dispose();stem.geometry=new THREE.BufferGeometry().setFromPoints([source,new THREE.Vector3(0,surface*gain,0)]);
   stem.computeLineDistances();
   find('.terrain-count').textContent=`${width} km across · ${Math.round(surface*1000).toLocaleString()} m surface · ${gain===1?'True scale':gain+'× terrain only'}`;
   slice();
 }
 let frame=0;
 function stop(paused=false){
   cancelAnimationFrame(frame);frame=0;sweep.textContent=paused?'Resume':'Sweep';
 }
 sweep.onclick=()=>{
   if(frame)return stop(true);
   const start=performance.now(),first=sweep.textContent==='Resume'?slider.valueAsNumber:1;
   sweep.textContent='Pause';
   function tick(now){
     const row=Math.min(steps,first+Math.floor(Math.max(0,now-start)/45));
     if(row!==slider.valueAsNumber){slider.value=row;slice();}
     if(row===steps)stop();
     else frame=requestAnimationFrame(tick);
   }
   frame=requestAnimationFrame(tick);
 };
 slider.oninput=()=>{stop();slice();};
 cut.onclick=()=>{stop();slider.value=slider.valueAsNumber===steps?mid:steps;slice();};
 neighbors.onclick=()=>{
   neighbors.setAttribute('aria-pressed',String(neighbors.getAttribute('aria-pressed')!=='true'));slice();
 };
 scale.onchange=rebuild;
 find('[data-home]').onclick=()=>{stop();slider.value=mid;scale.value=1;home();rebuild();};
 canvas.onkeydown=e=>{
   if(e.key==='Home'){e.preventDefault();home();render();return;}
   if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','=','-'].includes(e.key))return;
   e.preventDefault();
   const spherical=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
   if(e.key==='ArrowUp')spherical.phi-=.14;
   if(e.key==='ArrowDown')spherical.phi+=.14;
   if(e.key==='ArrowLeft')spherical.theta-=.14;
   if(e.key==='ArrowRight')spherical.theta+=.14;
   if(e.key.length===1)camera.zoom=THREE.MathUtils.clamp(camera.zoom*(e.key==='-'?.85:1/.85),controls.minZoom,controls.maxZoom);
   camera.position.setFromSpherical(spherical).add(controls.target);
   camera.updateProjectionMatrix();controls.update();render();
 };
 controls.addEventListener('change',render);
 const observer=new ResizeObserver(resize);observer.observe(view);
 rebuild();resize();
 return ()=>{
   stop();observer.disconnect();controls.dispose();
   scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
   sprite.dispose();renderer.dispose();renderer.forceContextLoss();
 };
}
