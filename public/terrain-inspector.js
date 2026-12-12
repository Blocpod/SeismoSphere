import * as THREE from 'three';
import {terrainSlab} from './terrain-slab.js';
import {terrainLight} from './terrain-light.js';
import {clusterMeans,clusterMaterial,clusterPlot} from './swarm-view.js';
import {resizeDisplay,presentDisplay} from './webgl-display.js';
import {OrbitControls} from '/vendor/OrbitControls.js';
import {regionalManifest,loadTiles} from './regional-grid.js';
import {terrainPlan,fillTerrain,terrainObservations,terrainSequence,terrainFloor,terrainCutRow} from './terrain-profile.js';
import {faultSummary} from './fault-surface.js';
import {terrainMesh,terrainWalls} from './terrain-mesh.js';
import {crustControls} from './terrain-crust.js';
import {eventColor,eventKeys} from './event-colors.js';
import {loadOriginErrors,originAxes} from './origin-errors.js';

const html=`
 <header><div><small>LOCAL TERRAIN · ETOPO 2022</small><h2 id="terrain-title"></h2></div>
 <button class="icon-btn" aria-label="Close local terrain" autofocus>×</button></header>
 <div class="terrain-controls">
   <button class="secondary" data-cut aria-pressed="true">Cutaway</button>
   <label>Terrain <select aria-label="Terrain height"><option value="1">1× true</option><option value="5">5× raised</option><option value="10">10× raised</option></select></label>
   <button class="secondary" data-near aria-pressed="true">Nearby</button>
   <button class="secondary" data-crust aria-pressed="false" title="Show CRUST1.0 layers on the cut faces">Crust</button>
   <button class="secondary" data-slab aria-pressed="false" aria-controls="local-slab" title="Compare the USGS Slab2 model" hidden>Slab2</button>
   <button class="secondary" data-home>Reset</button>
 </div>
 <div class="terrain-view">
   <div class="terrain-summary"></div>
   <div class="terrain-picked" role="status" hidden></div>
   <div class="terrain-loading" role="status"></div>
   <div class="terrain-source"><b></b><span></span></div>
   <span class="terrain-north">N</span>
   <button class="terrain-sun" type="button" data-light aria-label="Terrain lighting" title="Terrain lighting" aria-controls="terrain-light" aria-expanded="false" hidden>
    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
     <circle cx="12" cy="12" r="5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>
    </svg>
   </button>
   <div class="terrain-scale"></div>
   <div class="terrain-help">Drag to rotate · pinch or scroll to zoom</div>
   <select class="terrain-picker" aria-label="Inspect a nearby earthquake" hidden></select>
 </div>
 <footer>
 <section class="terrain-light" id="terrain-light" aria-label="Illustrative terrain lighting" hidden>
  <strong>Studio light</strong>
  <label>Azimuth<input data-bearing type="range" min="0" max="359" aria-label="Light azimuth clockwise from north"><output></output></label>
  <label>Altitude<input data-angle type="range" min="4" max="85" aria-label="Light angle above horizon"><output></output></label>
  <button type="button" class="secondary" data-orbit-light aria-pressed="false">Orbit</button>
 </section>
 <section class="origin-panel" hidden>
   <div><button class="secondary" data-origin disabled>Location errors</button>
   <button class="secondary" data-origin-zoom hidden>Zoom to source</button>
   <span role="status"></span></div>
   <div class="origin-axes" hidden><b>Semi-axes</b><span></span><span></span><span></span></div>
   <details hidden><summary>USGS source and limits</summary><p></p><a>Download origin data ↗</a></details>
 </section>
 <div class="terrain-slice">
   <button class="secondary" data-sweep disabled>Sweep</button>
   <input type="range" min="1" aria-label="Cut face from north to south" disabled>
   <output></output>
 </div>
 <section class="local-slab" id="local-slab" hidden>
   <select aria-label="Local Slab2 model" hidden></select>
   <button class="secondary" data-slab-bounds aria-pressed="false" hidden>±1 SD</button>
   <div><output role="status"></output><small></small></div>
 </section>
 <div class="terrain-sequence" hidden>
  <button class="secondary" data-play>Replay</button>
  <input type="range" min="0" aria-label="Nearby earthquake time">
  <button class="secondary" data-all>All</button>
  <output></output>
 </div>
 <div class="crust-state" role="status"></div>
 <section class="crust-probe" hidden>
   <label>Probe <input type="range" aria-label="Probe the cut face from west to east"></label>
   <output></output>
   <details><summary></summary>
     <ul></ul>
     <p>The dashed probe samples the moving cut face. Tap the terrain to move both sliders. The orange line marks the crust–mantle boundary (Moho). Depths are relative to sea level, with negative values above it. The column includes layers outside the block.</p>
     <a href="https://igppweb.ucsd.edu/~gabi/crust1.html" target="_blank" rel="noreferrer">Laske, Ma, Masters and Pasyanos (2013) · CRUST1.0 ↗</a>
   </details>
 </section>
 <div class="terrain-count"></div>
 <div class="terrain-key" hidden></div>
 <div class="terrain-note"></div>
 <details><summary>Source and display limits</summary><p></p></details></footer>`;

export function openTerrain(earth,event,events,cutoff,context){
 const dialog=document.createElement('dialog');
 dialog.id='terrain-inspector';dialog.setAttribute('aria-labelledby','terrain-title');
 dialog.innerHTML=html;document.body.append(dialog);
 const find=s=>dialog.querySelector(s),view=find('.terrain-view'),status=find('.terrain-loading');
 find('h2').textContent=event.place||event.id;
 if(context?.swarm||context?.overlap||context?.activity){
   const {provider,events,swarm,maxMagnitude}=context.swarm??context.overlap??context.activity;
   dialog.classList.add('swarm-terrain');
   if(context.activity){
     dialog.classList.add('activity-terrain');
     view.insertAdjacentHTML('beforebegin','<div class="activity-legend"><button type="button" class="secondary" data-period-color aria-pressed="true" aria-label="Color earthquakes by time window">By time</button></div>');
     find('.activity-legend').append(find('.terrain-key'));
   }
   find('small').textContent=(context.activity?'ACTIVITY · ':swarm?'3D CLUSTER · ':'3D REPLAY · ')+provider+' · '+new Date(cutoff).toISOString().slice(0,16).replace('T',' ')+' UTC';
   find('.terrain-summary').textContent=events.length+' events · max M'+(swarm?.maxMagnitude??maxMagnitude).toFixed(1);
   find('[data-near]').textContent='Events';
   find('[data-near]').insertAdjacentHTML('afterend','<button class="secondary" data-focus>Focus</button>');
 }
 if(context?.pair){
   const {emsc,usgs,km}=context.pair;
   find('h2').textContent='Compare reported origins';
   const note=document.createElement('div');note.className='terrain-report';
   note.textContent='EMSC '+emsc.depth.toFixed(2)+' km · USGS '+usgs.depth.toFixed(2)+' km · '+km.toFixed(2)+' km apart horizontally';
   find('h2').after(note);
   find('[data-near]').hidden=true;
   find('[data-cut]').insertAdjacentHTML('afterend','<button class="secondary" data-pair-zoom>Zoom to pair</button>');
   find('.terrain-help').textContent='Drag to rotate · depths at 1×';
 }
 const fault=event.fault;
 if(fault){
   find('small').textContent='FAULT PROJECTION · GEM + ETOPO';
   find('.terrain-summary').textContent='White trace · gold to coral with depth';
   const stamp=document.createElement('div');stamp.className='terrain-report';
   stamp.textContent=`Model · ${faultSummary(fault)} · GEM #${event.traceNumber} · CC BY-SA 4.0`;
   find('h2').after(stamp);
 }else if(event.cluster){
   find('.terrain-help').textContent='Drag to rotate · size by magnitude';
 }else if(event.volcano){
   dialog.classList.add('volcano-terrain');
   view.after(find('.terrain-picked'));
   const stamp=document.createElement('div');
   stamp.className='terrain-report';stamp.textContent=event.summary+' · '+event.date;
   find('.terrain-summary').textContent='Earthquake cutoff · '+new Date(cutoff).toISOString().slice(0,16).replace('T',' ')+' UTC';
   find('h2').after(stamp);
 }else{
   find('.terrain-summary').textContent=new Date(event.time).toISOString().slice(0,19).replace('T',' ')+' UTC';
   find('.terrain-source b').textContent='M'+event.mag.toFixed(1)+' · '+event.depth.toFixed(1)+' km';
 }
 find('.terrain-source').hidden=true;
 status.textContent='Building local terrain…';
 find('header button').onclick=()=>dialog.close();
 const controller=new AbortController(),{signal}=controller;
 let dispose;
 dialog.addEventListener('close',()=>{
   controller.abort();dispose?.();dialog.remove();
   earth.terrainOpen=false;earth.needsFrame=true;
 },{once:true});
 dialog.showModal();earth.terrainOpen=true;
 for(const control of dialog.querySelectorAll('.terrain-controls :is(button,select)'))control.disabled=true;
 const plan=terrainPlan(event),heights=new Float32Array(plan.stride**2);
 const nearby=terrainObservations(plan,event,events,cutoff);
 async function build(){
   const regional=earth.relief.regional;
   const manifest=regional.manifest??await regionalManifest(signal);
   const ids=[...plan.tiles.keys()];
   for(let i=0;i<ids.length;i+=2){
     const pair=ids.slice(i,i+2),cache=new Map();
     for(const id of pair)if(regional.cache.has(id))cache.set(id,regional.cache.get(id));
     await loadTiles(pair,manifest,cache,signal);
     for(const id of pair)fillTerrain(heights,plan.tiles.get(id),cache.get(id),plan.interpolate);
   }
   signal.throwIfAborted();
   if(plan.interpolate)for(let i=0;i<heights.length;i++)heights[i]=Math.round(heights[i]);
   const received=Date.parse(manifest.receivedAt)>cutoff?' This terrain reference was received after the displayed catalog cutoff.':'';
   find('footer > details p').textContent=`NOAA ETOPO 2022 · 1′ cells${plan.interpolate?", bilinearly interpolated":""}, rounded to metres relative to EGM2008. Local azimuthal equidistant projection, ${plan.spacing.toFixed(2)} km between mesh vertices. The exposed surface includes seafloor. Zero is a shared visual reference. Catalog depth may use a different datum. Crust displays static one-degree CRUST1.0 averages. Each column stops at the visible terrain. Gaps above the model retain the depth grid. Terrain exaggeration moves only the top, so compare layers at 1×. ${(context?.overlap||context?.activity)?(context.overlap??context.activity).method+' Dots are sized by magnitude. The chart follows the cut. The dashed line connects the selection to zero depth. Catalog cutoff':event.cluster?'All cluster members from the retained 2° bin are included before list filters. Dots are sized by magnitude. A dashed line joins a selected origin to zero depth. The chart uses actual UTC spacing and follows the cut. Counts and means describe the whole window. Diamonds compare equal-duration halves, not a tracked rupture. Analysis cutoff':'Nearby points follow the active filters at'} ${new Date(cutoff).toISOString()}.${received}`;
   if(!earth.scientific)find('footer > details p').textContent+=' Studio light is illustrative. Azimuth runs clockwise from local north. Shadows approximate relief within the visible cut at the displayed terrain height, including exposed seafloor. Contours follow the original elevations at 100 m and 500 m intervals and fade where crowded.';
   if(event.volcano)find('footer > details p').textContent+=' Dots are sized by magnitude. Amber measures depth to zero. Cyan measures horizontal separation from the volcano at zero depth. These guides do not indicate a physical connection.';
   if(event.volcano)find('footer > details p').textContent+=' The triangle marks the source coordinates on the sampled terrain. The grid may smooth the summit. Replay adds earthquakes by catalog time within the cut. Equal time steps on screen can span different real intervals. The volcano report stays fixed. Nearby earthquakes do not establish a volcanic cause.';
   if(context?.pair)find('footer > details p').textContent+=' Amber and cyan mark the original EMSC and USGS locations in this local projection. The line compares reported positions. It does not represent a route or establish event identity.';
   if(fault)find('footer > details p').textContent+=' Projection adapted from GEM, Styron & Pagani (2020), 2021-06-24 revision, CC BY-SA 4.0. The white trace is assumed at datum. Each segment dips independently toward the indicated side between the preferred seismicity limits. Bends may leave gaps or overlaps. Distances use the full model, including hidden panels. Proximity cannot identify a causative fault.'+(fault.omitted?' Segments without a clear dip side omitted: '+fault.omitted+'.':'');
   if(earth.slabSurfaces&&!fault)find('footer > details p').textContent+=' Slab2 overlays the USGS regular depth model through terrain, with cut faces in gold. Surface color runs from turquoise to violet with increasing depth in this block. The diamond marks modeled depth at the selected location. Comparisons use vertical separation and one PDF standard deviation, not distance normal to the slab or physical thickness. Use ±1 SD to show both depth bounds in ice blue, clipped at the block floor. These surfaces show model uncertainty, not a confidence interval. Grid gaps stay open. Overturned supplements are separate in Slab surfaces. Model proximity does not establish a cause.';
   dispose=drawBlock({view,find,event,nearby,heights,plan,signal,context,cutoff,slabSource:earth.slabSurfaces,scientific:earth.scientific,reduced:earth.reduced});
   for(const control of dialog.querySelectorAll('.terrain-controls :is(button,select)'))control.disabled=false;
   status.hidden=true;
 }
 build().catch(error=>{
   if(signal.aborted)return;
   controller.abort();
   status.textContent='Local terrain unavailable. '+error.message+'. The global view is still available.';
 });
}

function drawProjection(scene,renderer,fault,step){
 renderer.localClippingEnabled=true;
 const plane=new THREE.Plane(new THREE.Vector3(0,0,-1),0);
 const style={transparent:true,depthWrite:false,depthTest:false,clippingPlanes:[plane]};
 const geometry=xyz=>new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
 const {faces,upper,lower}=fault,surface=geometry(faces),colors=[],contours=[];
 const gold=new THREE.Color(0xffdf78),coral=new THREE.Color(0xff395c);
 for(let i=1;i<faces.length;i+=3)colors.push(...(faces[i]===-upper?gold:coral).toArray());
 surface.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const material=new THREE.MeshBasicMaterial({...style,side:THREE.DoubleSide,vertexColors:true,opacity:.8});
 material.forceSinglePass=true;
 const mesh=new THREE.Mesh(surface,material);mesh.renderOrder=1;scene.add(mesh);
 // Each panel starts with its two upper corners, then its first lower corner.
 for(let i=0;i<faces.length;i+=18){
   for(let d=(Math.floor(upper/step)+1)*step;d<lower;d+=step){
     const fraction=(d-upper)/(lower-upper);
     const x=(faces[i+6]-faces[i])*fraction,z=(faces[i+8]-faces[i+2])*fraction;
     contours.push(faces[i]+x,-d,faces[i+2]+z,faces[i+3]+x,-d,faces[i+5]+z);
   }
 }
 function lines(xyz,color,opacity,order){
   if(!xyz.length)return;
   const layer=new THREE.LineSegments(geometry(xyz),new THREE.LineBasicMaterial({...style,color,opacity}));
   layer.renderOrder=order;scene.add(layer);
 }
 lines(fault.guides,0xffd494,.32,1.1);
 lines(contours,0xffebcc,.55,1.2);
 lines(fault.edges,0xffda91,1,1.3);
 lines(fault.trace,0xffffff,1,1.4);
 function distance(point){
   const tri=new THREE.Triangle(),closest=new THREE.Vector3();
   let min=Infinity;
   for(let i=0;i<faces.length;i+=9){
     tri.a.fromArray(faces,i);tri.b.fromArray(faces,i+3);tri.c.fromArray(faces,i+6);
     tri.closestPointToPoint(point,closest);
     min=Math.min(min,point.distanceTo(closest));
   }
   return min;
 }
 return {plane,distance};
}

function errorVolume(shape,source,scientific){
 const group=new THREE.Group();
 const axes=originAxes(shape).map(v=>new THREE.Vector3(...v));
 group.matrix.makeBasis(...axes).setPosition(source);
 group.matrixAutoUpdate=false;
 const style={transparent:true,depthTest:false,depthWrite:false};
 const material=scientific?new THREE.MeshBasicMaterial({...style,color:0x41dafa,opacity:.12}):
  new THREE.ShaderMaterial({...style,
   vertexShader:`
    varying vec3 surfaceNormal;
    varying vec3 local;
    void main(){
     local=position;
     surfaceNormal=normalMatrix*normal;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying vec3 surfaceNormal;
    varying vec3 local;
    void main(){
     vec3 n=normalize(surfaceNormal);
     float edge=pow(1.-clamp(n.z,0.,1.),2.);
     float glint=pow(max(0.,dot(n,normalize(vec3(-.38,.56,.82)))),22.);
     vec3 band=abs(sin(local*12.56637));
     vec3 lines=1.-smoothstep(vec3(0.),max(fwidth(band),vec3(.007)),band);
     float grid=max(lines.x,max(lines.y,lines.z));
     vec3 rgb=mix(vec3(.01,.095,.29),vec3(.075,.7,1.),.5+.5*n.y);
     gl_FragColor=vec4(rgb+vec3(.46,.68,.8)*(edge+glint),min(.94,.38+.52*edge+.34*glint+.15*grid));
     #include <colorspace_fragment>
    }`});
 const shell=new THREE.Mesh(new THREE.SphereGeometry(1,80,48),material);
 shell.renderOrder=2;
 group.add(shell);
 // Ellipse sections and matching diameters in the three principal planes.
 for(const [i,color] of [0x93f7ff,0xffbc77,0xc8a9ff].entries()){
  const axis=new THREE.Vector3().setComponent(i,1);
  const arc=Array.from({length:96},(_,j)=>axis.clone().applyAxisAngle(
   new THREE.Vector3().setComponent((i+2)%3,1),j*Math.PI/48));
  for(const [type,vertices] of [[THREE.LineLoop,arc],[THREE.Line,[axis,axis.clone().negate()]]]){
   const line=new type(new THREE.BufferGeometry().setFromPoints(vertices),
    new THREE.LineBasicMaterial({...style,color,opacity:.93}));
   line.renderOrder=3;group.add(line);
  }
 }
 return group;
}

function drawBlock({view,find,event,nearby,heights,plan,signal,context,cutoff,slabSource,scientific,reduced}){
 const {steps,stride,width,spacing}=plan,mid=steps/2,volcano=event.volcano,fault=event.fault;
 const deepest=heights.reduce((min,h)=>Math.min(min,h),0);
 const pair=context?.pair,cluster=event.cluster;
 const bottom=terrainFloor(width,event,nearby,deepest,pair?.usgs.depth);
 const deepBlock=volcano&&bottom>width*.45;
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
 const canvas=renderer.domElement;
 canvas.tabIndex=0;
 canvas.setAttribute('aria-label','3D terrain. Drag or use the arrow keys to rotate. Pinch, scroll or use plus and minus to zoom. Home resets.');
 view.prepend(canvas);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,Math.max(width,bottom)*12);
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;controls.minZoom=.7;controls.maxZoom=5;
 controls.minPolarAngle=.06;controls.maxPolarAngle=Math.PI*.495;
 let volume=null,originActive=false,closeUp=false,facing=false;
 const errorPanel=find('.origin-panel'),origin=find('[data-origin]'),zoom=find('[data-origin-zoom]');
 const pairZoom=find('[data-pair-zoom]');
 function home(){
   facing=false;
   if(cluster)find('[data-focus]').textContent='Focus';
   if(pairZoom)pairZoom.textContent='Zoom to pair';
   controls.target.set(0,-bottom*(deepBlock?.5:.33),0);
   closeUp=false;controls.maxZoom=5;zoom.textContent='Zoom to source';
   if(fault)camera.position.set(Math.sin(fault.heading)*1.8,1.24,Math.cos(fault.heading)*1.8).multiplyScalar(width).add(controls.target);
   else camera.position.set(.63,.82,1.75).multiplyScalar(deepBlock?Math.max(width,bottom):width).add(controls.target);
   camera.zoom=1;camera.updateProjectionMatrix();controls.update();
 }
 home();
 const {terrain,positions}=terrainMesh(plan,heights);
 const lighting=scientific?null:terrainLight({terrain,plan,heights,cluster,find,render,reduced,signal});
 const top=new THREE.Mesh(terrain,lighting?.material??new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
 scene.add(top);
 const {back,front,west,east,sides,wallMaterial}=terrainWalls(scene,plan,bottom,positions);
 const crust=crustControls({find,material:wallMaterial,plan,signal,render,scene,positions});
 const slab=terrainSlab({scene,source:slabSource,center:event,plan,bottom,signal,find,render,cutoff,
   regionId:context?.previewSlab,fromPreview:context&&Object.hasOwn(context,'previewSlab')});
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
 function colorKey(){
   key.replaceChildren();
   if(byTime){
     for(const [color,label] of [['#73daff','Previous'],['#ffc459','Latest']]){
       const item=document.createElement('span');
       item.style.color=color;item.textContent='● '+label+' '+context.activity.hours+'h';key.append(item);
     }
     return;
   }
   for(const [color,band] of eventKeys.depth){
     const item=document.createElement('span');
     item.style.color=color;item.textContent='● '+band.slice(band.indexOf(' ')+1);key.append(item);
   }
 }
 let byTime=!!context?.activity&&!scientific;
 const dotColor=row=>byTime?(row.time<=context.activity.middle?'#73daff':'#ffc459'):eventColor(row,'depth');
 colorKey();
 clouds.renderOrder=2;scene.add(clouds);
 const source=new THREE.Vector3(0,-(event.depth??0),0);
 const marker=new THREE.Mesh(volcano?new THREE.CircleGeometry(width*.015,3,Math.PI/2):new THREE.SphereGeometry(width*.011,24,16),new THREE.MeshBasicMaterial({color:0xff9354,depthTest:false}));
 marker.material.transparent=true;marker.renderOrder=5;marker.position.copy(source);scene.add(marker);
 const halo=new THREE.Mesh(new THREE.RingGeometry(width*.017,width*.020,48),new THREE.MeshBasicMaterial({color:0xffcd8e,side:THREE.DoubleSide,depthTest:false,transparent:true}));
 halo.position.copy(source);halo.renderOrder=6;scene.add(halo);
 const stem=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:0xffdc9a,dashSize:width*.012,gapSize:width*.006,transparent:true,depthTest:false}));
 stem.renderOrder=4;scene.add(stem);
 let partner,connector,legs,corner,deltaLabels;
 if(pair){
   const {x,z}=plan.frame.project(pair.usgs);
   partner=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({
     color:0x54eaff,transparent:true,depthTest:false,depthWrite:false
   }));
   partner.position.set(x,-pair.usgs.depth,z);partner.renderOrder=6;
   connector=new THREE.Line(new THREE.BufferGeometry().setFromPoints([source,partner.position]),
     new THREE.LineBasicMaterial({color:0xecffff,transparent:true,depthTest:false,depthWrite:false}));
   connector.renderOrder=4;
   corner=new THREE.Vector3(x,source.y,z);
   legs=new THREE.Line(new THREE.BufferGeometry().setFromPoints([source,corner,partner.position]),
     new THREE.LineDashedMaterial({color:0x92dff4,transparent:true,opacity:.76,depthTest:false,depthWrite:false}));
   const dash=Math.max(.001,source.distanceTo(partner.position)/42);
   legs.material.dashSize=dash;legs.material.gapSize=dash;legs.computeLineDistances();legs.renderOrder=3;
   scene.add(partner,connector,legs);
   deltaLabels=[[source,corner,pair.km,'horizontal'],[corner,partner.position,Math.abs(pair.depthKm),'depth']].map(([a,b,km,kind])=>{
     const tag=document.createElement('div');tag.className='origin-delta';
     tag.textContent=km.toFixed(2)+' km '+kind;view.append(tag);
     return {tag,a,b,kind};
   });
   find('.terrain-summary').innerHTML='<b style="color:#ffae6b">● EMSC</b> &nbsp; <b style="color:#54eaff">● USGS</b>';
 }
 const projection=fault?drawProjection(scene,renderer,fault,wallMaterial.uniforms.stepKm.value):null;
 if(fault||cluster)marker.visible=halo.visible=false;
 const cut=find('[data-cut]'),neighbors=find('[data-near]'),scale=find('select');
 const slider=find('.terrain-slice input'),distance=find('.terrain-slice output'),sweep=find('[data-sweep]');
 function cutLabel(){
   if(!volcano)return;
   cut.textContent=slider.valueAsNumber!==steps?'Full block':!ring.visible?'Cutaway':
     terrainCutRow(plan,ring.position.z)===steps?'Face quake':'Cut to quake';
 }
 const initialRow=partner?Math.min(steps,mid+Math.ceil(Math.max(0,partner.position.z)/spacing)+1):volcano||fault||cluster?steps:mid,initialGain=volcano&&!scientific?5:1;
 slider.max=steps;slider.value=initialRow;slider.disabled=false;scale.value=initialGain;
 sweep.hidden=reduced;sweep.disabled=false;
 const means=cluster&&clusterMeans(scene,plan.frame,context.swarm?.swarm.migration??{});
 const focus=find('[data-focus]');
 if(cluster||volcano){
   stem.visible=false;
   stem.geometry.setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
 }
 if(focus)focus.onclick=()=>{
   stop();
   if(closeUp){home();render();return;}
   const centerDepth=nearby.reduce((s,p)=>s+p.row.depth,0)/nearby.length;
   const distances=nearby.map(p=>Math.hypot(p.x,p.z,p.row.depth-centerDepth)).sort((a,b)=>a-b);
   const radius=Math.max(.1,distances[Math.floor(distances.length*.8)]);

   const offset=new THREE.Vector3(0,-centerDepth,0).sub(controls.target);
   controls.target.add(offset);camera.position.add(offset);
   controls.maxZoom=100;
   camera.zoom=THREE.MathUtils.clamp(.8*Math.min(camera.right,camera.top)/radius,1,100);
   closeUp=true;focus.textContent='Overview';
   camera.updateProjectionMatrix();controls.update();render();
 };
 const label=find('.terrain-source'),north=find('.terrain-north'),bar=find('.terrain-scale');
 const picker=find('.terrain-picker'),readout=find('.terrain-picked');
 const ring=new THREE.Mesh(new THREE.RingGeometry(7,9,40),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide}));
 ring.renderOrder=7;ring.visible=false;scene.add(ring);
 // Measure at zero depth so exaggerated relief cannot stretch the horizontal leg.
 let ruler,offsetTag,depthTag;
 if(volcano){
   const geometry=new THREE.BufferGeometry().setFromPoints([source,new THREE.Vector3(),new THREE.Vector3()]);
   ruler=new THREE.Line(geometry,new THREE.LineDashedMaterial({color:0x69edff,transparent:true,depthTest:false,depthWrite:false}));
   ruler.visible=false;ruler.renderOrder=4;scene.add(ruler);
   offsetTag=document.createElement('div');offsetTag.className='origin-delta site-offset';
   depthTag=document.createElement('div');depthTag.className='origin-delta site-depth';
   offsetTag.hidden=depthTag.hidden=true;view.append(offsetTag,depthTag);
 }
 function projectRuler(w,h){
   ruler.visible=ring.visible&&marker.visible;
   offsetTag.hidden=depthTag.hidden=true;
   if(!ring.visible)return;
   const screen=v=>{
     const p=v.project(camera);
     return new THREE.Vector2((p.x+1)*w/2,(1-p.y)*h/2);
   };
   const zero=screen(new THREE.Vector3()),end=screen(ring.position.clone());
   const elbow=screen(new THREE.Vector3(ring.position.x,0,ring.position.z));
   function place(tag,a,b,dx,dy){
     const x=(a.x+b.x)/2+dx,y=(a.y+b.y)/2+dy;
     if(a.distanceTo(b)<54||x<55||x>w-55||y<32||y>h-28)return;
     tag.style.left=x+'px';tag.style.top=y+'px';tag.hidden=false;
     return {x,y};
   }
   const offset=ruler.visible&&place(offsetTag,zero,elbow,0,-21);
   const depth=place(depthTag,elbow,end,elbow.x>w/2?-53:53,0);
   if(offset&&depth&&Math.abs(offset.x-depth.x)<104&&Math.abs(offset.y-depth.y)<32)depthTag.hidden=true;
 }
 function render(){
   const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
   halo.quaternion.copy(camera.quaternion);
   if(volcano)marker.quaternion.copy(camera.quaternion);
   const pixels=w*camera.zoom/(camera.right-camera.left);
   slab?.scale(pixels);
   if(means)for(const obj of means.children)if(obj.isMesh)obj.scale.setScalar(8/pixels);
   if(partner){
     partner.scale.setScalar(5/pixels);
     marker.scale.setScalar(5/(pixels*width*.011));
     halo.scale.setScalar(5/(pixels*width*.011));
     camera.updateMatrixWorld();
     for(const {tag,a,b,kind} of deltaLabels){
       const p=a.clone().project(camera),q=b.clone().project(camera);
       const horizontal=kind==='horizontal';
       const x=w*(2+p.x+q.x)/4+(horizontal?0:(p.x>0?1:-1)*54);
       const y=h*(2-p.y-q.y)/4+(horizontal?(p.y>0?-18:18):0);
       tag.hidden=!legs.visible||Math.hypot((p.x-q.x)*w,(p.y-q.y)*h)<100||x<0||x>w||y<30||y>h-26;
       if(!tag.hidden){
         tag.style.left=Math.max(64,Math.min(w-64,x))+'px';
         tag.style.top=y+'px';
       }
     }
   }
   if(volume){
    volume.visible=originActive&&slider.valueAsNumber>=mid;
    const scale=volume.visible?Math.min(1,4/(pixels*width*.011)):1;
    marker.scale.setScalar(scale);halo.scale.setScalar(scale);
    view.classList.toggle('origin-close',closeUp);
   }
   if(ring.visible){
     ring.quaternion.copy(camera.quaternion);ring.scale.setScalar(1/pixels);
     camera.updateMatrixWorld();
     const point=ring.position.clone().project(camera);
     readout.classList.toggle('outside',Math.max(Math.abs(point.x),Math.abs(point.y))>1);
   }
   if(ruler)projectRuler(w,h);
   renderer.render(scene,camera);
   presentDisplay(renderer);
   const p=source.clone().project(camera);
   const offscreen=Math.abs(p.y)>1;
   label.classList.toggle('outside',offscreen);
   label.querySelector('span').textContent=offscreen?'Off screen · use Reset':volcano?'ETOPO surface':'Catalog depth';
   label.style.left=(1+p.x)*50+'%';label.style.top=Math.max(8,Math.min(h-85,(1-p.y)*h/2))+'px';
   const theta=controls.getAzimuthalAngle();
   north.style.transform='rotate('+Math.atan2(Math.sin(theta),Math.cos(theta)*Math.cos(controls.getPolarAngle()))+'rad)';
   const km=[500,200,100,50,20,10,5,2,1,.5,.2,.1,.05,.02,.01].find(n=>n*pixels<Math.min(120,w*.29))??.01;
   bar.style.width=km*pixels+'px';bar.textContent=km+' km';
 }
 function resize(){
   const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
   resizeDisplay(renderer,w,h,false);
   const size=Math.max(fault?width*.45+bottom*.6:width*.43+bottom*.35,width*.73*h/w,
     deepBlock?width*.35+bottom*.59:0);
   camera.left=-size*w/h;camera.right=-camera.left;camera.top=size;camera.bottom=-size;
   camera.updateProjectionMatrix();render();
 }
 const surface=heights[mid*stride+mid]/1000;
 if(volcano)label.querySelector('b').textContent=heights[mid*stride+mid].toLocaleString()+' m';
 // Keep a single point buffer sorted north to south. Moving the cut changes
 // only the draw ranges and the walls, never the terrain normals or catalog.
 const points=nearby.filter(p=>p.row.depth<=bottom).sort((a,b)=>a.z-b.z);
 clouds.geometry.setFromPoints(points.map(p=>new THREE.Vector3(p.x,-p.row.depth,p.z)));
 const rgb=points.flatMap(p=>new THREE.Color(dotColor(p.row)).toArray());
 clouds.geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
 const format=row=>'M'+row.mag.toFixed(1)+' · '+row.depth.toFixed(1)+' km';
 const utc=row=>new Date(row.time).toISOString().slice(0,19).replace('T',' ')+' UTC';
 const sequence=find('.terrain-sequence'),play=sequence.querySelector('[data-play]');
 const timeBar=sequence.querySelector('input'),timeLabel=sequence.querySelector('output');
 let timeline=null,selectedTime=null,timeFrame=0,timeRing=null,timeSprite=null,replayTime=null;
 const plot=cluster&&clusterPlot(sequence,context.swarm??context.overlap??context.activity,points,i=>{stop();showTime(i);},signal,dotColor);
 const paint=find('[data-period-color]');
 if(paint){
   const sync=()=>{
     paint.textContent=byTime?'By time':'By depth';
     paint.setAttribute('aria-pressed',String(byTime));
     paint.title=byTime?'Blue = previous window · Amber = latest window · Switch to depths':'Switch to time windows';
   };
   sync();
   paint.onclick=()=>{
     byTime=!byTime;sync();colorKey();
     const rgb=clouds.geometry.attributes.color,tint=new THREE.Color();
     points.forEach(({row},i)=>{tint.set(dotColor(row));rgb.setXYZ(i,tint.r,tint.g,tint.b);});
     rgb.needsUpdate=true;
     if(picker.value)pick(picker.value);
     if(timeline)plot(timeline,timeline.frames[selectedTime]);
     render();
   };
 }
 if(cluster||volcano){
   const {material,sizes}=clusterMaterial(points,renderer.getPixelRatio());
   if(volcano)for(let i=0;i<sizes.count;i++)sizes.setX(i,sizes.getX(i)*.78);
   clouds.material.dispose();clouds.material=material;
   clouds.geometry.setAttribute('diameter',sizes);
 }
 if((volcano||cluster)&&points.length>1){
   const c=document.createElement('canvas');c.width=c.height=96;
   const pen=c.getContext('2d');pen.strokeStyle='#ffdeff';pen.shadowColor='#d594ff';
   pen.lineWidth=4;pen.shadowBlur=10;pen.beginPath();pen.arc(48,48,35,0,Math.PI*2);pen.stroke();
   timeSprite=new THREE.CanvasTexture(c);
   const g=new THREE.BufferGeometry();
   g.setAttribute('position',clouds.geometry.attributes.position);
   const indices=new THREE.BufferAttribute(new Uint32Array(points.length),1).setUsage(THREE.DynamicDrawUsage);
   g.setIndex(indices);clouds.geometry.setIndex(indices);
   timeRing=new THREE.Points(g,new THREE.PointsMaterial({map:timeSprite,size:28,sizeAttenuation:false,
    depthTest:false,depthWrite:false,transparent:true}));
   timeRing.renderOrder=6;timeRing.visible=false;scene.add(timeRing);
   play.hidden=reduced||scientific;
   if(play.hidden)sequence.style.gridTemplateColumns='minmax(0,1fr) auto';
 }
 function pauseTime(){
   cancelAnimationFrame(timeFrame);timeFrame=0;
   play.textContent=selectedTime!=null&&selectedTime<timeline.frames.length-1?'Resume':'Replay';
   if(timeRing){timeRing.material.size=28;timeRing.material.opacity=1;}
 }
 function showTime(index,redraw=true){
   const {frames,order}=timeline;
   const current=frames[index],count=current?.end??order.length;
   selectedTime=current?index:null;
   if(volcano||context?.overlap)replayTime=current?.time??null;
   if(plot){
     plot(timeline,current);
     means.visible=order.length===points.length&&count===points.length;
   }
   timeBar.value=current?index:frames.length-1;
   timeRing.visible=!!current&&current.start!==current.end;
   if(current)timeRing.geometry.setDrawRange(current.start,current.end-current.start);
   clouds.geometry.setDrawRange(0,count);
   pick(-1);
   const label=current?utc(current)+' · '+count+' / '+order.length:(context?.activity?'Activity · ':context?.overlap?'Overlap · ':cluster?'Cluster · ':'Nearby quakes · ')+order.length+' · Catalog order';
   timeLabel.textContent=label;timeBar.setAttribute('aria-valuetext',label);
   find('.terrain-note').textContent=current?'Ring marks this catalog time. Playback uses equal steps.'+(volcano?' The volcano report stays fixed.':''):timeline.note;
   if(current&&current.start===current.end)find('.terrain-note').textContent='No event at this time inside the cut.'+(volcano?' The volcano report stays fixed.':'');
   if(!timeline.sorted){picker.length=1;timeline.sorted=true;}
   if(picker.length>count+1)picker.length=count+1;
   for(let j=picker.length-1;j<count;j++){
    const i=order[j],{row}=points[i];
    picker.add(new Option(format(row)+' · '+utc(row)+' · '+(row.place||row.id),String(i)));
   }
   if(!timeFrame){pauseTime();if(redraw)render();}
 }
 function updateSequence(count){
   if(plot){plot(null);means.visible=clouds.visible&&count===points.length;}
   if(!timeRing)return;
   pauseTime();selectedTime=null;timeRing.visible=false;timeline=null;sequence.hidden=true;
   const index=clouds.geometry.index;
   index.needsUpdate=true;
   for(let i=0;i<count;i++)index.array[i]=i;
   if(!clouds.visible||(count<2||frame)&&replayTime==null)return;
   const result=terrainSequence(points,count,replayTime);
   if(result.frames.length<2&&replayTime==null)return;
   timeline={...result,note:find('.terrain-note').textContent};
   index.array.set(result.order);
   if(plot)plot(timeline);
   sequence.hidden=false;timeBar.max=result.frames.length-1;
   timeBar.value=timeBar.max;timeLabel.textContent=(context?.activity?'Activity · ':context?.overlap?'Overlap · ':cluster?'Cluster · ':'Nearby quakes · ')+count+' · Catalog order';
   timeBar.setAttribute('aria-valuetext',timeLabel.textContent);play.textContent='Replay';
   if(replayTime!=null)showTime(result.frames.findIndex(f=>f.time===replayTime),false);
 }
 timeBar.oninput=()=>{stop();showTime(timeBar.valueAsNumber);};
 sequence.querySelector('[data-all]').onclick=()=>{stop();showTime(null);};
 play.onclick=()=>{
  if(timeFrame){pauseTime();render();return;}
  stop();
  const last=timeline.frames.length-1,from=selectedTime==null||selectedTime===last?0:selectedTime;
  const interval=Math.max(120,Math.min(1700,24000/(last+1)));
  const start=performance.now();
  play.textContent='Pause';
  function tick(now){
   const elapsed=Math.max(0,now-start)/interval;
   const index=Math.min(last,from+Math.floor(elapsed));
   if(index!==selectedTime)showTime(index);
   const phase=elapsed%1;
   timeRing.material.size=19+phase*24;timeRing.material.opacity=1-.6*phase;
   if(elapsed>=last-from+1)pauseTime();
   else timeFrame=requestAnimationFrame(tick);
   render();
  }
  timeFrame=requestAnimationFrame(tick);
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseTime();},{signal});
 picker.add(new Option('Inspect quake…',''));
 function pick(index){
   const hit=points[index];
   slab?.pick(hit);
   ring.visible=!!hit;
   if(cluster||volcano){
     stem.visible=!!hit;
     if(hit){
       const attr=stem.geometry.attributes.position;
       attr.setXYZ(0,hit.x,-hit.row.depth,hit.z);attr.setXYZ(1,hit.x,0,hit.z);
       attr.needsUpdate=true;stem.geometry.computeBoundingSphere();
       stem.material.dashSize=stem.material.gapSize=Math.max(.03,Math.abs(hit.row.depth)/24);
       stem.computeLineDistances();
     }
   }
   readout.hidden=!hit;label.hidden=!!hit||!!cluster||!!fault||slider.valueAsNumber<mid;find('.terrain-summary').hidden=!!hit;
   picker.value=hit?String(index):'';
   if(hit){
     const {x,z,row}=hit;
     ring.position.set(x,-row.depth,z);
     if(ruler){
       const km=Math.hypot(x,z),attr=ruler.geometry.attributes.position;
       attr.setXYZ(0,0,source.y,0);attr.setXYZ(2,x,0,z);attr.needsUpdate=true;
       ruler.geometry.computeBoundingSphere();ruler.computeLineDistances();
       ruler.material.dashSize=ruler.material.gapSize=Math.max(.05,km/36);
       offsetTag.textContent=km.toFixed(1)+' km offset';
       depthTag.textContent=row.depth.toFixed(1)+' km depth';
     }
     const title=document.createElement('strong');
     title.textContent=format(row)+' · '+(projection?projection.distance(ring.position).toFixed(1)+' km to full model':Math.hypot(x,z).toFixed(1)+(volcano?' km from site':' km from center'));
     title.style.color=dotColor(row);
     readout.replaceChildren(title,document.createElement('br'),row.place||row.id,document.createElement('br'),utc(row)+' · '+row.id);
   }
   cutLabel();
 }
 function inspect(index){
   stop();pick(index);render();
   if(points[index])context?.onInspect?.(points[index].row.id);
 }
 picker.onchange=()=>inspect(picker.value);
 let press=null;
 canvas.addEventListener('pointerdown',e=>{
   press=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
 });
 canvas.addEventListener('pointermove',e=>{
   if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>6)press=null;
 });
 canvas.addEventListener('pointercancel',()=>press=null);
 canvas.addEventListener('pointerup',e=>{
   if(!press||press.id!==e.pointerId||(!clouds.visible&&!crust.active))return;
   press=null;
   const rect=canvas.getBoundingClientRect(),p=new THREE.Vector3();
   let closest=e.pointerType==='touch'?22:12,index=-1;
   for(let i=0;clouds.visible&&i<clouds.geometry.drawRange.count;i++){
     const sourceIndex=timeline?timeline.order[i]:i;
     p.fromBufferAttribute(clouds.geometry.attributes.position,sourceIndex).project(camera);
     if(Math.max(Math.abs(p.x),Math.abs(p.y))>1)continue;
     const distance=Math.hypot(rect.left+(1+p.x)*rect.width/2-e.clientX,rect.top+(1-p.y)*rect.height/2-e.clientY);
     if(distance<closest){index=sourceIndex;closest=distance;}
   }
   if(index<0&&crust.active){
     const ray=new THREE.Raycaster();
     ray.setFromCamera(new THREE.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
     const [hit]=ray.intersectObjects([top,...sides.children.filter(obj=>obj.isMesh)],false);
     if(hit){
       stop();
       slider.value=crust.pointAt(hit.point);
       pick(-1);slice();return;
     }
   }
   if(index>=0||ring.visible)inspect(index);
 });
 function slice(){
   const keep=(volcano||context?.overlap)&&ring.visible?picker.value:'';
   const rows=slider.valueAsNumber,z=(rows-mid)*spacing;
   if(projection)projection.plane.constant=z;
   const position=rows===steps?'Full surface':rows===mid?(fault||cluster?'Center':volcano?'Volcano':'Epicenter'):Math.round(Math.abs(z))+' km '+(z<0?'north':'south');
   distance.textContent=position;
   slider.setAttribute('aria-valuetext',position);
   cut.setAttribute('aria-pressed',String(rows!==steps));
   cutLabel();
   lighting?.cut(rows,Number(scale.value));
   terrain.setDrawRange(0,rows*steps*6);
   front(rows*stride,1,steps);west(0,stride,rows);east(steps,stride,rows);
   crust.move(z,rows);slab?.move(z);
   let count=0;
   while(count<points.length&&points[count].z<=z+1e-7)count++;
   clouds.geometry.setDrawRange(0,count);
   clouds.visible=neighbors.getAttribute('aria-pressed')==='true'&&count>0;
   key.hidden=!clouds.visible;
   picker.hidden=!clouds.visible;
   if(!clouds.visible||!picker.value||Number(picker.value)>=count)pick(-1);
   if(!fault&&!cluster){
     marker.visible=halo.visible=rows>=mid;
     label.hidden=!!pair||ring.visible||rows<mid;
     if(partner){
       partner.visible=partner.position.z<=z+1e-7;
       legs.visible=connector.visible=marker.visible&&partner.visible;
     }
   }
   if(timeline?.sorted){picker.length=1;pick(-1);}
   if(picker.length>count+1)picker.length=count+1;
   for(let i=picker.length-1;i<count;i++){
     const {row}=points[i];
     picker.add(new Option(format(row)+' · '+utc(row)+' · '+(row.place||row.id),String(i)));
   }
   find('.terrain-note').textContent=(!fault&&!cluster&&rows<mid?(volcano?'Volcano outside cut. ':'Selection outside cut. '):'')+
     `Depth grid every ${wallMaterial.uniforms.stepKm.value} km. `+
     (partner?(partner.visible?'USGS inside cut. ':'USGS outside cut. '):neighbors.getAttribute('aria-pressed')==='true'?(nearby.length?`${count} of ${nearby.length} nearby earthquakes shown through terrain. `:'No earthquakes in this area match the active filters. '):'')+
     'Depths stay at 1×.';
   updateSequence(count);
   if(keep&&clouds.visible&&Number(keep)<count&&(replayTime==null||points[keep].row.time<=replayTime))pick(keep);
   if(!cluster&&!volcano)stem.visible=!fault&&rows>=mid;
   render();
 }
 function rebuild(){
   const gain=Number(scale.value);
   for(let i=0;i<heights.length;i++)positions.setY(i,heights[i]*gain/1000);
   positions.needsUpdate=true;terrain.computeVertexNormals();terrain.computeBoundingSphere();
   back(0,1,steps);
   if(volcano){
     source.y=surface*gain;
     halo.position.copy(source);marker.position.copy(source);
   }else if(!fault&&!cluster){
     stem.geometry.dispose();stem.geometry=new THREE.BufferGeometry().setFromPoints([source,new THREE.Vector3(0,surface*gain,0)]);
     stem.computeLineDistances();
   }
   find('.terrain-count').textContent=`${width} km across · ${Math.round(surface*1000).toLocaleString()} m surface · ${gain===1?'True scale':gain+'× terrain only'}`;
   slice();
 }
 let frame=0;
 if(event.provider==='USGS'&&context&&context.mode!=='future'&&!fault&&!volcano){
   errorPanel.hidden=false;
   origin.disabled=false;
   const note=errorPanel.querySelector('span'),details=errorPanel.querySelector('details');
   const legend=find('.origin-axes');
   const km=value=>value===null?'unavailable':value+' km';
   let result;
   function toggle(show){
     originActive=show;
     origin.setAttribute('aria-pressed',String(show));
     origin.textContent=show?'Hide ellipsoid':'Show ellipsoid';
     zoom.hidden=!show;
     legend.hidden=!show;
     if(!show&&closeUp)home();
     if(show&&slider.valueAsNumber<mid){stop();slider.value=mid;}
     slice();
   }
   origin.onclick=async()=>{
     if(volume)return toggle(!originActive);
     origin.disabled=true;
     note.textContent='Reading USGS origin…';
     try{
       result=await loadOriginErrors(context.api,event,{...context,cutoff});
       if(signal.aborted)return;
       const shape=result.ellipsoid;
       details.hidden=false;
       details.querySelector('a').href='/api/mechanism-export?raw=1&id='+encodeURIComponent(result.recordId);
       const axes=shape?`Semi-axes in km · major ${shape.major}, intermediate ${shape.intermediate}, minor ${shape.minor}. Azimuth ${shape.azimuth}°, plunge ${shape.plunge}°, rotation ${shape.rotation}°. The complete volume follows the selected point through terrain. The cut hides it when the center is excluded. `:'';
       details.querySelector('p').textContent=axes+'No confidence percentage is assumed. The errors describe the reported location, not rupture size or shaking. USGS '+result.product+' · Updated '+new Date(result.updated).toISOString()+' · Received '+new Date(result.received).toISOString()+(context.mode==='catalog-replay'&&result.received>cutoff?' · Retrieved after this replay cutoff.':'');
       note.textContent='Horizontal '+km(result.horizontal)+' · Vertical '+km(result.vertical);
       if(shape){
         const fields=legend.querySelectorAll('span');
         ['major','minor','intermediate'].forEach((key,i)=>fields[i].textContent=key+' '+km(shape[key]));
         volume=errorVolume(shape,source,scientific);scene.add(volume);
         toggle(true);
       }else{
         origin.hidden=true;
         note.textContent+=' · No complete 3D ellipsoid supplied.';
       }
     }catch(error){if(!signal.aborted)note.textContent=error.message;}
     finally{origin.disabled=false;}
   };
   zoom.onclick=()=>{
     stop();pick(-1);
     if(closeUp){home();slice();return;}
     slider.value=mid;
     closeUp=true;zoom.textContent='Zoom out';
     const offset=camera.position.clone().sub(controls.target);
     controls.target.copy(source);camera.position.copy(source).add(offset);
     const span=Math.min(camera.top,camera.right);
     controls.maxZoom=Math.max(5,Math.min(1000,span/result.ellipsoid.major*2));
     camera.zoom=THREE.MathUtils.clamp(span*.65/result.ellipsoid.major,1,controls.maxZoom);
     camera.updateProjectionMatrix();controls.update();slice();
   };
 }
 // Swing to the south face without moving the reported hypocenter.
 let flight=0;
 function cancelFlight(){cancelAnimationFrame(flight);flight=0;}
 controls.addEventListener('start',cancelFlight);
 function faceOrigin(hit,showSite=false){
   facing=true;
   const start=performance.now(),from=controls.target.clone(),zoom=camera.zoom;
   const offset=new THREE.Spherical().setFromVector3(camera.position.clone().sub(from));
   const target=new THREE.Vector3(hit.x,-hit.row.depth*.5,hit.z);
   let theta=0,span=Math.max(width*.24,Math.abs(hit.row.depth)*.8+width*.1);
   if(showSite){
     target.set(hit.x/2,(source.y-hit.row.depth)/2,hit.z/2);
     const angle=Math.atan2(-hit.z,hit.x);
     theta=Math.abs(angle)>Math.PI/2?angle-Math.sign(angle)*Math.PI:angle;
     span=Math.max(span,Math.hypot(hit.x,hit.z)*.7+width*.08,Math.abs(source.y+hit.row.depth)*.8);
   }
   const endZoom=THREE.MathUtils.clamp(Math.min(camera.top,camera.right)/span,.7,3);
   function move(now){
     const t=reduced||scientific?1:THREE.MathUtils.smootherstep(now-start,0,740);
     controls.target.lerpVectors(from,target,t);
     camera.position.setFromSphericalCoords(offset.radius,THREE.MathUtils.lerp(offset.phi,1.32,t),
       THREE.MathUtils.lerp(offset.theta,theta,t)).add(controls.target);
     camera.zoom=THREE.MathUtils.lerp(zoom,endZoom,t);
     camera.updateProjectionMatrix();controls.update();
     flight=t<1?requestAnimationFrame(move):0;
   }
   move(start);
 }
 function stop(paused=false){
   cancelFlight();
   pauseTime();
   const restore=frame&&timeRing;
   cancelAnimationFrame(frame);frame=0;sweep.textContent=paused?'Resume':'Sweep';
   if(restore)updateSequence(clouds.geometry.drawRange.count);
 }
 sweep.onclick=()=>{
   if(frame)return stop(true);
   pauseTime();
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
 cut.onclick=()=>{
   stop();
   const hit=volcano&&ring.visible&&slider.valueAsNumber===steps?points[picker.value]:null;
   slider.value=hit?terrainCutRow(plan,hit.z):slider.valueAsNumber===steps?mid:steps;
   if(hit)faceOrigin(hit);
   else if(facing)home();
   slice();
 };
 neighbors.onclick=()=>{
   neighbors.setAttribute('aria-pressed',String(neighbors.getAttribute('aria-pressed')!=='true'));slice();
 };
 scale.onchange=rebuild;
 if(partner)pairZoom.onclick=()=>{
   stop();slider.value=initialRow;
   if(closeUp){home();slice();return;}
   closeUp=true;pairZoom.textContent='Zoom out';
   controls.target.lerpVectors(source,partner.position,.5);
   const delta=partner.position.clone().sub(source);
   const normal=new THREE.Vector3(-delta.z,0,delta.x);
   if(normal.lengthSq()<1e-12)normal.z=1;
   if(normal.z<0)normal.negate();
   normal.normalize();normal.y=.22;
   camera.position.copy(controls.target).addScaledVector(normal,width*2);
   const span=Math.min(camera.top,camera.right);
   controls.maxZoom=1000;
   camera.zoom=THREE.MathUtils.clamp(span*.95/Math.max(delta.length(),.05),1,controls.maxZoom);
   camera.updateProjectionMatrix();controls.update();slice();
 };
 find('[data-home]').onclick=()=>{stop();replayTime=null;pick(-1);crust.reset();slab?.reset();lighting?.reset();slider.value=initialRow;scale.value=initialGain;home();rebuild();};
 canvas.onkeydown=e=>{
   cancelFlight();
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
 if(timeline&&context?.replayTime!=null){
   const index=timeline.frames.findIndex(f=>f.time===context.replayTime);
   if(index>=0)showTime(index);
 }
 if(context?.selectedId){
   const index=points.findIndex(p=>p.row.id===context.selectedId);
   pick(index);
   if(volcano&&context.cutToSite&&index>=0){
     const hit=points[index];
     slider.value=Math.max(mid+1,terrainCutRow(plan,hit.z));
     slice();
     faceOrigin(hit,true);
   }else render();
 }
 return ()=>{
   stop();observer.disconnect();controls.dispose();crust.dispose();
   scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
   timeSprite?.dispose();sprite.dispose();renderer.dispose();renderer.forceContextLoss();
 };
}
