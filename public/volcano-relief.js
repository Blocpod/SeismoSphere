import * as THREE from 'three';
import {OrbitControls} from '/vendor/OrbitControls.js';
import {terrainPlan,fillTerrain,terrainHeight} from './terrain-profile.js';
import {clusterMaterial} from './swarm-view.js';
import {eventColor} from './event-colors.js';
import {regionalManifest,loadTiles} from './regional-grid.js';
import {resizeDisplay,presentDisplay} from './webgl-display.js';

// Bake sky visibility and a northwest key light into the static mesh once per site.
// Distances and heights are in displayed km, with the same gain as the surface.
function hillshade(heights,stride,spacing){
 const shade=new Float32Array(heights.length);
 for(let i=0;i<heights.length;i++){
   const row=Math.floor(i/stride),col=i%stride;
   let occlusion=0,shadow=0;
   for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){
     if(!dr&&!dc)continue;
     const step=spacing*(dr&&dc?Math.SQRT2:1);
     let horizon=0;
     for(const d of [1,2,4,7,11,16,22,30]){
       const r=row+dr*d,c=col+dc*d;
       if(r<0||r>=stride||c<0||c>=stride)break;
       horizon=Math.max(horizon,(heights[r*stride+c]-heights[i])*.003/(step*d));
     }
     occlusion+=horizon/Math.sqrt(1+horizon*horizon);
     if(dr===-1&&dc===-1)shadow=THREE.MathUtils.smoothstep(horizon,.34,.58);
   }
   shade[i]=(1-.54*shadow)*Math.max(.35,1-occlusion*.17);
 }
 return new THREE.BufferAttribute(shade,1);
}

function reliefMaterial(){
 return new THREE.ShaderMaterial({
  side:THREE.DoubleSide,
  vertexShader:`
   attribute float visibility;
   varying vec3 slope;
   varying float sky;
   varying float heightKm;
   void main(){
     heightKm=position.y/3.;sky=visibility;
     slope=normal;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying float heightKm;
   varying vec3 slope;
   varying float sky;
   void main(){
     float h=heightKm;
     float px=max(.0001,fwidth(h));
     float water=1.-smoothstep(-.012,.01,h);
     vec3 n=normalize(slope);
     float light=clamp(dot(n,normalize(vec3(-.7,.46,-.7))),0.,1.);
     vec3 sea=mix(vec3(.002,.016,.072),vec3(.01,.29,.36),exp(min(h,0.)/1.35));
     vec3 land=mix(vec3(.02,.21,.115),vec3(.36,.21,.115),smoothstep(0.,2.6,h));
     land=mix(land,vec3(.89,.92,1.),smoothstep(2.7,5.1,h));
     float bounce=max(0.,dot(n,normalize(vec3(.6,.18,.75))));
     vec3 tint=mix(land,sea,water)*(.21+1.66*light)*sky;
     tint+=vec3(.015,.072,.12)*bounce*sky;
     float dist=abs(fract(h*2.+.5)-.5)/2.;
     float contours=(1.-smoothstep(.08,.95,dist/px))*(1.-smoothstep(.07,.21,px));
     float shore=1.-smoothstep(.1,1.1,abs(h)/px);
     tint+=vec3(.15,.72,.92)*(.19*contours+.48*shore);
     gl_FragColor=vec4(tint,1.);
     #include <colorspace_fragment>
   }`
 });
}

export function volcanoRelief(host,earth,onPick){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
 const canvas=renderer.domElement;host.prepend(canvas);
 canvas.tabIndex=0;canvas.setAttribute('aria-label','3D volcanic terrain. Drag to rotate or use arrow keys. Scroll or pinch to zoom. Home resets the view.');
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,1400);
 const orbit=new OrbitControls(camera,canvas);
 orbit.enablePan=false;orbit.minPolarAngle=.06;orbit.maxPolarAngle=1.46;orbit.minZoom=.72;orbit.maxZoom=4;
 const status=host.querySelector('output'),caption=host.querySelector('small');
 const north=host.querySelector('.vd-north');
 let task,pin,pulse,frame,previous=0,selected;
 let mesh,markers,ring,points=[],current,press;
 const gold=new THREE.Color(0xffde86);
 function draw(){
   if(!host.clientWidth||!host.clientHeight)return;
   const w=host.clientWidth,h=host.clientHeight;
   resizeDisplay(renderer,w,h,false,true);
   const theta=orbit.getAzimuthalAngle();
   north.style.transform='rotate('+Math.atan2(Math.sin(theta),Math.cos(theta)*Math.cos(orbit.getPolarAngle()))+'rad)';
   const size=Math.max(58,75*h/w);
   Object.assign(camera,{left:-size*w/h,right:size*w/h,top:size,bottom:-size});
   camera.updateProjectionMatrix();
   if(ring?.visible){
     ring.quaternion.copy(camera.quaternion);
     ring.scale.setScalar(2*size/(h*camera.zoom));
   }
   renderer.render(scene,camera);presentDisplay(renderer);
 }
 function select(id){
   current=id;
   if(!ring)return;
   const index=points.findIndex(p=>p.row.id===id);
   ring.visible=index>=0;
   if(ring.visible)ring.position.fromBufferAttribute(markers.geometry.attributes.position,index);
   draw();
 }
 function earthquakes(rows,id){
   if(rows===points&&id===current)return;
   points=rows;current=id;
   if(!mesh)return;
   if(markers){
     scene.remove(markers);markers.geometry.dispose();markers.material.dispose();markers=null;
   }
   if(points.length){
     const {plan,heights}=mesh;
     const {material,sizes}=clusterMaterial(points,renderer.getPixelRatio()*.78);
     const geo=new THREE.BufferGeometry().setFromPoints(points.map(p=>
       new THREE.Vector3(p.x,.003*terrainHeight(plan,heights,p),p.z)));
     geo.setAttribute('diameter',sizes);
     geo.setAttribute('color',new THREE.Float32BufferAttribute(points.flatMap(p=>new THREE.Color(eventColor(p.row,'depth')).toArray()),3));
     markers=new THREE.Points(geo,material);markers.renderOrder=1;scene.add(markers);
   }
   select(id);
 }
 canvas.onpointerdown=e=>{press=e.isPrimary&&e.button===0?e:null;};
 canvas.onpointercancel=()=>press=null;
 canvas.onpointermove=e=>{if(press&&Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)>6)press=null;};
 canvas.onpointerup=e=>{
   if(!markers||press?.pointerId!==e.pointerId||Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)>6)return;
   press=null;
   const rect=canvas.getBoundingClientRect(),p=new THREE.Vector3();
   let closest=e.pointerType==='touch'?22:12,index=-1;
   for(let i=0;i<points.length;i++){
     p.fromBufferAttribute(markers.geometry.attributes.position,i).project(camera);
     if(Math.max(Math.abs(p.x),Math.abs(p.y))>1)continue;
     const d=Math.hypot(rect.left+(1+p.x)*rect.width/2-e.clientX,rect.top+(1-p.y)*rect.height/2-e.clientY);
     if(d<closest){closest=d;index=i;}
   }
   onPick(points[index]?.row.id??'');
 };
 function home(){
   camera.position.set(53,93,150);camera.zoom=1;orbit.target.set(0,-10,0);orbit.update();draw();
 }
 canvas.onkeydown=e=>{
   if(e.key==='Home'){e.preventDefault();home();return;}
   if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','=','-'].includes(e.key))return;
   e.preventDefault();
   const s=new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
   if(e.key==='ArrowLeft')s.theta-=.15;
   if(e.key==='ArrowRight')s.theta+=.15;
   if(e.key==='ArrowDown')s.phi+=.14;
   if(e.key==='ArrowUp')s.phi-=.14;
   if(e.key.length===1)camera.zoom=THREE.MathUtils.clamp(camera.zoom*(e.key==='-'?.84:1/.84),orbit.minZoom,orbit.maxZoom);
   camera.position.setFromSpherical(s).add(orbit.target);orbit.update();draw();
 };
 const observer=new ResizeObserver(draw);observer.observe(host);
 orbit.addEventListener('change',draw);
 host.querySelector('button').onclick=home;
 function tick(now){
   if(!selected?.pulse||earth.reduced||earth.scientific||document.hidden||earth.terrainOpen){stop();return;}
   if(now-previous>=39){
     previous=now;
     const t=(now%3600)/3600;
     pulse.scale.setScalar(1+4*t);pulse.material.opacity=(1-t)*.88;
     pin.rotation.y=now*.00095;draw();
   }
   frame=requestAnimationFrame(tick);
 }
 function stop(){
   cancelAnimationFrame(frame);frame=0;
   if(pulse){pulse.visible=false;draw();}
 }
 function motion(){
   if(!pulse)return;
   if(!selected?.pulse||earth.reduced||earth.scientific||document.hidden||earth.terrainOpen){if(frame)stop();return;}
   if(!frame){pulse.visible=true;frame=requestAnimationFrame(tick);}
 }
 document.addEventListener('visibilitychange',motion);
 function clean(){
   task?.abort();task=null;cancelAnimationFrame(frame);frame=0;
   scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
   scene.clear();pin=pulse=null;
   mesh=markers=ring=press=null;points=[];current='';
 }
 async function show(item,rows,id){
   if(selected?.row.lat===item.row.lat&&selected.row.lon===item.row.lon&&selected.color===item.color){
     selected=item;earthquakes(rows,id);motion();return;
   }
   clean();selected=item;draw();
   points=rows;current=id;
   status.textContent='Loading ETOPO terrain…';caption.textContent='';
   task=new AbortController();
   const {signal}=task,regional=earth.relief.regional;
   try{
     const manifest=regional.manifest??await regionalManifest(signal);
     signal.throwIfAborted();
     const p=terrainPlan({...item.center,blockWidth:104,interpolate:true},104);
     const cache=new Map(),ids=[...p.tiles.keys()];
     for(const id of ids)if(regional.cache.has(id))cache.set(id,regional.cache.get(id));
     await loadTiles(ids,manifest,cache,signal);
     signal.throwIfAborted();
     const heights=new Float32Array(p.stride**2);
     for(const id of ids)fillTerrain(heights,p.tiles.get(id),cache.get(id),p.interpolate);
     const geo=new THREE.PlaneGeometry(p.width,p.width,p.steps,p.steps);
     geo.rotateX(-Math.PI/2);
     const pos=geo.attributes.position;
     for(let i=0;i<heights.length;i++)pos.setY(i,heights[i]*.003);
     geo.computeVertexNormals();
     geo.setAttribute('visibility',hillshade(heights,p.stride,p.spacing));
     const surface=new THREE.Mesh(geo,reliefMaterial());scene.add(surface);
     const rim=[],base=[],wall=[],indices=[];
     const n=p.steps,s=p.stride;
     for(let j=0;j<=4*n;j++){
       const i=j<=n?j:j<=2*n?n+(j-n)*s:j<=3*n?s*s-1-(j-2*n):(4*n-j)*s;
       const a=pos.getX(i),b=pos.getY(i),c=pos.getZ(i);
       rim.push(a,b,c);base.push(a,-36,c);wall.push(a,b,c,a,-36,c);
       if(j<4*n)indices.push(2*j,2*j+1,2*j+2,2*j+1,2*j+3,2*j+2);
     }
     const edge=new THREE.BufferGeometry(),side=new THREE.BufferGeometry(),foot=new THREE.BufferGeometry();
     foot.setAttribute('position',new THREE.Float32BufferAttribute(base,3));
     scene.add(new THREE.Line(foot,new THREE.LineBasicMaterial({color:0x65d7fb,transparent:true,opacity:.35})));
     edge.setAttribute('position',new THREE.Float32BufferAttribute(rim,3));
     side.setAttribute('position',new THREE.Float32BufferAttribute(wall,3));side.setIndex(indices);
     scene.add(new THREE.Line(edge,new THREE.LineBasicMaterial({color:0x83dcff,transparent:true,opacity:.7})),
       new THREE.Mesh(side,new THREE.ShaderMaterial({side:THREE.DoubleSide,
         vertexShader:'varying float y; void main(){ y=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
         fragmentShader:'varying float y; void main(){ float t=smoothstep(-36.,10.,y); gl_FragColor=vec4(mix(vec3(.012,.03,.074),vec3(.12,.40,.51),t*t),1.); }'})));
     const elevation=heights[Math.floor(heights.length/2)];
     const y=elevation*.003;
     const stem=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,y,0),new THREE.Vector3(0,y+11,0)]);
     const tint=new THREE.Color(item.color);
     scene.add(new THREE.Line(stem,new THREE.LineBasicMaterial({color:gold,transparent:true,depthTest:false})));
     pin=new THREE.Mesh(new THREE.OctahedronGeometry(2.65),new THREE.MeshStandardMaterial({color:tint,emissive:tint,emissiveIntensity:.4,roughness:.3,transparent:true,depthTest:false}));
     pin.position.y=y+11;pin.renderOrder=3;
     const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(-2,3,1);scene.add(light,pin);
     for(const animated of [false,true]){
       const ring=new THREE.Mesh(new THREE.RingGeometry(animated?2.84:2.25,3,64),new THREE.MeshBasicMaterial({
         color:tint,transparent:true,depthTest:false,side:THREE.DoubleSide,depthWrite:false}));
       ring.rotation.x=-Math.PI/2;ring.position.y=y;ring.renderOrder=2;scene.add(ring);
       if(animated){pulse=ring;pulse.visible=false;}
     }
     mesh={plan:p,heights};
     ring=new THREE.Mesh(new THREE.RingGeometry(9,11,48),new THREE.MeshBasicMaterial({
       color:0xfff4bc,transparent:true,depthTest:false,depthWrite:false
     }));
     ring.renderOrder=4;scene.add(ring);
     const latest=points;points=[];earthquakes(latest,current);
     status.textContent=item.row.lat.toFixed(3)+'°, '+item.row.lon.toFixed(3)+'°';
     caption.textContent='104 km across · 3× relief · 500 m contours';
     home();motion();
   }catch(error){if(!signal.aborted){selected=null;status.textContent='Terrain unavailable · '+error.message;}}
 }
 return {show,select,dispose(){
   clean();status.textContent=caption.textContent='';host.querySelector('button').onclick=null;
   observer.disconnect();document.removeEventListener('visibilitychange',motion);
   canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null;
   orbit.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();
   renderer.presentationContext?.canvas.remove();
 }};
}
