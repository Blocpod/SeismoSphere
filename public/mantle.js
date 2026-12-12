import * as THREE from 'three';

const R=6371.0088,rad=Math.PI/180;
const clamp=THREE.MathUtils.clamp;
const layers=['Above lid','Mantle lid','Asthenosphere','Below model'];
const palette=['#83bcff','#58e7dc','#ffb564','#d8c6ff'];
const utc=time=>new Date(time).toISOString().slice(0,16).replace('T',' ')+' UTC';

export function vertical({lat,lon}){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Choose valid latitude and longitude.');
 return new THREE.Vector3(Math.cos(lat*rad)*Math.cos(lon*rad),Math.sin(lat*rad),-Math.cos(lat*rad)*Math.sin(lon*rad));
}
export function coordinates(v){
 return {lat:Math.atan2(v.y,Math.hypot(v.x,v.z))/rad,lon:Math.atan2(-v.z,v.x)/rad};
}
export function bearing(at,heading){
 const east=new THREE.Vector3(-Math.sin(at.lon*rad),0,-Math.cos(at.lon*rad));
 return vertical(at).cross(east).multiplyScalar(Math.cos(heading*rad)).addScaledVector(east,Math.sin(heading*rad));
}
export function advance(at,heading,km){
 const up=vertical(at),forward=bearing(at,heading);
 const next=coordinates(up.clone().multiplyScalar(Math.cos(km/R)).addScaledVector(forward,Math.sin(km/R)));
 const tangent=forward.multiplyScalar(Math.cos(km/R)).addScaledVector(up,-Math.sin(km/R));
 return {...next,heading:Math.atan2(tangent.dot(bearing(next,90)),tangent.dot(bearing(next,0)))/rad};
}
export function approach(event){
 const deep=event.depth>300;
 const p=advance(event,180,deep?180:80);
 const depth=clamp(event.depth+(deep?55:-25),0,800);
 const line=vertical(event).multiplyScalar(R-event.depth).addScaledVector(vertical(p),depth-R);
 return {...p,heading:p.heading+180,depth,pitch:Math.asin(line.normalize().dot(vertical(p)))/rad};
}
export function catalogSnapshot(events,asOf){
 return events.filter(e=>e.type==='earthquake'&&Number.isFinite(e.time)&&e.time<=asOf&&
  Number.isFinite(e.depth)&&e.depth>=0&&e.depth<R&&Number.isFinite(e.mag)&&
  Number.isFinite(e.lat)&&Math.abs(e.lat)<=90&&Number.isFinite(e.lon)&&Math.abs(e.lon)<=180)
  .map(({id,time,mag,depth,lat,lon,place})=>({id,time,mag,depth,lat,lon,place}));
}

// The two sides of the lid/asthenosphere contact coincide in LITHO1.0.
// Use one surface there to avoid z-fighting and double brightness.
export function makeBoundaries(nodes,faces,positions,kmPerUnit=1){
 const colors=[0x77b6ff,0x40f6db,0xff8c3f];
 return [0,1,3].map((level,i)=>{
  const g=new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(faces,1));
  g.setAttribute('position',new THREE.BufferAttribute(positions(nodes,level,1),3));
  const mat=new THREE.ShaderMaterial({
   uniforms:{tone:{value:new THREE.Color(colors[i])},kmPerUnit:{value:kmPerUnit}},
   side:THREE.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:`
    uniform float kmPerUnit;
    varying vec3 local,delta;
    void main(){
     local=position*6371.0088;
     vec4 eye=modelViewMatrix*vec4(position,1.);
     delta=eye.xyz*kmPerUnit;
     gl_Position=projectionMatrix*eye;
    }`,
   fragmentShader:`
    uniform vec3 tone;
    varying vec3 local,delta;
    float isoline(float value){
     float w=max(fwidth(value),0.0001);
     return (1.-smoothstep(0.,w*1.25,abs(fract(value+.5)-.5)))*(1.-smoothstep(.14,.48,w));
    }
    void main(){
     float distanceKm=length(delta);
     float depth=6371.0088-length(local);
     vec3 n=normalize(cross(dFdx(local),dFdy(local)));
     vec3 view=normalize(delta);
     vec3 eyeNormal=normalize(cross(dFdx(delta),dFdy(delta)));
     float grazing=1.-abs(dot(eyeNormal,view));
     float key=abs(dot(n,normalize(vec3(.76,.57,.32))));
     vec2 graticule=vec2(atan(-local.z,local.x),asin(clamp(normalize(local).y,-1.,1.)))*57.29578;
     float grid=max(isoline(graticule.x),isoline(graticule.y));
     float contour=isoline(depth/10.);
     float fade=exp(-distanceKm*.0028)*(1.-smoothstep(900.,1350.,distanceKm));
     float body=.06+.15*key+.125*grazing+.04*cos(depth*.628318);
     vec3 lit=tone*(body+.38*contour+.17*grid+.42*pow(grazing,6.));
     gl_FragColor=vec4(lit+vec3(.07)*grid,fade*.84);
     #include <colorspace_fragment>
    }`
  });
  const mesh=new THREE.Mesh(g,mat);
  mesh.scale.setScalar(R);
  mesh.updateMatrixWorld();
  return mesh;
 });
}

export function sampleColumn(meshes,at,previous){
 const ray=new THREE.Raycaster(new THREE.Vector3(),vertical(at));
 return meshes.map((mesh,i)=>{
  // Most steps remain on the same triangle. Try that triangle before
  // searching all 81,920 faces, without approximating the radial depth.
  const g=mesh.geometry;
  let hit;
  if(previous){
   g.setDrawRange(previous[i].face*3,3);
   try{hit=ray.intersectObject(mesh,false)[0];}finally{g.setDrawRange(0,Infinity);}
  }
  hit??=ray.intersectObject(mesh,false)[0];
  if(!hit)throw Error('No model facet intersects this location.');
  return {depth:R-hit.distance,face:hit.faceIndex,nodes:[hit.face.a+1,hit.face.b+1,hit.face.c+1]};
 });
}

export function slabLines(features,kmPerUnit=1){
 const vertices=[];
 for(const f of features){
  const depth=f.properties.depth;
  if(!Number.isFinite(depth)||depth<0||depth>=R)continue;
  for(const line of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates){
   let previous;
   for(const [lon,lat] of line){
    const point=vertical({lat,lon:clamp(lon,-180,180)}).multiplyScalar(R-depth);
    if(previous)vertices.push(previous.x,previous.y,previous.z,point.x,point.y,point.z);
    previous=point;
   }
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 return new THREE.LineSegments(g,new THREE.ShaderMaterial({
  uniforms:{kmPerUnit:{value:kmPerUnit}},
  transparent:true,depthWrite:false,depthTest:false,
  vertexShader:`
   uniform float kmPerUnit;
   varying float alpha;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    alpha=.94*(1.-smoothstep(230.,1250.,length(p.xyz)*kmPerUnit));
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   varying float alpha;
   void main(){gl_FragColor=vec4(.77,.63,1.,alpha);}
  `
 }));
}

export function ruler(event){
 const up=vertical(event),east=bearing(event,90),north=bearing(event,0);
 const p=[],ticks=[];
 const point=d=>up.clone().multiplyScalar(R-d);
 p.push(point(0),point(800));
 for(let d=0;d<=800;d+=10){
  const width=d%100===0?11:d%50===0?6:2;
  p.push(point(d),point(d).addScaledVector(east,width));
  if(d%100===0)ticks.push({d,position:point(d).addScaledVector(east,width+2)});
 }
 // Concentric guides are Euclidean distances in the hypocenter's tangent plane.
 for(const radius of [25,50,100]){
  let prev;
  for(let i=0;i<=180;i++){
   const angle=2*Math.PI*i/180;
   const v=point(event.depth).addScaledVector(east,radius*Math.cos(angle)).addScaledVector(north,radius*Math.sin(angle));
   if(prev&&i%4!==0)p.push(prev,v);
   prev=v;
  }
 }
 const lines=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p),
  new THREE.LineBasicMaterial({color:0xc8ecff,transparent:true,opacity:.64,depthTest:false,depthWrite:false}));
 lines.renderOrder=3;
 return {lines,ticks};
}

export function markers(events,kmPerUnit=1){
 const geometry=new THREE.BufferGeometry();
 const positions=[],sizes=[];
 for(const event of events){
  positions.push(...vertical(event).multiplyScalar(R-event.depth).toArray());
  sizes.push(clamp(Math.pow(10,(event.mag-4)*.14),.45,3));
 }
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('strength',new THREE.Float32BufferAttribute(sizes,1));
 return new THREE.Points(geometry,new THREE.ShaderMaterial({
  uniforms:{pixels:{value:1},chosen:{value:-1},kmPerUnit:{value:kmPerUnit}},
  transparent:true,depthTest:false,depthWrite:false,
  vertexShader:`
   uniform float pixels,kmPerUnit;
   uniform int chosen;
   attribute float strength;
   varying float focus,alpha;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    float d=length(p.xyz)*kmPerUnit;
    focus=gl_VertexID==chosen?1.:0.;
    alpha=(1.-smoothstep(680.,1250.,d))*(.5+focus*.5);
    gl_PointSize=pixels*(focus*48.+clamp(3400.*strength/max(90.,d),7.,38.));
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   varying float focus,alpha;
   void main(){
    float r=length(gl_PointCoord*2.-1.);
    float rim=exp(-abs(r-.55)*42.)+focus*.7*exp(-abs(r-.78)*37.);
    vec3 ink=mix(vec3(.96,.87,1.),vec3(1.,.3,.45),smoothstep(.08,.32,r));
    gl_FragColor=vec4(ink,alpha*min(1.,rim+1.65*exp(-r*r*11.)));
   }`
 }));
}

export function openMantle(source,anchor,positions,eventId){
 const {earth,nodes,faces,metadata}=source;
 const asOf=earth.asOf,events=catalogSnapshot(earth.events,asOf);
 const selected=events.find(e=>e.id===(eventId??earth.selected?.id));
 if(eventId&&!selected)throw Error('This earthquake is outside the current filtered catalog.');
 const start=anchor??selected??coordinates(earth.camera.position);
 const normal=vertical(start);
 const nearby=events.map(event=>({event,km:R*normal.angleTo(vertical(event))}))
  .filter(row=>row.km<=1200).sort((a,b)=>a.km-b.km);
 const meshes=makeBoundaries(nodes,faces,positions);
 let at={lat:start.lat,lon:start.lon,heading:0},column=sampleColumn(meshes,at);
 const lid=()=>.5*(column[0].depth+column[1].depth);
 const astheno=()=>.5*(column[1].depth+column[2].depth);
 const initial=astheno();
 let depth=initial,pitch=-3,frame=0,flight,drag,focus=null,guide,slabs;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(74,1,.07,1400);
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<700?1.5:2));
 const points=markers(events);
 points.material.uniforms.pixels.value=renderer.getPixelRatio();
 points.renderOrder=4;
 scene.add(...meshes,points);
 const dialog=document.createElement('dialog');
 dialog.id='mantle-view';dialog.setAttribute('aria-labelledby','mantle-title');
 dialog.innerHTML=`
 <header><div><span class="eyebrow">LITHO1.0 &nbsp; / &nbsp; TRUE DEPTH 1×</span><h2 id="mantle-title">Inside the mantle</h2></div>
 <button class="icon-btn" aria-label="Exit mantle" autofocus>×</button></header>
 <div class="mantle-frame">
   <div class="mantle-alt"><small>CAMERA DEPTH</small><strong></strong><span></span></div>
   <div class="mantle-compass"></div><div class="mantle-sight"></div>
   <div class="mantle-target" hidden></div>
   <div class="mantle-location"></div>
 </div>
 <section>
  <div class="mantle-move"><button data-step="-50" aria-label="Move backward 50 km">−50 km</button>
   <button data-home>Reset</button><button data-step="50" aria-label="Move forward 50 km">+50 km</button></div>
  <label class="mantle-slide">Camera depth · km<input type="range" min="0" max="800" step=".1" aria-label="Camera depth in kilometers"></label>
  <div class="mantle-jumps"><button data-lid>Mantle lid</button><button data-asth>Asthenosphere</button><button data-scan>Descend</button></div>
  <div class="mantle-key"></div>
  <label class="mantle-scale"><input type="checkbox" disabled checked>Depth ruler &amp; range rings</label>
  <label class="mantle-select">Earthquakes within 1,200 km of entry<select aria-label="Fly to earthquake"></select></label>
  <output></output>
  <p class="mantle-tips">Tap a pink earthquake to fly to it. Drag to look around. Move along your heading with ±50 km or W / S. Arrow keys turn the camera.</p>
  <details><summary>Model, snapshot &amp; export</summary>
  <p>Static reference surfaces with 1° grid lines and 10 km depth contours. Depths intersect the displayed flat triangles between source nodes. Transparency and color are illustrative. Camera position and hypocenters use a 6,371.0088 km reference sphere.</p>
  <p>Violet lines show USGS Slab2 depth contours (Hayes et al., 2018). The ruler follows the selected epicenter down in 10 km steps. Dashed rings mark 25, 50 and 100 km in the tangent plane at the hypocenter.</p>
  <p class="mantle-date"></p><a class="secondary" download="seismosphere-mantle.json">Export view data</a>
  </details>
 </section>`;
 const get=s=>dialog.querySelector(s),stage=get('.mantle-frame'),range=get('input'),select=get('select');
 const canvas=renderer.domElement;
 canvas.tabIndex=0;canvas.setAttribute('role','group');canvas.setAttribute('aria-label','Mantle camera. Arrow keys turn. W and S move by 50 km.');
 stage.prepend(canvas);
 get('.mantle-date').textContent=metadata.citation+' · Filtered catalog snapshot '+(Number.isFinite(asOf)?utc(asOf):'unavailable')+'. Distant events fade out at 1,250 km from the camera.';
 select.add(new Option(nearby.length?'Fly to a hypocenter · '+nearby.length:'No matching earthquakes',''));
 select.disabled=!nearby.length;
 for(const {event:e,km} of nearby)select.add(new Option('M'+e.mag.toFixed(1)+' · '+e.depth.toFixed(1)+' km deep · '+(e.place||e.id)+' · '+Math.round(km)+' km away',e.id));
 const key=get('.mantle-key');
 const labels=['Lid top','Lid base','Asthenosphere base'];
 for(const [i,label] of labels.entries()){
  const row=document.createElement('label');
  row.style.setProperty('--ink',palette[i]);
  const box=document.createElement('input');box.type='checkbox';box.checked=true;
  box.onchange=()=>{meshes[i].visible=box.checked;draw();};
  row.append(box,label,document.createElement('b'));key.append(row);
 }
 const sight=get('.mantle-target'),projection=new THREE.Vector3();
 const origin=new THREE.Vector3();
 function pick(e){
  const box=canvas.getBoundingClientRect();
  const p=points.geometry.attributes.position;
  let nearest=null,best=e.pointerType==='touch'?22:15;
  for(let i=0;i<p.count;i++){
   origin.fromBufferAttribute(p,i);
   if(origin.distanceTo(camera.position)>=1250)continue;
   origin.project(camera);
   if(Math.abs(origin.z)>1||Math.abs(origin.x)>1||Math.abs(origin.y)>1)continue;
   const d=Math.hypot((origin.x+1)*box.width/2+box.left-e.clientX,(1-origin.y)*box.height/2+box.top-e.clientY);
   if(d<best){best=d;nearest=events[i];}
  }
  if(nearest){
   if(!nearby.some(row=>row.event===nearest)){
    const km=R*normal.angleTo(vertical(nearest));
    nearby.push({event:nearest,km});
    select.disabled=false;
    select.add(new Option('Picked · M'+nearest.mag.toFixed(1)+' · '+(nearest.place||nearest.id),nearest.id));
    select.options[0].text='Fly to a hypocenter · '+nearby.length;
    get('.mantle-select').firstChild.nodeValue='Earthquakes near entry and picked events';
   }
   choose(nearest);
  }
 }
 const scale=get('.mantle-scale input');
 scale.onchange=draw;
 const slab=document.createElement('label');
 slab.style.setProperty('--ink',palette[3]);
 slab.innerHTML='<input type="checkbox" checked disabled>Slab2 contours<b>Loading…</b>';
 key.append(slab);
 function draw(){
  const up=vertical(at),forward=bearing(at,at.heading);
  camera.position.copy(up).multiplyScalar(R-depth);
  camera.up.copy(up);
  camera.lookAt(forward.multiplyScalar(Math.cos(pitch*rad)).addScaledVector(up,Math.sin(pitch*rad)).add(camera.position));
  if(guide)guide.lines.visible=scale.checked;
  renderer.render(scene,camera);
  const slot=column.filter(hit=>depth>=hit.depth).length;
  get('.mantle-alt strong').textContent=depth.toFixed(1)+' km';
  get('.mantle-alt span').textContent=layers[slot];
  get('.mantle-alt').style.color=palette[slot];
  get('.mantle-compass').textContent=String((Math.round(at.heading)%360+360)%360).padStart(3,'0')+'°  /  '+Math.round(pitch)+'°';
  get('.mantle-location').textContent=at.lat.toFixed(3)+'° lat  ·  '+at.lon.toFixed(3)+'° lon';
  range.value=depth;
  range.setAttribute('aria-valuetext',depth.toFixed(1)+' km · '+layers[slot]);
  for(const [i,hit] of column.entries())key.children[i].lastChild.textContent=hit.depth.toFixed(2)+' km';
  get('[data-lid]').disabled=column[1].depth-column[0].depth<.001;
  sight.hidden=true;
  if(focus){
   let last=-Infinity;
   for(const tick of guide.ticks){
    const v=projection.copy(tick.position).project(camera);
    tick.label.hidden=!scale.checked||Math.abs(v.z)>=1||Math.abs(v.x)>.69||Math.abs(v.y)>.83||
      Math.abs(v.y-last)*stage.clientHeight/2<22;
    if(!tick.label.hidden){
     last=v.y;
     tick.label.style.left=(50+50*v.x)+'%';tick.label.style.top=(50-50*v.y)+'%';
    }
   }
   projection.copy(vertical(focus)).multiplyScalar(R-focus.depth);
   const distance=camera.position.distanceTo(projection);
   projection.project(camera);
   if(distance<1250&&Math.abs(projection.z)<1&&Math.abs(projection.x)<.8&&Math.abs(projection.y)<.75){
    sight.hidden=false;sight.textContent='M'+focus.mag.toFixed(1)+' · '+focus.depth.toFixed(1)+' km deep';
    sight.style.left=(50+50*projection.x)+'%';sight.style.top=(50-50*projection.y)+'%';
   }
  }
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;flight=null;
  get('[data-scan]').textContent=earth.reduced?'Below lid':'Descend';
 }
 function setPosition(next){
  column=sampleColumn(meshes,next,column);at=next;
 }
 function travel(to,duration=950){
  stop();
  const from={...at,depth,pitch},begin=performance.now();
  const a=vertical(from),b=vertical(to),arc=a.angleTo(b);
  const rotation=new THREE.Quaternion().setFromUnitVectors(a,b);
  const turn=THREE.MathUtils.euclideanModulo(to.heading-from.heading+180,360)-180;
  function step(now){
   const t=earth.reduced?1:clamp((now-begin)/duration,0,1),u=t*t*(3-2*t);
   if(arc>1e-8){
    const dir=a.clone().applyQuaternion(new THREE.Quaternion().slerp(rotation,u));
    setPosition({...coordinates(dir),heading:from.heading+turn*u});
   }else at.heading=from.heading+turn*u;
   depth=THREE.MathUtils.lerp(from.depth,to.depth,u);
   pitch=THREE.MathUtils.lerp(from.pitch,to.pitch,u);
   draw();
   if(t<1)frame=requestAnimationFrame(step);else stop();
  }
  flight=to;get('[data-scan]').textContent='Stop';
  step(begin);
 }
 function dive(target){travel({...at,depth:target,pitch:-3});}
 function move(km){travel({...advance(at,at.heading,km),depth,pitch},350);}
 function turn(yaw,tilt){stop();at.heading+=yaw;pitch=clamp(pitch+tilt,-88,88);draw();}
 function choose(e){
  if(guide){
   scene.remove(guide.lines);guide.lines.geometry.dispose();guide.lines.material.dispose();
   for(const tick of guide.ticks)tick.label.remove();
   guide=null;
  }
  scale.disabled=!e;
  focus=e??null;points.material.uniforms.chosen.value=events.indexOf(e);
  select.value=e?.id??'';
  get('output').textContent=e?(e.place||e.id)+' · M'+e.mag.toFixed(1)+' · '+e.depth.toFixed(1)+' km deep · '+utc(e.time):'';
  if(!e){draw();return;}
  guide=ruler(e);scene.add(guide.lines);
  for(const tick of guide.ticks){
   tick.label=document.createElement('div');tick.label.className='mantle-tick';
   tick.label.textContent=tick.d+' km';stage.append(tick.label);
  }
  travel(approach(e),1650);
 }
 select.onchange=()=>{stop();choose(nearby.find(r=>r.event.id===select.value)?.event);};
 range.oninput=()=>{stop();depth=Number(range.value);draw();};
 get('[data-lid]').onclick=()=>dive(lid());
 get('[data-asth]').onclick=()=>dive(astheno());
 get('[data-scan]').onclick=()=>{
  if(flight){stop();return;}
  if(!earth.reduced)depth=0;
  travel({...at,depth:column[2].depth+30,pitch:-12},8500);
 };
 get('[data-home]').onclick=()=>{stop();choose(null);travel({lat:start.lat,lon:start.lon,heading:0,depth:initial,pitch:-3});};
 dialog.querySelectorAll('[data-step]').forEach(button=>button.onclick=()=>move(Number(button.dataset.step)));
 canvas.onpointerdown=e=>{
  if(!e.isPrimary)return;
  stop();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,moved:false};
 };
 canvas.onlostpointercapture=()=>{drag=null;};
 canvas.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  if(!drag.moved&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<5)return;
  turn((drag.x-e.clientX)*.3,(e.clientY-drag.y)*.3);
  drag={x:e.clientX,y:e.clientY,moved:true};
 };
 canvas.onpointerup=e=>{
  if(!drag||!e.isPrimary)return;
  if(!drag.moved&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<5)pick(e);
  drag=null;
 };
 canvas.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  const op={ArrowUp:()=>turn(0,6),ArrowDown:()=>turn(0,-6),ArrowLeft:()=>turn(-10,0),ArrowRight:()=>turn(10,0),w:()=>move(50),s:()=>move(-50)}[e.key];
  if(op){e.preventDefault();if(!e.repeat||e.key.startsWith('Arrow'))op();}
 };
 let url;
 get('a').onclick=e=>{
  stop();
  const record={model:metadata,asOf,depthScale:1,radiusKm:R,camera:{...at,depthKm:depth,pitch},entry:{lat:start.lat,lon:start.lon},
   surfaces:column.map((hit,i)=>({name:labels[i],depthKm:hit.depth,faceIndex:hit.face,nodeIds:hit.nodes,visible:meshes[i].visible})),
   selected:focus,events,selectionRadiusKm:1200,slabs:slabs?.visible?earth.geology.provenance:null,
   ruler:focus&&scale.checked?{intervalKm:10,tangentRadiiKm:[25,50,100]}:null,
   policy:'Snapshot of filtered earthquakes at entry. Surface depths intersect display triangles. Face indices start at zero and node IDs start at one.'};
  if(url)URL.revokeObjectURL(url);
  e.currentTarget.href=url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
 };
 const resize=new ResizeObserver(()=>{
  if(!dialog.open)return;
  const w=stage.clientWidth,h=stage.clientHeight;
  if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw();
 });
 get('.icon-btn').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  stop();resize.disconnect();if(url)URL.revokeObjectURL(url);
  for(const obj of scene.children){obj.geometry.dispose();obj.material.dispose();}
  renderer.dispose();renderer.forceContextLoss();dialog.remove();
  source.diving=false;earth.needsFrame=true;
 };
 document.body.append(dialog);dialog.showModal();source.diving=true;
 resize.observe(stage);
 earth.geology.load().then(()=>{
  if(!dialog.open)return;
  slabs=slabLines(earth.geology.features);slabs.renderOrder=2;scene.add(slabs);
  slab.lastChild.textContent='USGS';slab.firstChild.disabled=false;
  slab.firstChild.onchange=()=>{slabs.visible=slab.firstChild.checked;draw();};
  draw();
 }).catch(()=>{slab.lastChild.textContent='Unavailable';slab.firstChild.checked=false;});
 if(!anchor&&selected)choose(selected);
 else if(!earth.reduced){depth=0;travel({...at,depth:initial,pitch},1800);}
 else stop();
}
