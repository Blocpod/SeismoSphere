import * as THREE from 'three';
import {OrbitControls} from '/vendor/OrbitControls.js';
import {resizeDisplay,presentDisplay} from './webgl-display.js';
import {slabVolume,slabPosition,foldLimits} from './slab-surface-geometry.js';

const template=`
 <header><div><small>USGS SLAB2 · STATIC MODEL</small><h2 id="volume-title"></h2></div>
 <button class="icon-btn" aria-label="Close slab cutaway" autofocus>×</button></header>
 <div class="terrain-view">
  <div class="volume-key">Depth <i></i> 0 – 700 km<span>Contours every 100 km</span></div>
  <div class="volume-pin"></div>
  <div class="volume-compass" aria-hidden="true">N</div>
 </div>
 <div class="volume-readout" aria-live="polite"></div>
 <div class="volume-controls">
  <label>Slice <input type="range" min="0" step="1" id="slab-cut"></label>
  <label>Probe <input type="range" min="0" step="1" id="slab-probe"></label>
 </div>
 <div class="terrain-controls">
  <button class="secondary" data-sweep>Scan</button>
  <button class="secondary" data-side>Side</button>
  <button class="secondary" data-fit>Fit all</button>
  <button class="secondary" data-reset>Reset</button>
  <button class="secondary" data-node aria-label="Inspect source node">Inspect</button>
 </div>
 <footer><button class="secondary" data-export>Save slice ↓</button>Drag to rotate. Pinch or scroll to zoom. Gold marks the cut through the modeled depth ± one PDF standard deviation at true scale. This range represents depth uncertainty, distinct from slab thickness or confidence coverage. Gaps remain open. Overturned branch points are excluded.</footer>`;

function addComparison(comparison,group,scene,dialog){
 const {event,result,nearest}=comparison;
 const atDepth=depth=>new THREE.Vector3(...slabPosition(event.lon,event.lat,depth)).applyMatrix4(group.matrixWorld);
 const source=atDepth(event.depth),vertical=atDepth(result.depthKm),target=vertical.clone();
 const closest=new THREE.Vector3(...slabPosition(nearest.lon,nearest.lat,nearest.depthKm)).applyMatrix4(group.matrixWorld);
 const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([target,source]),
  new THREE.LineBasicMaterial({color:0xfff5d6,depthTest:false,transparent:true}));
 line.renderOrder=5;scene.add(line);
 const marker=new THREE.Group();scene.add(marker);
 function disc(point,radius,inner,color,order){
  const shape=new THREE.Mesh(new THREE.RingGeometry(inner,radius,56),
   new THREE.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true}));
  shape.renderOrder=order;shape.position.copy(point);marker.add(shape);
  return shape;
 }
 const edge=disc(target,7,0,0x041628,6),center=disc(target,5,0,0x68f4ff,7);
 disc(source,10,0,0x321325,8);disc(source,8,0,0xff5069,9);
 disc(source,4,0,0xfffadd,10);disc(source,15,13.5,0xff8795,11);
 const panel=document.createElement('div');
 panel.className='slab-event-reading';
 const readout=(name,value)=>{
  const row=document.createElement('div'),label=document.createElement('small'),number=document.createElement('strong');
  label.textContent=name;number.textContent=value;row.append(label,number);panel.append(row);
  return {label,number};
 };
 const delta=result.signedOffsetKm;
 readout('M'+event.mag.toFixed(1)+' · Quake',event.depth.toFixed(1)+' km');
 const model=readout('',''),distance=readout('','');
 const note=document.createElement('span');
 panel.append(note);
 const modes=document.createElement('div');modes.className='slab-measure-mode';
 modes.innerHTML='<button data-vertical>Vertical offset</button><button data-nearest>Nearest surface</button>';
 panel.prepend(modes);
 dialog.querySelector('header').after(panel);
 const tag=document.createElement('div');tag.className='slab-event-id';
 tag.textContent=event.id+' · '+new Date(event.time).toISOString().slice(0,16).replace('T',' ')+' UTC';
 dialog.querySelector('h2').after(tag);
 const view=dialog.querySelector('.terrain-view');
 const labels=document.createElement('div');labels.className='slab-ruler';
 labels.setAttribute('aria-hidden','true');
 labels.innerHTML=`<svg><path/><path/></svg><span>Slab2 <b>${result.depthKm.toFixed(1)} km</b></span><span>Quake <b>${event.depth.toFixed(1)} km</b></span>`;
 view.append(labels);
 const text=labels.querySelectorAll('span'),paths=labels.querySelectorAll('path');
 const projected=[target.clone(),source.clone()];
 function selectDistance(shortest){
  const z=shortest?nearest.depthKm:result.depthKm;
  target.copy(shortest?closest:vertical);
  edge.position.copy(target);center.position.copy(target);
  const position=line.geometry.attributes.position;
  position.setXYZ(0,target.x,target.y,target.z);position.needsUpdate=true;
  line.geometry.computeBoundingSphere();
  modes.children[0].setAttribute('aria-pressed',String(!shortest));
  modes.children[1].setAttribute('aria-pressed',String(shortest));
  model.label.textContent=shortest?'Nearest depth':'Slab2 at epicenter';
  model.number.textContent=z.toFixed(1)+' km';
  distance.label.textContent=shortest?'3D distance':'Depth difference';
  distance.number.textContent=shortest?nearest.distanceKm.toFixed(1)+' km':
   Math.abs(delta)<.05?'Under 0.05 km':Math.abs(delta).toFixed(1)+' km '+(delta>0?'deeper':'shallower');
  note.textContent=shortest?'Closest point on the regional depth mesh · '+nearest.lat.toFixed(3)+'°, '+nearest.lon.toFixed(3)+'°':
   'Quake '+(result.withinEnvelope?'inside':'outside')+' modeled ±1 SD range · '+result.upperKm.toFixed(1)+' to '+result.lowerKm.toFixed(1)+' km';
  text[0].querySelector('b').textContent=model.number.textContent;
 }
 selectDistance(false);
 return {source,target,selectDistance,update(camera,pixel,showLabels){
  for(const part of marker.children){
   part.quaternion.copy(camera.quaternion);part.scale.setScalar(pixel);
  }
  labels.hidden=!showLabels;
  if(!showLabels)return;
  camera.updateMatrixWorld();
  const w=view.clientWidth,h=view.clientHeight;
  for(let i=0;i<2;i++){
   const p=projected[i].copy(i?source:target).project(camera);
   const x=(p.x+1)*w/2,y=(1-p.y)*h/2;
   const visible=Math.abs(p.x)<1&&Math.abs(p.y)<1;
   text[i].hidden=!visible;
   paths[i].style.display=visible?'':'none';
   if(!visible)continue;
   const left=i?10:w-108,anchor=i?left+98:left;
   const top=THREE.MathUtils.clamp(y-20+(i?10:-10),i?72:52,h-50);
   text[i].style.transform='translate('+left+'px,'+top+'px)';
   paths[i].setAttribute('d','M'+anchor+','+(top+20)+' H'+(anchor+x)/2+' L'+x+','+y);
  }
 }};
}

function foldView(fold,data){
 const depths=Float32Array.from({length:data.length/9},(_,i)=>data[9*i+2]);
 return {...fold,depths,count:depths.length,sides:new Uint32Array()};
}

export function openSlabVolume(layer,fold=null){
 const {region,cells,earth,comparison}=layer;
 const v=fold?foldView(fold,layer.supplement):slabVolume(region,cells);
 if(!v.count)throw new Error('No complete uncertainty cells in this region.');
 const dialog=document.createElement('dialog');
 dialog.id='slab-volume';dialog.setAttribute('aria-labelledby','volume-title');
 dialog.innerHTML=template;
 const $=s=>dialog.querySelector(s);
 $('#volume-title').textContent=region.name+(fold?' · Overturned branch':' · Depth uncertainty');
 const minDepth=fold?v.rows[0].depth:0,maxDepth=fold?v.rows.at(-1).depth:700;
 if(fold){
  dialog.classList.add('fold-view');
  $('.volume-key').innerHTML=`<i></i> ${Math.round(minDepth)} – ${Math.round(maxDepth)} km<span>Interpolated · 50 km contours</span>`;
  $('.terrain-view').insertAdjacentHTML('beforeend','<div class="fold-scale"></div>');
  $('.volume-controls label').firstChild.textContent='Depth ';
  $('[data-fit]').textContent='All';
  $('[data-export]').textContent='Save row ↓';
  $('footer').lastChild.textContent='Drag to rotate. Tap to probe. Gold traces one depth row. This interpolation stays separate from grid measurements.';
 }
 if(layer.cutoffNotice)$('header small').textContent+=' · LATER REFERENCE';
 const view=$('.terrain-view'),cut=$('#slab-cut'),probe=$('#slab-probe'),pin=$('.volume-pin');
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,earth.mobile?1.5:2));
 const canvas=renderer.domElement;
 canvas.tabIndex=0;
 canvas.setAttribute('aria-label','3D slab cutaway. Rotate with arrows, zoom with plus or minus, reset with Home.');
 view.prepend(canvas);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,1,50000);
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;controls.minZoom=.35;controls.maxZoom=12;
 const group=new THREE.Group();scene.add(group);
 const position=new THREE.BufferAttribute(v.positions,3);
 const gradient=new Float32Array(v.positions.length),tint=new THREE.Color();
 const stops=[0x51f1d1,0x199fd2,0x5558d2,0xb874fa].map(c=>new THREE.Color(c));
 for(let i=0;i<v.depths.length;i++){
  const t=THREE.MathUtils.clamp((v.depths[i]-minDepth)/(maxDepth-minDepth),0,1)*3,k=Math.min(2,Math.floor(t));
  tint.copy(stops[k]).lerp(stops[k+1],t-k).toArray(gradient,i*3);
 }
 const depthAttribute=new THREE.BufferAttribute(v.depths,1);
 function surface(indices,material){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',position);
  g.setAttribute('signedDepth',depthAttribute);
  g.setIndex(new THREE.BufferAttribute(indices,1));
  if(material.vertexColors)g.setAttribute('color',new THREE.BufferAttribute(gradient,3));
  g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,material);
  group.add(mesh);return g;
 }
 const skin=new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,shininess:26,specular:0x345777});
 const focusDepth={value:0};
 skin.onBeforeCompile=shader=>{
  shader.uniforms.focusDepth=focusDepth;
  shader.vertexShader='attribute float signedDepth; varying float km;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nkm=signedDepth;');
  shader.fragmentShader='uniform float focusDepth; varying float km;\n'+shader.fragmentShader
   .replace('#include <opaque_fragment>',`
     float spacing=max(0.001,fwidth(km));
     float interval=${fold?'50.':'100.'};
     float d=abs(mod(km+interval*.5,interval)-interval*.5)/spacing;
     float contour=(1.-smoothstep(.2,1.1,d))*(1.-smoothstep(12.,40.,spacing));
     float edge=1.-abs(dot(normal,normalize(vViewPosition)));
     outgoingLight+=vec3(.22,.53,.65)*(contour*.61+pow(clamp(edge,0.,1.),3.)*.65);
     ${fold?`float halo=abs(km-focusDepth);
     outgoingLight+=vec3(1.,.46,.05)*(.45*exp(-halo*.1)+1.5*exp(-halo/max(.7,spacing)));`:''}
     #include <opaque_fragment>
   `);
 };
 const bounds=surface(v.indices,skin),walls=fold?null:surface(v.sides,skin);
 if(fold){
  const points=new THREE.BufferGeometry();
  points.setAttribute('position',position);
  points.setAttribute('color',bounds.attributes.color);
  points.setIndex(fold.isolated);
  if(fold.isolated.length)group.add(new THREE.Points(points,new THREE.PointsMaterial({size:4,vertexColors:true,sizeAttenuation:false})));
 }
 scene.add(new THREE.HemisphereLight(0xe4f8ff,0x8b8ddb,1.55));
 const key=new THREE.DirectionalLight(0xfff6e1,2.2);key.position.set(-1,2,1);scene.add(key);
 const rim=new THREE.DirectionalLight(0x81cfff,1.8);rim.position.set(1,.3,-1);scene.add(rim);
 // Keep the radial coordinates, reorient the region into east, up, south in km.
 const up=new THREE.Vector3(...slabPosition(layer.center.lon,layer.center.lat,0));
 const east=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),up).normalize();
 const south=new THREE.Vector3().crossVectors(east,up);
 const basis=new THREE.Matrix4().makeBasis(east,up,south).transpose();
 group.quaternion.setFromRotationMatrix(basis);group.scale.setScalar(6371.0088);
 group.position.y=-6371.0088;group.updateMatrixWorld();
 const quake=comparison?addComparison(comparison,group,scene,dialog):null;
 if(quake){
  dialog.classList.add('event-comparison');
  $('[data-reset]').textContent='Quake';
  $('footer').lastChild.textContent='The ring marks the catalog hypocenter. Cyan marks the modeled point, visible through the gold uncertainty band. The nearest point can lie outside the slice. Distances exclude overturned branches and do not establish a connection to the slab.';
 }
 const cap=new THREE.BufferGeometry(),outline=new THREE.BufferGeometry();
 cap.setAttribute('position',position);outline.setAttribute('position',position);
 for(const geometry of [cap,outline]){
  const index=new THREE.BufferAttribute(new Uint32Array(fold?Math.max(...v.rows.map(r=>r.segments.length)):6*region.width),1);
  geometry.setIndex(index.setUsage(THREE.DynamicDrawUsage));
 }
 group.add(new THREE.Mesh(cap,new THREE.MeshBasicMaterial({color:0xffb151,side:THREE.DoubleSide})));
 const lines=new THREE.LineSegments(outline,new THREE.LineBasicMaterial({color:fold?0xffb22b:0xfff2b6,depthTest:!fold}));
 if(fold)cap.setDrawRange(0,0);
 lines.renderOrder=2;group.add(lines);
 const needle=new THREE.Group();scene.add(needle);
 const dot=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false}));
 const base=dot.clone(),stem=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,12),dot.material);
 for(const part of [dot,base,stem]){part.renderOrder=4;needle.add(part);}
 if(fold)base.visible=stem.visible=false;
 const north=$('.volume-compass'),screen=new THREE.Vector3();
 const scaleBar=$('.fold-scale');
 let columns,point,selected,span,frame=0,scanning=false,whole=false;
 function probeVisible(visible){
  needle.visible=visible;pin.hidden=!visible;$('.volume-readout').hidden=!visible;
  $('[data-node]').textContent=visible?'Inspect':'Probe';
  $('[data-node]').setAttribute('aria-label',visible?'Inspect source node':'Show grid probe');
 }
 function render(){
  const pixel=2*camera.top/(view.clientHeight*camera.zoom);
  if(scaleBar&&pixel>0&&Number.isFinite(pixel)){
   const limit=pixel*Math.min(view.clientWidth*.26,130),unit=10**Math.floor(Math.log10(limit));
   const km=unit*(limit>=5*unit?5:limit>=2*unit?2:1);
   scaleBar.style.width=km/pixel+'px';
   scaleBar.textContent=km+' km';
  }
  dot.scale.setScalar(4*pixel);base.scale.setScalar(4*pixel);
  stem.scale.x=stem.scale.z=1.4*pixel;
  quake?.update(camera,pixel,!needle.visible);
  renderer.render(scene,camera);presentDisplay(renderer);
  screen.copy(stem.position).project(camera);
  pin.style.left=(screen.x+1)*50+'%';pin.style.top=(1-screen.y)*50+'%';
  const a=controls.getAzimuthalAngle();
  north.style.transform='rotate('+Math.atan2(Math.sin(a),Math.cos(a)*Math.cos(controls.getPolarAngle()))+'rad)';
 }
 function resize(){
  const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
  if(fold)span=foldSpan(w,h);
  resizeDisplay(renderer,w,h,false);
  camera.top=span*Math.max(1,h/w);camera.bottom=-camera.top;
  camera.right=camera.top*w/h;camera.left=-camera.right;
  camera.updateProjectionMatrix();render();
 }
 const world=i=>new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(group.matrixWorld);
 function measureFold(){
  const row=v.rows[Number(cut.value)];
  const i=row.start+Number(probe.value);
  const [lon,lat,depth,strike,dip]=layer.supplement.subarray(9*i,9*i+5);
  point={i,lat,lon};selected=Number(probe.value)/(row.end-row.start-1||1);
  dot.position.copy(world(i));stem.position.copy(dot.position);
  const label=lat.toFixed(2)+'°, '+(((lon+540)%360)-180).toFixed(2)+'°';
  cut.setAttribute('aria-valuetext',depth.toFixed(2)+' km');
  probe.setAttribute('aria-valuetext',label);
  $('.volume-readout').innerHTML=`<span>${label}</span><strong>${depth.toFixed(2)} km</strong><span>Dip ${dip.toFixed(1)}° · Strike ${strike.toFixed(1)}°</span>`;
 }
 function measure(){
  if(fold)return measureFold();
  const i=columns[Number(probe.value)],k=v.nodes[i];
  selected=k%region.width;
  const lat=region.latitudeStart+Math.floor(k/region.width)*region.step;
  const lon=((region.longitudeStart+selected*region.step+540)%360)-180;
  point={lat,lon};
  const depth=cells[5*k],sd=cells[5*k+1];
  const coord=(x,a,b)=>Math.abs(x).toFixed(2)+'°'+(x<0?b:a);
  const location=coord(lat,'N','S')+' · '+coord(lon,'E','W');
  cut.setAttribute('aria-valuetext',coord(lat,'N','S'));
  probe.setAttribute('aria-valuetext',coord(lon,'E','W'));
  $('.volume-readout').innerHTML=`<span>${location}</span><strong>${depth.toFixed(1)} ± ${sd.toFixed(1)} km</strong><span>${(depth-sd).toFixed(1)} to ${(depth+sd).toFixed(1)} km</span>`;
  dot.position.copy(world(i));base.position.copy(world(i+v.count));
  stem.position.lerpVectors(dot.position,base.position,.5);
  stem.scale.y=dot.position.distanceTo(base.position);
  stem.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dot.position.clone().normalize());
 }
 function section(){
  const row=v.rows[Number(cut.value)];
  if(fold){
   focusDepth.value=row.depth;
   outline.index.array.set(row.segments);
   outline.index.needsUpdate=true;outline.setDrawRange(0,row.segments.length);
   probe.max=row.end-row.start-1;
   probe.value=Math.round((selected??.5)*Number(probe.max));
   measure();return;
  }
  bounds.setDrawRange(row.start,v.indices.length-row.start);
  walls.setDrawRange(row.cutWallStart,v.sides.length-row.cutWallStart);
  cap.index.array.set(row.cap);
  cap.index.needsUpdate=true;
  cap.setDrawRange(0,row.cap.length);
  outline.index.array.set(row.segments);
  for(let i=0;i<row.segments.length;i++)outline.index.array[row.segments.length+i]=row.segments[i]+v.count;
  outline.index.needsUpdate=true;
  outline.setDrawRange(0,2*row.segments.length);
  columns=[...new Set(row.segments)];
  probe.max=columns.length-1;
  probe.value=selected==null?Math.floor(columns.length/2):columns.reduce((best,i,j)=>
   Math.abs(v.nodes[i]%region.width-selected)<Math.abs(v.nodes[columns[best]]%region.width-selected)?j:best,0);
  measure();
 }
 $('[data-export]').onclick=()=>{
  stop();
  const row=v.rows[Number(cut.value)];
  const evidence=fold?{
   schema:'seismosphere.slab-fold-row.v1',region:region.id,source:layer.metadata.doi,
   supplement:region.supplement,receivedAt:layer.metadata.source.receivedAt,
   description:'CSV data rows counted from 1 after the header. Original longitude and positive depth retained. Missing fields are null. Display connectivity is interpolated and excludes the regular grid.',
   limits:foldLimits,encoding:layer.metadata.supplementEncoding,depthKm:row.depth,
   firstDataRow:row.start+1,probeDataRow:point.i+1,
   samples:Array.from({length:row.end-row.start},(_,j)=>Array.from(layer.supplement.subarray(9*(row.start+j),9*(row.start+j+1)))),
   edgeDataRows:row.segments.map(i=>i+1)
  }:{
   schema:'seismosphere.slab-slice.v1',region:region.id,source:layer.metadata.doi,
   gridSha256:region.sha256,receivedAt:layer.metadata.source.receivedAt,
   comparison:comparison?{...comparison,activeMeasure:shortest?'nearest':'vertical',method:'Vertical offset uses catalog depth minus Slab2 signed depth interpolated over the epicenter triangle in longitude and latitude. Positive means deeper. Nearest is Euclidean distance to the complete regional depth mesh at true scale on a 6371.0088 km sphere. Both exclude overturned supplements. Model SD describes depth uncertainty, not earthquake origin error. No causal interpretation.'}:undefined,
   description:'Slab2 grid, depth positive down in km. Bounds use ±1 PDF standard deviation. No supplementary branch points. Edges connect only complete source cells.',
   row:row.y,latitude:point.lat,probeColumn:selected,
   samples:columns.map(i=>{
    const k=v.nodes[i],column=k%region.width;
    return {column,longitude:((region.longitudeStart+column*region.step+540)%360)-180,
     depthKm:cells[5*k],pdfStandardDeviationKm:cells[5*k+1],upperKm:v.depths[i],lowerKm:v.depths[i+v.count]};
   }),
   edgeColumnPairs:Array.from({length:row.segments.length/2},(_,i)=>[v.nodes[row.segments[2*i]]%region.width,v.nodes[row.segments[2*i+1]]%region.width])
  };
  const a=document.createElement('a');
  a.download='Slab2-'+region.id+(fold?'-fold-'+row.depth+'km':'-row-'+row.y)+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(evidence,null,2)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 function cutBox(){
  const row=v.rows[Number(cut.value)],box=new THREE.Box3();
  for(const i of row.segments){box.expandByPoint(world(i));box.expandByPoint(world(i+v.count));}
  return box;
 }
 function foldSpan(w,h){
  return bounds.boundingSphere.radius*6371.0088*(h>w*.86?1.05:Math.max(.57,1.15*h/w));
 }
 function frameFold(side=false){
  bounds.computeBoundingSphere();
  const sphere=bounds.boundingSphere.clone().applyMatrix4(group.matrixWorld);
  const row=v.rows[0],axis=world(row.end-1).sub(world(row.start));
  axis.y=0;axis.normalize();
  const normal=new THREE.Vector3(-axis.z,0,axis.x);
  if(normal.z<0)normal.negate();
  const portrait=view.clientHeight>view.clientWidth*.86;
  const direction=side?normal:normal.multiplyScalar(portrait?.58:1).addScaledVector(axis,portrait?.78:.32);
  direction.y=side?0:.38;
  controls.target.copy(sphere.center);
  camera.position.copy(direction.normalize()).multiplyScalar(18000).add(controls.target);
  span=foldSpan(view.clientWidth,view.clientHeight);
  camera.zoom=1;controls.update();resize();
 }
 if(fold){
  const ray=new THREE.Raycaster(),mesh=group.children.find(o=>o.geometry===bounds);
  let start;
  canvas.addEventListener('pointerdown',e=>{start=e.isPrimary?[e.clientX,e.clientY]:null;});
  canvas.addEventListener('pointerup',e=>{
   if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
   const rect=canvas.getBoundingClientRect();
   ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
   const hit=ray.intersectObject(mesh,false)[0];if(!hit)return;
   stop();
   const {a,b,c}=hit.face;
   const i=[a,b,c].sort((j,k)=>world(j).distanceToSquared(hit.point)-world(k).distanceToSquared(hit.point))[0];
   cut.value=v.rows.findIndex(r=>i<r.end);
   const row=v.rows[Number(cut.value)];
   selected=(i-row.start)/(row.end-row.start-1||1);
   section();render();
  });
 }
 function frameCut(side=false){
  if(fold)return frameFold(side);
  whole=false;
  const box=cutBox();
  const size=box.getSize(new THREE.Vector3());
  span=Math.max(80,size.x*.69,size.y*.85);
  box.getCenter(controls.target);
  const direction=new THREE.Vector3(side?0:.22,side?.03:.42,1).normalize();
  if(!side)controls.target.addScaledVector(new THREE.Vector3(earth.mobile?0:.18,.20,-.14),span);
  camera.position.copy(direction).multiplyScalar(18000).add(controls.target);
  camera.zoom=1;controls.update();resize();
 }
 function frameQuake(side=false){
  whole=false;
  const {source,target}=quake;
  const distance=source.distanceTo(target);
  span=Math.max(35,distance*.87,comparison.result.sdKm*1.55+distance*.54);
  controls.target.lerpVectors(source,target,.5);
  camera.position.set(side?0:.28,side?0:.22,1).normalize().multiplyScalar(18000).add(controls.target);
  camera.zoom=1;controls.update();resize();
 }
 function moveCut(){
  if(fold){section();render();return;}
  if(!needle.visible){probeVisible(true);section();frameCut();return;}
  const previous=whole?null:stem.position.clone();
  section();
  if(previous){
   const delta=stem.position.clone().sub(previous);
   controls.target.add(delta);camera.position.add(delta);
  }
  render();
 }
 let shortest=false;
 if(quake)for(const button of $('.slab-measure-mode').children)button.onclick=()=>{
  stop();shortest=button.hasAttribute('data-nearest');quake.selectDistance(shortest);home();
 };
 function home(){
  if(fold){
   cut.max=v.rows.length-1;cut.value=Math.floor(v.rows.length*.45);
   selected=.5;section();frameFold();return;
  }
  const sample=comparison?.result??layer.selected?.sample;
  const start=shortest?Math.min(sample.row,Math.floor(comparison.nearest.triangle[0]/region.width)):
   sample?.row??v.rows[Math.floor(v.rows.length*.54)].y;
  cut.max=v.rows.length-1;
  cut.value=v.rows.reduce((best,row,j)=>Math.abs(row.y-start)<Math.abs(v.rows[best].y-start)?j:best,0);
  selected=sample?.probeColumn??sample?.column;section();
  if(quake){probeVisible(false);frameQuake();}else frameCut();
 }
 const scan=$('[data-sweep]');
 function stop(){
  cancelAnimationFrame(frame);scanning=false;scan.textContent='Scan';
 }
 scan.onclick=()=>{
  if(scanning){stop();return;}
  scanning=true;scan.textContent='Pause';
  let last=-1;
  const start=performance.now(),from=Number(cut.value)===v.rows.length-1?0:Number(cut.value);
  function tick(now){
   const next=Math.min(v.rows.length-1,from+Math.floor((now-start)*v.rows.length/20000));
   if(next!==last){
    cut.value=next;moveCut();last=next;
   }
   if(next===v.rows.length-1)stop();else frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 };
 cut.oninput=()=>{stop();moveCut();};
 probe.oninput=()=>{
  stop();measure();
  if(!needle.visible){probeVisible(true);frameCut();return;}
  screen.copy(stem.position).project(camera);
  if(Math.max(Math.abs(screen.x),Math.abs(screen.y))>.88){
   camera.position.add(stem.position).sub(controls.target);
   controls.target.copy(stem.position);controls.update();
  }
  render();
 };
 $('[data-side]').onclick=()=>{stop();if(!needle.visible)frameQuake(true);else frameCut(true);};
 $('[data-fit]').onclick=()=>{
  if(fold){stop();frameFold();return;}
  stop();probeVisible(true);whole=true;cut.value=0;section();
  bounds.computeBoundingSphere();
  const sphere=bounds.boundingSphere.clone().applyMatrix4(group.matrixWorld);
  span=sphere.radius*1.14;
  controls.target.copy(sphere.center);
  camera.position.set(.25,1,.38).normalize().multiplyScalar(18000).add(controls.target);
  camera.zoom=1;controls.update();resize();
 };
 $('[data-reset]').onclick=()=>{stop();home();};
 $('[data-node]').onclick=async()=>{
  stop();
  if(!needle.visible){probeVisible(true);frameCut();return;}
  dialog.close();
  if(fold){layer.inspectFold(point.i);return;}
  if(layer.inspectNode){await layer.inspectNode(point);return;}
  try{await layer.inspect(point);layer.dialog.querySelector('#slab-surface-detail').scrollIntoView({block:'nearest'});}
  catch(error){layer.status.textContent=error.message;}
 };
 $('header button').onclick=()=>dialog.close();
 canvas.onkeydown=e=>{
  if(e.key==='Home'){e.preventDefault();stop();home();return;}
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','=','-'].includes(e.key))return;
  e.preventDefault();
  const orbit=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  if(e.key==='ArrowUp')orbit.phi-=.14;
  if(e.key==='ArrowDown')orbit.phi+=.14;
  if(e.key==='ArrowLeft')orbit.theta-=.14;
  if(e.key==='ArrowRight')orbit.theta+=.14;
  if(e.key.length===1)camera.zoom=THREE.MathUtils.clamp(camera.zoom*(e.key==='-'?.85:1/.85),controls.minZoom,controls.maxZoom);
  camera.position.setFromSpherical(orbit.makeSafe()).add(controls.target);
  camera.updateProjectionMatrix();controls.update();render();
 };
 const observer=new ResizeObserver(resize);
 dialog.addEventListener('close',()=>{
  stop();observer.disconnect();controls.dispose();
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  renderer.dispose();renderer.forceContextLoss();dialog.remove();earth.needsFrame=true;
 },{once:true});
 const sidebar=document.createElement('div');
 sidebar.className='slab-sidebar';
 for(const node of [...dialog.children])if(node!==view)sidebar.append(node);
 dialog.append(sidebar);
 document.body.append(dialog);dialog.showModal();home();
 controls.addEventListener('change',render);observer.observe(view);
}
