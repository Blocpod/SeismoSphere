import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../public/vendor/three.module.js';
import {eventColor,markerMode} from '../public/event-colors.js';
import {eventMarkerLegend} from '../public/figure.js';
import {measureWatch,watchAxis,coveringWatches} from '../public/watch-geometry.js';
import {pulseForecasts} from '../public/forecast-pulse.js';

// Exercise the real geometry builder without constructing a browser/WebGL renderer.
const source=readFileSync(new URL('../public/globe.js',import.meta.url),'utf8')
  .replace("'./webgl-display.js'",JSON.stringify(new URL('../public/webgl-display.js',import.meta.url).href))
  .replace("'./watch-geometry.js'",JSON.stringify(new URL('../public/watch-geometry.js',import.meta.url).href))
  .replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href))
  .replace("'./event-colors.js'",JSON.stringify(new URL('../public/event-colors.js',import.meta.url).href))
  .replace("'./forecast-pulse.js'",JSON.stringify(new URL('../public/forecast-pulse.js',import.meta.url).href))
  .replace("import {OrbitControls} from '/vendor/OrbitControls.js';",'');
const {Earth,fieldSample,fieldDifference,subsolarPoint,solarView,starClouds,globeGrid}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('solar passes frame opposite sides of the terminator at both solstices and across the dateline',()=>{
 const direction=({lat,lon})=>new THREE.Vector3().setFromSphericalCoords(1,(90-lat)*Math.PI/180,(90+lon)*Math.PI/180);
 for(const month of [2,5,11])for(const distance of [2.3,4.5,8])for(const sunrise of [true,false]){
   const t=Date.UTC(2026,month,21),sun=subsolarPoint(t),axis=direction(sun);
   const eye=direction(solarView(sun,distance,sunrise,1)).multiplyScalar(distance);
   assert.ok(eye.dot(axis)<0);
   const tangent=eye.clone().addScaledVector(axis,-eye.dot(axis));
   assert.ok(Math.abs(tangent.length()-1)<1e-10);
   assert.equal(tangent.dot(direction(subsolarPoint(t+60000)))>0,sunrise);
 }
});
test('sunrise clears the limb smoothly and a camera retarget cancels the second leg',()=>{
 const camera=new THREE.PerspectiveCamera();
 const earth=Object.assign(Object.create(Earth.prototype),{camera,baseDistance:4,controls:{maxDistance:6},
   sunTime:Date.UTC(2026,5,21),sun:new THREE.DirectionalLight(),localSun:{value:new THREE.Vector3()},
   worldSun:{value:new THREE.Vector3()},focus(p,r){this.targetCamera=new THREE.Vector3().setFromSphericalCoords(r,(90-p.lat)*Math.PI/180,(90+p.lon)*Math.PI/180);}});
 camera.position.set(0,0,4);
 earth.solarFlyby(true);
 earth.advanceCamera(0);earth.advanceCamera(1500);
 const clearance=()=>camera.position.clone().cross(earth.localSun.value).length();
 assert.ok(Math.abs(clearance()-.965)<1e-8);
 let previous=clearance();
 for(let step=1;step<=20;step++){
   earth.advanceCamera(1500+step*170);
   assert.ok(clearance()>previous&&Math.abs(camera.position.length()-4)<1e-9);
   previous=clearance();
 }
 assert.ok(Math.abs(previous-1.014)<1e-8);
 earth.solarFlyby(false);
 earth.advanceCamera(5000);
 const next=earth.targetCamera=new THREE.Vector3(2,0,0);
 earth.advanceCamera(5100);earth.advanceCamera(7000);
 assert.equal(earth.targetCamera,null);
 assert.ok(camera.position.distanceTo(next)<1e-10);
});
test('field probe reports additive draft contributions, saturated display and short dateline distances',()=>{
 const p={lat:0,lon:180},targets=[new THREE.Vector4(-1,0,0,.7),new THREE.Vector4(-1,0,0,.92)];
 const result=fieldSample(targets,p);
 assert.equal(result.intensity,1);
 assert.ok(Math.abs(result.sum-1.62)<1e-12);
 assert.deepEqual(result.contributions.map(row=>row.index),[1,0]);
 assert.deepEqual(result,fieldSample(targets,{lat:0,lon:-180}));
 const near=fieldSample(targets,{lat:0,lon:-179});
 assert.ok(Math.abs(near.sum-1.62*Math.exp((Math.cos(Math.PI/180)-1)/.004))<1e-10);
 assert.ok(Math.abs(near.contributions[0].distanceKm-111.195)<.001);
 assert.deepEqual(fieldSample([],p),{intensity:0,sum:0,contributions:[]});
});
test('standing-wave brightness follows a six-second cycle without changing field inputs or running in static modes',()=>{
 const uniforms={waves:{},contours:{},phase:{},contextOpacity:{}};
 const earth=Object.assign(Object.create(Earth.prototype),{controls:{},field:{visible:true,material:{uniforms}},
   fieldMode:'waves',fieldDrafts:[{key:'one'}],forecastGroup:new THREE.Group(),pathGroup:new THREE.Group()});
 earth.syncField();
 assert.equal(earth.frameInterval(0),1000/30);
 earth.updateWatchDisplay(1500);assert.equal(uniforms.phase.value,Math.PI/2);
 earth.updateWatchDisplay(7500);assert.equal(uniforms.phase.value,Math.PI/2);
 for(const condition of ['scientific','reduced']){
   earth[condition]=true;earth.syncField();
   assert.equal(uniforms.waves.value,false);assert.equal(uniforms.contours.value,true);
   assert.equal(uniforms.phase.value,0);assert.equal(earth.frameInterval(0),250);
   earth[condition]=false;
 }
 earth.field.visible=false;earth.syncField();assert.equal(earth.frameInterval(0),250);
 earth.field.visible=true;earth.fieldMode='intensity';earth.syncField();
 assert.equal(uniforms.waves.value,false);assert.equal(uniforms.contours.value,false);
 assert.deepEqual(earth.fieldDrafts,[{key:'one'}]);
});
test('indexed grid preserves all independent parallels and meridians',()=>{
 const grid=globeGrid(),{index,attributes}=grid.geometry;
 assert.ok(grid.isLineSegments);
 assert.equal(index.count,2*(5*180+12*90));
 const a=new THREE.Vector3(),b=new THREE.Vector3();
 for(let i=0;i<index.count;i+=2){
   a.fromBufferAttribute(attributes.position,index.getX(i));
   b.fromBufferAttribute(attributes.position,index.getX(i+1));
   assert.ok(Math.abs(a.length()-1.003)<1e-6);
   assert.ok(a.angleTo(b)<=2*Math.PI/180+1e-6);
 }
});
test('adaptive shadows respond to sustained motion and restore after a pause or opt-out',()=>{
 const transitions=[];
 const earth=Object.assign(Object.create(Earth.prototype),{
   adaptiveMotion:true,container:{ownerDocument:{body:{classList:{toggle:(...args)=>transitions.push(args)}}}}
 });
 for(let i=0;i<10;i++)earth.updateMotion(i*250,false);
 for(let i=0;i<10;i++)earth.updateMotion(3000+i*16,true);
 assert.deepEqual(transitions,[]);
 for(let i=0;i<8;i++)earth.updateMotion(3200+i*50,true);
 earth.updateMotion(3700,false);
 assert.deepEqual(transitions,[['orbit-glass',true]]);
 earth.updateMotion(3750,false);
 for(let i=0;i<8;i++)earth.updateMotion(4000+i*50,true);
 earth.adaptiveMotion=false;
 earth.updateMotion(4400,true);
 assert.deepEqual(transitions.map(t=>t[1]),[true,false,true,false]);
});
test('camera inertia decays equally over one second at different display rates',()=>{
 for(const hz of [15,30,60,120]){
   let pending=1;
   const controls={enableDamping:true,dampingFactor:.055,update(){pending*=1-this.dampingFactor;return true;}};
   const earth=Object.assign(Object.create(Earth.prototype),{
     controls,lastOrbitTick:0,renderer:{render(){}},updateGlobeLabels(){},updateWatchDisplay(){},
     pathGroup:new THREE.Group(),forecastGroup:new THREE.Group()
   });
   for(let i=1;i<=hz;i++)earth.animate(i*1000/hz);
   assert.ok(Math.abs(pending-.945**60)<1e-10);
   assert.equal(controls.dampingFactor,.055);
 }
});
test('idle drawing follows elapsed time while gestures, recording and XR stay responsive',()=>{
 let draws=0,updates=0,captures=0,xr=0,delta;
 const earth=Object.assign(Object.create(Earth.prototype),{
   controls:{update(dt){updates++;delta=dt;return false;}},renderer:{render(){draws++;}},
   updateGlobeLabels(){},updateWatchDisplay(){},pathGroup:new THREE.Group(),forecastGroup:new THREE.Group()
 });
 const path=new THREE.Group();path.userData.animatedPath=true;earth.pathGroup.add(path);
 for(let i=0;i<144;i++)earth.animate(1000*i/144);
 assert.equal(draws,30);
 assert.equal(updates,144);
 assert.ok(Math.abs(delta-1/144)<1e-8);
 earth.scientific=true;draws=0;
 for(let i=0;i<60;i++)earth.animate(1000+1000*i/60);
 assert.equal(draws,4);
 earth.needsFrame=true;earth.animate(1990);assert.equal(draws,5);
 earth.controls.update=()=>true;
 earth.animate(2000);assert.equal(draws,6);
 earth.controls.update=()=>false;
 earth.onRecordingFrame=()=>captures++;
 earth.animate(2010);earth.animate(2020);
 assert.equal(captures,2);
 earth.paused=true;earth.animate(2030);assert.equal(draws,8);
 earth.spatialView={active:true,render(t,frame){assert.equal(frame,'XR');xr++;}};
 earth.animate(2040,'XR');earth.animate(2050,'XR');
 assert.equal(xr,2);
 assert.equal(draws,8);
});
test('only visible animations and active arrivals request extra draws',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{
   controls:{},pathGroup:new THREE.Group(),forecastGroup:new THREE.Group(),
   points:{visible:true,userData:{hasArrivals:true,started:10}}
 });
 assert.equal(earth.frameInterval(11),0);
 assert.equal(earth.frameInterval(1660),250);
 earth.weeklyVolcanoes={pulses:{points:{visible:true}}};
 assert.equal(earth.frameInterval(1660),1000/30);
 earth.reduced=true;assert.equal(earth.frameInterval(11),250);
 earth.reduced=false;earth.weeklyVolcanoes.pulses.points.visible=false;
 const beacon=new THREE.Group();beacon.userData.forecastPulse={};earth.forecastGroup.add(beacon);
 assert.equal(earth.frameInterval(1660),1000/30);
 earth.forecastGroup.visible=false;assert.equal(earth.frameInterval(1660),250);
 earth.targetCamera=new THREE.Vector3();assert.equal(earth.frameInterval(1660),0);
});
test('the illustrative sky wraps at the meridian and fades out above and below the belt',()=>{
 let seed=71;
 const cloud=starClouds(()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;});
 const {width,height,data}=cloud.image;
 assert.equal(cloud.wrapS,THREE.RepeatWrapping);
 assert.equal(cloud.generateMipmaps,true);
 const alpha=(x,y)=>data[4*(x+width*y)+3];
 let visible=0;
 for(let x=0;x<width;x++){
   assert.equal(alpha(x,0),0);
   assert.equal(alpha(x,height-1),0);
   if(alpha(x,height/2+20)>5)visible++;
 }
 assert.ok(visible>width/5);
 cloud.dispose();
});
test('only explicitly tagged subduction traces are pink, and both groups obey section clipping',()=>{
 const planes=[new THREE.Plane()];
 const earth=Object.assign(Object.create(Earth.prototype),{plates:new THREE.Group(),geology:{section:true,planes}});
 const segment=[[178,2],[-178,2]];
 earth.addPlateTraces([
   {geometry:{type:'LineString',coordinates:segment},properties:{Type:'subduction'}},
   {geometry:{type:'LineString',coordinates:segment},properties:{Type:'',Name:'subduction'}},
   {geometry:{type:'MultiLineString',coordinates:[segment,segment]}}
 ]);
 const [other,sub]=earth.plates.children;
 assert.equal(earth.plates.children.length,2);
 assert.equal(other.geometry.index.count,18);
 assert.equal(other.material.uniforms.tint.value.getHex(),0x4ec4ff);
 assert.equal(sub.geometry.index.count,6);
 assert.equal(sub.material.uniforms.tint.value.getHex(),0xff609f);
 for(const mesh of earth.plates.children){
   assert.equal(mesh.material.clippingPlanes,planes);
   assert.equal(mesh.material.clipIntersection,true);
   assert.equal(mesh.material.uniforms.clock.value,-1);
 }
});
test('event colors use reported thresholds, and sections retain depth even at the surface',()=>{
 assert.deepEqual([3.99,4,4.99,5,6].map(mag=>eventColor({mag},'magnitude')),
   ['#72eaff','#ffd257','#ffd257','#ff7841','#ff365b']);
 assert.deepEqual([69.99,70,300,300.01].map(depth=>eventColor({depth},'depth')),
   ['#7ce4d1','#ffb85f','#ffb85f','#b89aff']);
 for(const context of [{scientific:true},{colorByDepth:true},{xray:true},{geology:{section:true}},{geology:{curvedPath:{}}}]){
   assert.equal(markerMode(context),'depth');
   assert.match(eventMarkerLegend({eventColor:markerMode(context)}),/Depth.*300 km/);
 }
 assert.match(eventMarkerLegend({eventColor:markerMode({})}),/Magnitude.*red 6/);
});
test('palette changes preserve geometry, marker order and age, and live pulses respect motion settings',()=>{
 globalThis.document={querySelector:()=>null};
 try{
  const earth=Object.assign(Object.create(Earth.prototype),{eventGroup:new THREE.Group(),depthScale:1,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture(),syncPresentation(){}});
  const a={id:'a',lat:0,lon:120,mag:6,depth:350,time:100},b={...a,id:'b',mag:5.3,depth:12,time:200};
  earth.setEvents([b,a],300);
  for(const part of earth.eventGroup.children){
    const {color,position}=part.geometry.attributes;
    const before=position.array.slice(),alpha=color.itemSize===4?color.getW(0):null;
    assert.equal(new THREE.Color().fromBufferAttribute(color,0).getHexString(),'ff365b');
    earth.syncEventColors(part,'depth');
    assert.equal(new THREE.Color().fromBufferAttribute(color,0).getHexString(),'b89aff');
    assert.equal(new THREE.Color().fromBufferAttribute(color,color.count-1).getHexString(),'7ce4d1');
    if(color.itemSize===4)assert.equal(color.getW(0),alpha);
    assert.deepEqual(position.array,before);
  }
  const arrival=earth.points.geometry.attributes.arrival;
  for(const flag of ['reduced','scientific']){
    earth[flag]=true;earth.pulseArrivals([a,b]);earth[flag]=false;
    assert.deepEqual([...arrival.array],[-2,-2]);
  }
  earth.pulseArrivals([b,a]);assert.equal(arrival.getX(0),0);assert.ok(Math.abs(arrival.getX(1)-.65)<1e-6);
  earth.pulseArrivals([b]);assert.deepEqual([...arrival.array],[-2,0]);
  earth.clear(earth.eventGroup);
 }finally{delete globalThis.document;}
});
test('cinematic deep X-ray keeps linked watches clear and restores all others on exit',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{selected:{id:'a',depth:550},xray:true});
 assert.equal(earth.watchOpacity({sources:['a']}),1);
 assert.equal(earth.watchOpacity({sources:['b']}),.2);
 assert.equal(earth.watchOpacity(),.2);
 earth.scientific=true;
 assert.equal(earth.watchOpacity(),1);
 earth.scientific=false;
 earth.xray=false;
 assert.equal(earth.watchOpacity(),1);
 earth.xray=true;
 earth.selected=null;
 assert.equal(earth.watchOpacity(),1);
});
test('orbital twilight tracks the camera, shares one light direction and yields to UTC',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{camera:new THREE.PerspectiveCamera(),sun:new THREE.DirectionalLight(),localSun:{value:new THREE.Vector3()},worldSun:{value:new THREE.Vector3()}});
 const time=Date.UTC(2026,11,12,6);
 earth.setSunlight(time,false,true);
 const key=earth.localSun.value.clone();
 earth.camera.position.set(1,2,-3);earth.camera.lookAt(0,0,0);
 earth.alignTwilight();
 const local=earth.worldSun.value.clone().applyQuaternion(earth.camera.quaternion.clone().invert());
 assert.ok(local.distanceTo(key)<1e-10);
 assert.ok(earth.localSun.value.distanceTo(earth.sun.position.clone().normalize())<1e-10);
 assert.ok(earth.worldSun.value.distanceTo(earth.localSun.value)<1e-10);
 earth.setSunlight(time,true);
 assert.equal(earth.twilight,false);
 assert.deepEqual(earth.sunPoint,subsolarPoint(time));
 earth.setSunlight(time,false);
 assert.deepEqual(earth.sunPoint,{lat:29,lon:-128});
});
test('timeline lighting tracks UTC across seasons, midnight and a leap year',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{sun:new THREE.DirectionalLight(),localSun:{value:new THREE.Vector3()},worldSun:{value:new THREE.Vector3()}});
 const june=Date.UTC(2024,5,21,12),dec=Date.UTC(2024,11,21,0);
 earth.setSunlight(june,true);
 assert.ok(Math.abs(earth.sunPoint.lat-23.44)<.2);
 assert.ok(Math.abs(earth.sunPoint.lon)<1);
 assert.ok(earth.localSun.value.distanceTo(earth.sun.position.clone().normalize())<1e-10);
 earth.setSunlight(dec);
 assert.ok(Math.abs(earth.sunPoint.lat+23.44)<.2);
 assert.ok(Math.abs(earth.sunPoint.lon)>179);
 assert.ok(earth.localSun.value.equals(earth.worldSun.value));
 assert.ok(Math.abs(subsolarPoint(june+6*3600000).lon+90)<1);
 earth.setSunlight(june,false);
 assert.deepEqual(earth.sunPoint,{lat:29,lon:-128});
});
test('large catalogs retain small Andean events with one indexed point batch',()=>{
 globalThis.document={querySelector:()=>null};
 try{
  const earth=Object.assign(Object.create(Earth.prototype),{eventGroup:new THREE.Group(),depthScale:1,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture(),syncPresentation(){}});
  const events=Array.from({length:15000},(_,i)=>({id:String(i),lat:35,lon:140,mag:4,depth:10,time:0}));
  events.push({id:'andes',lat:-33,lon:-72,mag:1.4,depth:22,time:0});
  earth.setEvents(events,0);
  assert.equal(earth.eventGroup.children.length,1);
  assert.equal(earth.points.geometry.attributes.position.count,15001);
  assert.equal(earth.points.geometry.index.getX(0),15000);
  assert.equal(earth.points.userData.events[15000].id,'andes');
 }finally{delete globalThis.document;}
});
test('small earthquakes retain outlined surface markers on both hemispheres',()=>{
  globalThis.document={querySelector:()=>null};
  try{
    const earth=Object.assign(Object.create(Earth.prototype),{eventGroup:new THREE.Group(),depthScale:1,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture(),syncPresentation(){}});
    const events=[{id:'Nevada',lat:38,lon:-115,depth:6,mag:2.5,time:0},{id:'Chile',lat:-33,lon:-72,depth:29,mag:4.5,time:0},{id:'Japan',lat:35,lon:140,depth:20,mag:4,time:0}];
    for(const scientific of [false,true]){
      earth.scientific=scientific;earth.setEvents(events,0);
      const projected=earth.eventGroup.children.find(p=>p.userData.projection);
      assert.equal(earth.eventGroup.children.filter(p=>p.isPoints).length,1);
      assert.equal(projected.material.blending,THREE.NormalBlending);
      assert.deepEqual([...projected.geometry.index.array],[2,1,0]);
      earth.forecasts=[{sources:['Chile']}];
      earth.forecastGroup=new THREE.Group();
      earth.updateSourceHalos();
      projected.onBeforeRender();
      assert.equal(projected.material.uniforms.sheenTime.value>0,!scientific);
      for(const flag of ['reduced','capturing']){
        earth[flag]=true;
        projected.onBeforeRender();
        assert.equal(projected.material.uniforms.sheenTime.value,0);
        earth[flag]=false;
      }
      assert.deepEqual([...projected.geometry.attributes.watchSource.array],[1,0,0]);
      assert.equal(projected.material.uniforms.showSources.value,1);
      earth.forecastGroup.visible=false;
      projected.onBeforeRender();
      assert.equal(projected.material.uniforms.showSources.value,0);
      earth.forecasts=[];
      earth.updateSourceHalos();
      assert.deepEqual([...projected.geometry.attributes.watchSource.array],[0,0,0]);
      assert.equal(projected.geometry.attributes.position.count,3);
      assert.equal(projected.material.uniforms.earthquakeOutline.value,scientific?0:1);
      projected.userData.events.forEach((event,i)=>{
        const p=new THREE.Vector3().fromBufferAttribute(projected.geometry.attributes.position,i);
        assert.ok(Math.abs(p.length()-1.009)<1e-6);
        assert.ok(Math.abs(Math.atan2(-p.z,p.x)*180/Math.PI-event.lon)<1e-4);
      });
    }
    earth.clear(earth.eventGroup);
  }finally{delete globalThis.document;}
});

test('replay ripples follow the origin or reception cutoff and respect motion settings',()=>{
  globalThis.document={querySelector:()=>null};
  try{
    const earth=Object.assign(Object.create(Earth.prototype),{eventGroup:new THREE.Group(),depthScale:1,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture(),syncPresentation(){}});
    const events=[{id:'late',lat:3,lon:10,mag:5,depth:10,time:90,observedAt:150,type:'earthquake'},
      {id:'new',lat:4,lon:10,mag:4,depth:20,time:125,observedAt:175,type:'earthquake'}];
    const active=(mode,end=200)=>{
      earth.asOf=100;earth.setEvents(events,end,mode);
      return [...earth.points.geometry.attributes.arrival.array].map(t=>t>=0);
    };
    assert.deepEqual(active('strict'),[true,true]);
    const rings=earth.points.children[0];
    assert.equal(rings.geometry.instanceCount,2);
    assert.equal(rings.material.uniforms.elapsed,earth.points.material.uniforms.elapsed);
    const origins=rings.geometry.attributes.origin;
    assert.ok(Math.abs(origins.getY(0)-Math.sin(3*Math.PI/180))<1e-6);
    assert.ok(origins.getW(0)>origins.getW(1));
    assert.ok(rings.geometry.attributes.delay.getX(0)<rings.geometry.attributes.delay.getX(1));
    assert.deepEqual(active('catalog-replay'),[false,true]);
    assert.equal(earth.points.children[0].geometry.instanceCount,1);
    earth.asOf=100;earth.setEvents(events,100+24*3600000,'strict',500);
    assert.equal(earth.points.userData.pulseMs,500);
    assert.equal(earth.points.children[0].geometry.instanceCount,2);
    assert.deepEqual(active('catalog-replay',50),[false,false]);
    assert.equal(earth.points.children.length,0);
    assert.deepEqual(active(null),[false,false]);
    earth.reduced=true;
    assert.deepEqual(active('strict'),[false,false]);
    assert.equal(earth.points.children.length,0);
    earth.reduced=false;earth.scientific=true;
    assert.deepEqual(active('strict'),[false,false]);
  }finally{delete globalThis.document;}
});
test('surface picking uses screen distance, ignores the far side and respects nearby volcanoes',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;
 camera.updateMatrixWorld();
 const rect={left:10,top:5,width:400,height:400};
 const earth=Object.assign(Object.create(Earth.prototype),{
  camera,eventGroup:new THREE.Group(),renderer:{domElement:{getBoundingClientRect:()=>rect}},
  weeklyVolcanoes:{group:{visible:true},displayed:[{id:'report',lat:0,lon:-86}]}
 });
 const points=new THREE.Points(new THREE.BufferGeometry());
 points.geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,0,-1.009,0,0,1.009],3));
 points.userData={projection:true,events:[{id:'far'},{id:'near'}]};
 earth.eventGroup.add(points);
 const tap={pointerType:'touch',clientX:210,clientY:205};
 const hit=earth.nearestEarthquake(tap,rect);
 assert.equal(hit.event.id,'near');
 assert.equal(earth.pickVolcano(tap,hit.distance),false);
 assert.equal(earth.nearestEarthquake({...tap,clientX:230},rect).event.id,'near');
 assert.equal(earth.nearestEarthquake({...tap,clientX:230,pointerType:'mouse'},rect),null);
 points.visible=false;
 assert.equal(earth.nearestEarthquake(tap,rect),null);
 earth.clear(earth.eventGroup);
});

test('overlapping observations resolve in screen-distance order with one entry per event ID',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;camera.updateMatrixWorld();
 const earth=Object.assign(Object.create(Earth.prototype),{camera,eventGroup:new THREE.Group()});
 const points=new THREE.Points(new THREE.BufferGeometry());
 points.geometry.setAttribute('position',new THREE.Float32BufferAttribute([
   .07,0,1, 0,0,1, .02,0,1, .01,0,1, 0,0,-1, .25,0,1
 ],3));
 points.userData={projection:true,events:['touch','nearest','other','nearest','back','outside'].map(id=>({id}))};
 earth.eventGroup.add(points);
 const rect={left:0,top:0,width:400,height:400},pointer={clientX:200,clientY:200};
 assert.deepEqual(earth.nearestEarthquake(pointer,rect).ids,['nearest','other']);
 assert.deepEqual(earth.nearestEarthquake({...pointer,pointerType:'touch'},rect).ids,['nearest','other','touch']);
});
test('deep inspection separates the datum and the hypocenter in the actual screen projection',()=>{
 const previous=globalThis.document;
 globalThis.document={querySelector:()=>null};
 try{
  for(const [width,height,left,right] of [[1440,860,315,1041],[390,716,0,390],[844,262,316,844]]){
   const camera=new THREE.PerspectiveCamera(35,width/height,.01,100);
   const earth=Object.assign(Object.create(Earth.prototype),{
     camera,container:{clientHeight:height},labelBounds:{left,right},scientific:true,controls:{},xray:true,
     selectionGroup:new THREE.Group(),depthScale:1,syncPresentation(){},setEvents(){},surfaceMaterial:{},interior:{}
   });
   const event={lat:-23.856,lon:179.38,depth:601.711};
   earth.selectEvent(event);
   camera.lookAt(0,0,0);camera.updateMatrixWorld();
   const line=earth.selectionGroup.children.find(c=>c.userData.inspectionDepthLine);
   const at=i=>new THREE.Vector3().fromBufferAttribute(line.geometry.attributes.position,i);
   assert.ok(Math.abs(at(0).length()-1)<1e-6);
   assert.ok(Math.abs((1-at(1).length())*6371.0088-event.depth)<.001);
   assert.ok(Math.abs(at(0).project(camera).x-at(1).project(camera).x)*width/2>10);
   earth.setXray(false);assert.equal(line.visible,false);
   earth.setXray(true);assert.equal(line.visible,true);
   assert.equal(earth.selectionGroup.children.filter(c=>c.userData.inspectionDepthLine).length,1);
  }
 }finally{globalThis.document=previous;}
});
test('an off-axis depth probe preserves real positions, framing and the original projection',()=>{
 const previous=globalThis.document;
 globalThis.document={querySelector:()=>null};
 try{
  for(const [w,h,left,right,top,bottom] of [[1440,880,315,1041,10,710],[320,627,0,320,52,347],[844,280,315,844,20,240]]){
   const camera=new THREE.PerspectiveCamera(35,w/h,.01,100);
   camera.setViewOffset(w,h,(w-left-right)/2,(h-top-bottom)/2,w,h);
   const original=camera.projectionMatrix.clone();
   const earth=Object.assign(Object.create(Earth.prototype),{
    camera,container:{clientHeight:h},labelBounds:{left,right,top,bottom},reduced:true,controls:{minDistance:1.2},
    xray:true,selectionGroup:new THREE.Group(),depthScale:1,syncPresentation(){},setEvents(){},surfaceMaterial:{},interior:{}
   });
   for(const lat of [-89,-23.8,0,71,89]){
    const event={lat,lon:179.38,depth:601.711};
    earth.selectEvent(event);
    const cursor=earth.selectionGroup.children.find(c=>c.userData.inspectionCursor);
    const attr=earth.selectionGroup.children.find(c=>c.userData.inspectionDepthLine).geometry.attributes.position;
    earth.seekDepth(250);
    for(const scale of [1,5,10]){
     earth.setDepth(scale);camera.lookAt(0,0,0);camera.updateMatrixWorld();
     assert.ok(Math.abs((1-cursor.position.length())*6371.0088/scale-250)<.001);
     const p=new THREE.Vector3().fromBufferAttribute(attr,0),q=new THREE.Vector3().fromBufferAttribute(attr,1);
     assert.ok(Math.abs((1-q.length())*6371.0088/scale-601.711)<.001);
     const screen=v=>{v.project(camera);return new THREE.Vector2((v.x+1)*w/2,(1-v.y)*h/2);};
     const a=screen(p),b=screen(q);
     assert.ok(a.distanceTo(b)>75);
     assert.ok(Math.abs(a.x+b.x-left-right)<.005&&Math.abs(a.y+b.y-top-bottom)<.005);
     for(const v of [a,b])assert.ok(v.x>left&&v.x<right&&v.y>top&&v.y<bottom);
    }
    earth.seekDepth(900);assert.equal(earth.probeFraction,1);
    earth.seekDepth(-1);assert.equal(earth.probeFraction,0);
    earth.setDepth(25);assert.equal(earth.probeFraction,1);
    earth.setDepth(1);
    earth.focus({lat:0,lon:90},3.4);
    assert.ok(camera.projectionMatrix.equals(original));
   }
  }
 }finally{globalThis.document=previous;}
});
test('depth readout and descent start at camera arrival even after a slow flight',()=>{
 const progress=[],arrival=new THREE.Vector3(1.36,0,0);
 const earth=Object.assign(Object.create(Earth.prototype),{
   selectionGroup:new THREE.Group(),xray:true,targetCamera:arrival,onDepthProgress:value=>progress.push(value)
 });
 const cursor=new THREE.Sprite(),surface=new THREE.Vector3(1,0,0),hypocenter=new THREE.Vector3(.91,0,0);
 earth.selectionGroup.add(cursor);cursor.position.copy(surface);
 earth.deepFocus={cursor,surface,hypocenter,arrival,start:null,progress:0};
 earth.advanceDeepFocus(4000);
 assert.equal(earth.deepFocus.start,null);assert.ok(cursor.position.equals(surface));assert.deepEqual(progress,[]);
 earth.targetCamera=null;earth.advanceDeepFocus(4100);earth.advanceDeepFocus(4800);
 assert.ok(Math.abs(cursor.position.x-.955)<1e-12);
 earth.advanceDeepFocus(5500);assert.deepEqual(progress,[0,.5,1]);
 assert.ok(cursor.position.equals(hypocenter));assert.equal(earth.deepFocus,null);
});

test('deep inspection cursor descends without moving observations and cancels with selection',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{selectionGroup:new THREE.Group(),xray:true});
 const cursor=new THREE.Sprite(),surface=new THREE.Vector3(1.02,0,0),hypocenter=new THREE.Vector3(.91,0,0);
 const start=()=>{earth.selectionGroup.add(cursor);earth.deepFocus={cursor,surface,hypocenter,start:100};};
 start();earth.advanceDeepFocus(800);assert.ok(Math.abs(cursor.position.x-.965)<1e-12);assert.equal(hypocenter.x,.91);
 earth.advanceDeepFocus(1500);assert.equal(cursor.position.x,.91);assert.equal(earth.deepFocus,null);
 start();earth.reduced=true;earth.advanceDeepFocus(100);assert.equal(cursor.position.x,.91);assert.equal(earth.deepFocus,null);
 earth.reduced=false;start();earth.clear(earth.selectionGroup);earth.advanceDeepFocus(200);assert.equal(earth.deepFocus,null);
 start();earth.xray=false;earth.advanceDeepFocus(100);assert.equal(cursor.visible,false);assert.equal(earth.deepFocus,null);
 const depthLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints([surface,hypocenter]));depthLine.userData.inspectionDepthLine=true;cursor.userData.inspectionCursor=true;earth.selectionGroup.add(depthLine);earth.selected={lat:0,lon:0,depth:602};earth.setEvents=()=>{};
 earth.setDepth(3);const expected=1-602/6371.0088*3;assert.ok(Math.abs(cursor.position.x-expected)<1e-12);assert.ok(Math.abs(depthLine.geometry.attributes.position.getX(1)-expected)<1e-7);assert.ok(Math.abs(depthLine.geometry.attributes.position.getX(0)-1.02)<1e-7);
});


test('saved review selection is frozen in export evidence and cleared with geometry',async()=>{
  const {sceneEvidence,reviewEventLegend}=await import('../public/figure.js');
  const earth=Object.assign(Object.create(Earth.prototype),{selectionGroup:new THREE.Group(),eventGroup:new THREE.Group(),events:[],asOf:1000,plates:{visible:true},pathGroup:{visible:false},field:{visible:false},forecastGroup:{visible:false},presentationEvidence:()=>({style:'scientific'})});
  const review={reviewId:'0123456789abcdef',reportHash:'retained-result-hash',createdAt:2000,engine:'DS',event:{id:'USGS:saved',time:1000,mag:4.8,depth:27.7,lat:38,lon:143}};
  earth.selectionGroup.add(new THREE.Group());earth.selectionGroup.userData.reviewEvent=review;
  const state={analysis:{asOf:1000},asOf:1000,status:{config:{catalogProvider:'USGS'}}};
  const evidence=()=>sceneEvidence(earth,state,'test',{camera:{}});
  const frozen=evidence();assert.deepEqual(frozen.savedReviewEvent,review);
  review.event.mag=5;assert.equal(frozen.savedReviewEvent.event.mag,4.8);
  assert.match(reviewEventLegend(frozen.savedReviewEvent).join(' '),/USGS:saved.*M4.8.*current revised catalog/);
  earth.clear(earth.eventGroup);assert.ok(evidence().savedReviewEvent);
  earth.selectionGroup.visible=false;assert.equal(evidence().savedReviewEvent,null);
  earth.selectionGroup.visible=true;earth.clear(earth.selectionGroup);
  assert.equal(evidence().savedReviewEvent,null);assert.equal(earth.selectionGroup.userData.reviewEvent,undefined);
  assert.equal(frozen.savedReviewEvent.reportHash,'retained-result-hash');
  const marker=new THREE.Group();
  marker.userData.volcanoObservation={id:'source-archive',name:'Kilauea',at:1000,source:'GVP'};
  earth.selectionGroup.add(marker);
  const captured=evidence();
  assert.match(reviewEventLegend(null,captured.volcanoObservation).join(' '),/Kilauea.*GVP.*White location ring/);
  marker.visible=false;assert.equal(evidence().volcanoObservation,null);
  earth.clear(earth.selectionGroup);
  assert.equal(evidence().volcanoObservation,null);
  assert.equal(captured.volcanoObservation.at,1000);
});


test('keyboard globe navigation respects bounds, cancels flight, and leaves other shortcuts alone',()=>{
 globalThis.document={querySelector:()=>null};
 try{
  let stopped=0,prevented=0;const earth=Object.assign(Object.create(Earth.prototype),{camera:new THREE.PerspectiveCamera(),baseDistance:4,controls:{enabled:true,minDistance:1.2,maxDistance:6,update(){}},onExternalFocus(){stopped++;}});
  earth.camera.position.set(4,0,0);
  const key=(key,options={})=>earth.navigateKeyboard({key,preventDefault(){prevented++;},...options});
  key('ArrowRight');assert.ok(Math.abs(Math.atan2(-earth.camera.position.z,earth.camera.position.x)*180/Math.PI-5)<1e-9);
  key('ArrowUp',{shiftKey:true});assert.ok(Math.abs(Math.asin(earth.camera.position.y/4)*180/Math.PI-15)<1e-9);
  for(let i=0;i<30;i++)key('+');assert.ok(Math.abs(earth.camera.position.length()-1.2)<1e-9);
  for(let i=0;i<30;i++)key('-');assert.ok(Math.abs(earth.camera.position.length()-6)<1e-9);
  key('Home');assert.ok(Math.abs(earth.camera.position.length()-4)<1e-9);
  const before=earth.camera.position.clone(),count=prevented;key('Tab');key('+',{ctrlKey:true});earth.spatialView={active:true};key('ArrowLeft');assert.equal(prevented,count);assert.deepEqual(earth.camera.position,before);assert.equal(stopped,prevented);
  earth.targetCamera=new THREE.Vector3();earth.cameraMove={};earth.controls.autoRotate=true;earth.setReducedMotion(true);assert.equal(earth.controls.enableDamping,false);assert.equal(earth.controls.autoRotate,false);assert.equal(earth.targetCamera,null);assert.equal(earth.cameraMove,null);
  earth.setReducedMotion(false);assert.equal(earth.controls.enableDamping,true);assert.equal(earth.controls.autoRotate,false);
  earth.scientific=true;earth.setReducedMotion(false);assert.equal(earth.controls.enableDamping,false);
 }finally{delete globalThis.document;}
});

test('section selection follows the real curved projection and ignores hidden original markers',async()=>{
 const {curvedSection}=await import('../public/curved-section.js');
 const geologySource=readFileSync(new URL('../public/geology.js',import.meta.url),'utf8').replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href)).replace("import {setupSectionTools} from './section-tools.js';",'').replace("'./section-geometry.js'",JSON.stringify(new URL('../public/section-geometry.js',import.meta.url).href)).replace("'./curved-section.js'",JSON.stringify(new URL('../public/curved-section.js',import.meta.url).href));
 const {Geology}=await import('data:text/javascript;base64,'+Buffer.from(geologySource).toString('base64'));
 const fadeEarth={depthScale:1,clear:Earth.prototype.clear},fadeGeology=Object.assign(Object.create(Geology.prototype),{earth:fadeEarth,slabGroup:new THREE.Group(),slabsEnabled:true,features:[{properties:{depth:400},geometry:{type:'LineString',coordinates:[[170,0],[171,1]]}}]});
 fadeGeology.drawSlabs(true);const fade=fadeGeology.slabFade;assert.equal(fade.material.opacity,0);fadeGeology.advanceSlabFade(fade.start+350);assert.ok(Math.abs(fade.material.opacity-.3)<1e-12);
 fadeEarth.reduced=true;fadeGeology.advanceSlabFade(fade.start+351);assert.equal(fade.material.opacity,.6);assert.equal(fadeGeology.slabFade,null);
 fadeGeology.drawSlabs(true);assert.equal(fadeGeology.slabFade,null);fadeEarth.reduced=false;fadeEarth.scientific=true;fadeGeology.drawSlabs(true);assert.equal(fadeGeology.slabFade,null);
 fadeEarth.scientific=false;fadeGeology.drawSlabs(true);fadeGeology.slabsEnabled=false;fadeGeology.drawSlabs();assert.equal(fadeGeology.slabFade,null);assert.equal(fadeGeology.slabGroup.visible,false);
 const geology=Object.assign(Object.create(Geology.prototype),{curvedPath:curvedSection([{lat:0,lon:170},{lat:0,lon:-170},{lat:20,lon:-170}],100)});
 const event={id:'projected',lat:.5,lon:179,depth:300,mag:4.5,time:0};const projected=geology.projectEvent(event);assert.ok(Math.abs(projected.point.length()-(1-300/6371.0088))<1e-12);assert.ok(Math.abs(projected.point.y)<1e-10);assert.ok(Math.abs(projected.surface.length()-1)<1e-12);
 assert.equal(geology.projectEvent({...event,lat:40}),null);
 const earth=Object.assign(Object.create(Earth.prototype),{geology,eventGroup:new THREE.Group(),selectionGroup:new THREE.Group(),glow:new THREE.Texture(),syncPresentation(){}});
 const hidden=new THREE.Points();hidden.userData.events=[event];hidden.visible=false;earth.eventGroup.add(hidden);geology.curvedPoints=new THREE.Points();geology.curvedPoints.userData.events=[event];
 assert.deepEqual(earth.pickableEventObjects(),[geology.curvedPoints]);earth.selectEvent(event);assert.equal(earth.selectionGroup.children.length,2);assert.ok(earth.selectionGroup.children[0].position.distanceTo(projected.point)<1e-12);
 const annotationSource=readFileSync(new URL('../public/focus-annotation.js',import.meta.url),'utf8').replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href));const {FocusAnnotation}=await import('data:text/javascript;base64,'+Buffer.from(annotationSource).toString('base64'));earth.asOf=1000;const annotation=Object.assign(Object.create(FocusAnnotation.prototype),{earth,getState:()=>({selectedEvent:event})}).sample();assert.equal(annotation.anchor,'PROJECTED CURVED PROFILE');assert.ok(annotation.point.distanceTo(projected.point)<1e-12);
 earth.selectEvent({...event,lat:40});assert.equal(earth.selectionGroup.children.length,0);geology.curvedPoints=null;assert.deepEqual(earth.pickableEventObjects(),[]);
});

test('one mesh per corridor maintains great-circle distance, per-leg arrows and a continuous dateline crossing',()=>{
 const earth=Object.create(Earth.prototype),group=new THREE.Group();
 const points=[170,175,-170].map(lon=>({lat:0,lon}));
 const route={id:'pacific',points};
 earth.drawForecastPath(group,points,0xffffff,.9,null,route);
 assert.equal(group.children.length,1);
 const [line]=group.children;
 const {position,uv,span}=line.geometry.attributes;
 assert.ok(Math.abs(line.userData.km-6371.0088*Math.PI/9)<1e-6);
 assert.equal(line.userData.corridor,route);
 assert.equal(span.getY(0),.25);
 assert.equal(span.getX(span.count-1),.25);
 assert.equal(uv.getY(uv.count-1),1);
 for(let i=0;i<position.count;i++){
   assert.ok(position.getX(i)<-.98);
   if(i)assert.ok(uv.getY(i)>=uv.getY(i-1));
 }
 const indices=line.geometry.index.array;
 for(let i=0;i<indices.length;i+=3)assert.equal(span.getX(indices[i]),span.getX(indices[i+2]));
 const renderer={getCurrentViewport:v=>v.set(0,0,800,600),getPixelRatio:()=>1};
 earth.flowClock=.35;line.onBeforeRender(renderer);
 assert.equal(line.material.uniforms.clock.value,.35);
 earth.reduced=true;line.onBeforeRender(renderer);
 assert.equal(line.material.uniforms.clock.value,-1);
});
test('plate ribbons never connect unrelated traces, and model motion follows the stored path',()=>{
 const earth=Object.create(Earth.prototype);
 const renderer={getCurrentViewport:v=>v.set(0,0,800,600),getPixelRatio:()=>1};
 const p=new THREE.Vector3(1,0,0),q=new THREE.Vector3(0,1,0);
 const plates=earth.ribbon([[p,q],[q,p]],0xffffff,.8);
 assert.deepEqual([...plates.geometry.index.array],[0,1,2,2,1,3,4,5,6,6,5,7]);
 plates.onBeforeRender(renderer);
 assert.equal(plates.material.uniforms.clock.value,-1);
 assert.equal(plates.material.uniforms.network.value,false);
 const group=new THREE.Group(),path=[170,170,175,-170].map(lon=>({lon,lat:0}));
 earth.drawForecastPath(group,path,0xffffff,1,'path-midpoint');
 const [a,b]=group.children;
 assert.equal(group.children.length,2);
 assert.equal(a.material.uniforms.converge.value,true);
 assert.equal(a.geometry.attributes.uv.getY(121),.25);
 assert.equal(b.geometry.attributes.uv.getY(0),.25);
 assert.equal(b.geometry.attributes.uv.getY(121),1);
 assert.ok(b.material.uniforms.leg.value.distanceTo(new THREE.Vector2(.25,1))<1e-12);
 earth.drawForecastPath(group,path,0xffffff,1,'reflection');
 const reflection=group.children[2];
 assert.equal(reflection.material.uniforms.converge.value,false);
 earth.flowClock=.625;
 for(const line of [a,b,reflection]){
   line.onBeforeRender(renderer);
   assert.equal(line.material.uniforms.clock.value,.625);
   assert.equal(line.material.uniforms.network.value,true);
 }
 earth.pathNetwork=false;reflection.onBeforeRender(renderer);
 assert.equal(reflection.material.uniforms.network.value,false);
 earth.pathNetwork=true;
 for(const key of ['reduced','scientific']){
   earth[key]=true;reflection.onBeforeRender(renderer);
   assert.equal(reflection.material.uniforms.clock.value,-1);
   assert.equal(reflection.material.uniforms.network.value,key==='reduced');
   earth[key]=false;reflection.onBeforeRender(renderer);
   assert.ok(reflection.material.uniforms.clock.value>=0);
 }
});

test('path picks use rendered segments, respect the globe and reveal, and frame only the chosen watch',()=>{
 const camera=new THREE.PerspectiveCamera(40,1,.01,30);
 camera.position.set(0,0,3);camera.updateMatrixWorld();
 const raycaster=new THREE.Raycaster(),picks=[];
 const earth=Object.assign(Object.create(Earth.prototype),{
   camera,raycaster,surface:new THREE.Mesh(new THREE.SphereGeometry(1,48,32)),
   pathGroup:new THREE.Group(),forecastGroup:new THREE.Group(),
   onSelectForecast:(f,options)=>picks.push([f.key,options.framePath])
 });
 const front={key:'front',kind:'midpoint',center:{lon:-90,lat:0},radiusKm:300,path:[-108,-72].map(lon=>({lat:0,lon}))};
 const back={...front,key:'back',path:[72,108].map(lon=>({lat:0,lon}))};
 const add=f=>{
   earth.drawForecastPath(earth.pathGroup,f.path,undefined,1,f.kind);
   const line=earth.pathGroup.children.at(-1);line.userData.watch=f;
   return line;
 };
 const pick=(dy=0,pointerType='mouse')=>{
   raycaster.setFromCamera(new THREE.Vector2(0,-dy/300),camera);
   return earth.pickPath({clientX:320,clientY:360+dy,pointerType},{width:600,height:600,left:20,top:60});
 };
 let opened=null;
 const corridors=earth.corridors={group:new THREE.Group(),open:r=>{opened=r;}};
 earth.drawForecastPath(corridors.group,front.path,0xffffff,1,null,front);
 assert.equal(pick(),true);assert.equal(opened,front);
 corridors.group.visible=false;
 const far=add(back);
 assert.equal(pick(),false);
 earth.xray=true;assert.equal(pick(),true);earth.xray=false;
 const near=add(front);
 corridors.group.visible=true;opened=null;
 assert.equal(pick(),true);assert.equal(opened,null);picks.pop();
 corridors.group.visible=false;
 assert.equal(pick(10),false);
 assert.equal(pick(10,'touch'),true);
 near.material.uniforms.reveal.value=.3;
 assert.equal(pick(),false);
 near.material.uniforms.reveal.value=1;
 near.geometry.setDrawRange(0,6);
 assert.equal(pick(),false);
 near.geometry.setDrawRange(0,Infinity);
 earth.pathGroup.visible=false;
 assert.equal(pick(),false);
 earth.pathGroup.visible=true;
 earth.forecasts=[front,back];
 const selected={...front};
 earth.highlightForecast(selected);
 assert.equal(near.visible,false);
 assert.equal(far.visible,true);
 assert.equal(earth.watchOpacity(selected),1);
 assert.ok(earth.watchOpacity(back)<.2);
 earth.focusSourcePath=(event,watch)=>{assert.equal(event,null);assert.equal(watch,selected);};
 earth.traceWatch(selected);
 assert.equal(earth.watchInspection.tracing,true);
 assert.ok(Math.abs(earth.watchInspection.pathKm-6371.0088*Math.PI/5)<1e-6);
 assert.equal(pick(),false);
 earth.advanceRouteHighlights(earth.routeHighlightStart+2200);
 assert.equal(pick(),true);
 assert.deepEqual(picks,[['back',true],['front',true],['front',true]]);
 earth.showWatchSource(null);
 assert.equal(earth.watchInspection.tracing,false);
});
test('watch selection preserves original target geometry and rejects a later source revision',async()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{forecastGroup:new THREE.Group(),pathGroup:new THREE.Group(),selectionGroup:new THREE.Group()});
 const source={id:'one',lat:-8,lon:179,time:10,depth:300,mag:5,place:'source'};
 const retained={key:'same',asOf:20,center:{lat:0,lon:-90},magnitude:{min:4,max:6},region:'Pacific',radiusKm:400,sources:['one'],sourceEvents:[source]};
 const updated={...retained,asOf:30,center:{lat:20,lon:20}};
 earth.forecasts=[updated];
 earth.highlightForecast(retained,true,[source]);
 assert.equal(earth.watchInspection.inputs.length,1);
 const inputs=earth.forecastGroup.children.find(c=>c.isLineSegments);
 assert.equal(inputs.geometry.attributes.position.count,96);
 assert.equal(inputs.material.depthTest,true);
 assert.equal(earth.forecastGroup.children.find(c=>c.userData.forecast)?.userData.forecast,retained);
 assert.equal(earth.watchOpacity(retained),1);
 assert.ok(earth.watchOpacity(updated)<1);
 earth.showWatchSource({...source,lat:50});
 assert.equal(earth.watchInspection.source,null);
 earth.showWatchSource(source);
 const ring=earth.watchInspection.sourceRing;
 assert.equal(ring.parent,earth.forecastGroup);
 const code=readFileSync(new URL('../public/focus-annotation.js',import.meta.url),'utf8').replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href));
 const {FocusAnnotation}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const state={selectedForecast:retained};
 const annotation=Object.assign(Object.create(FocusAnnotation.prototype),{earth,getState:()=>state});
 assert.equal(annotation.sample().anchor,'RETAINED SOURCE');
 state.future=true;assert.equal(annotation.sample(),null);
 earth.showWatchSource(null);
 assert.equal(ring.parent,null);
 assert.equal(annotation.sample().anchor,'MODEL TARGET');
 earth.forecastGroup.visible=false;assert.equal(annotation.sample(),null);
 earth.clear(earth.forecastGroup);
});
test('watch highlights use retained geometry and honor existing layer visibility',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{forecastGroup:new THREE.Group(),pathGroup:new THREE.Group()});earth.forecastGroup.visible=false;earth.pathGroup.visible=false;
 const watch={center:{lat:10,lon:179},radiusKm:400,path:[{lat:0,lon:170},{lat:10,lon:-179},{lat:20,lon:-170}]};
 earth.highlightForecast(watch);assert.equal(earth.forecastGroup.children.length,1);assert.equal(earth.pathGroup.children.length,2);assert.equal(earth.forecastGroup.visible,false);assert.equal(earth.pathGroup.visible,false);
 for(const group of [earth.forecastGroup,earth.pathGroup])for(const line of group.children){assert.equal(line.material.opacity,1);assert.ok([...line.geometry.attributes.position.array].every(Number.isFinite));}
 const start=new THREE.Vector3().fromBufferAttribute(earth.pathGroup.children[0].geometry.attributes.position,0);assert.ok(Math.abs(Math.atan2(-start.z,start.x)*180/Math.PI-170)<1e-5);
 earth.clear(earth.forecastGroup);earth.clear(earth.pathGroup);assert.equal(earth.pathGroup.children.length,0);
 const linked={...watch,sources:['deep']},other={...watch,sources:['other']};
 earth.highlightSourceForecasts([linked,other],{id:'deep',depth:602});assert.equal(earth.forecastGroup.children.length,1);assert.equal(earth.pathGroup.children.length,2);assert.equal(earth.pathGroup.visible,false);
 earth.clear(earth.forecastGroup);earth.clear(earth.pathGroup);earth.highlightSourceForecasts([linked],{id:'deep',depth:300});earth.highlightSourceForecasts([other],{id:'deep',depth:602});assert.equal(earth.forecastGroup.children.length,0);
});

test('a volcano tap selects the closest visible record across report, status and reference layers',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.set(0,0,4);camera.updateMatrixWorld();
 const selected=[];
 const layer=(id,lon)=>({group:{visible:true},displayed:[{id,lat:0,lon}],select(value){selected.push(value);},dialog:{showModal(){selected.push('open');}}});
 const earth=Object.assign(Object.create(Earth.prototype),{camera,renderer:{domElement:{getBoundingClientRect:()=>({left:10,top:5,width:400,height:400})}},
  weeklyVolcanoes:layer('report',-86),volcanoActivity:layer('status',-90),volcanoes:layer('reference',90)});
 const tap={pointerType:'touch',clientX:210,clientY:205};
 assert.ok(earth.pickVolcano(tap));assert.deepEqual(selected.splice(0),['status','open']);
 earth.weeklyVolcanoes.displayed[0].lon=-90;
 assert.ok(earth.pickVolcano(tap));assert.deepEqual(selected.splice(0),['report','open']);
 earth.weeklyVolcanoes.group.visible=false;
 assert.equal(earth.pickVolcano({...tap,pointerType:'mouse',clientX:226}),false);
 assert.ok(earth.pickVolcano({...tap,clientX:226}));assert.deepEqual(selected.splice(0),['status','open']);
 earth.volcanoActivity.group.visible=false;
 assert.equal(earth.pickVolcano(tap),false);assert.deepEqual(selected,[]);
});

test('midpoint highlights converge from both ends of one continuous path and isolate only the chosen target',()=>{
 const a={key:'a',kind:'path-midpoint',sources:['src'],center:{lat:0,lon:179},radiusKm:400,
   path:[{lat:0,lon:175},{lat:0,lon:-177}]};
 const b={...a,key:'b',kind:'midpoint',path:[a.path[0],a.center,a.path[1]]};
 const src={id:'src',depth:501};
 const earth=Object.assign(Object.create(Earth.prototype),{pathGroup:new THREE.Group(),forecastGroup:new THREE.Group(),
   routeHighlightStart:performance.now(),selected:src,xray:true});
 earth.highlightSourceForecasts([a,b],src,a);
 assert.equal(earth.sourceTarget,a);
 assert.equal(earth.forecastGroup.children.length,1);
 assert.equal(earth.watchOpacity(a),1);
 assert.ok(earth.watchOpacity(b)<.2);
 const [line]=earth.pathGroup.children;
 assert.equal(line.material.uniforms.converge.value,true);
 earth.advanceRouteHighlights(earth.routeHighlightStart+1100);
 assert.ok(Math.abs(line.material.uniforms.reveal.value-.5)<1e-6);
 assert.equal(line.geometry.drawRange.count,Infinity);
 earth.reduced=true;earth.advanceRouteHighlights();
 assert.equal(line.material.uniforms.reveal.value,1);
 assert.deepEqual(earth.routeHighlights,[]);
 earth.clear(earth.pathGroup);earth.clear(earth.forecastGroup);
 earth.reduced=false;earth.highlightSourceForecasts([b],src);
 const [left,right]=earth.pathGroup.children;
 assert.ok(Math.abs(left.userData.flow.to-.5)<1e-8);
 assert.equal(left.userData.flow.to,right.userData.flow.from);
 earth.scientific=true;earth.advanceRouteHighlights();
 assert.equal(left.material.uniforms.reveal.value,1);
 assert.equal(right.material.uniforms.reveal.value,1);
 assert.equal(earth.watchOpacity(b),1);
});

test('deep-source highlights follow saved route order and complete immediately in static modes',()=>{
 const watch={kind:'reflection',sources:['source'],center:{lat:1,lon:160},radiusKm:400,
  path:[{lat:0,lon:179},{lat:2,lon:-179},{lat:1,lon:160}]};
 for(const mode of ['cinematic','scientific','reduced']){
  const earth=Object.assign(Object.create(Earth.prototype),{pathGroup:new THREE.Group(),forecastGroup:new THREE.Group(),
   routeHighlightStart:performance.now(),scientific:mode==='scientific',reduced:mode==='reduced'});
  earth.highlightSourceForecasts([watch],{id:'source',depth:500});
  const [first,second]=earth.pathGroup.children;
  const count=first.geometry.index.count;
  if(mode==='cinematic'){
   earth.routeHighlightStart=401.0001; // Adding 1650 ms and subtracting the start rounds upward.
   earth.advanceRouteHighlights(earth.routeHighlightStart+550);
   assert.equal(first.geometry.drawRange.count,Math.ceil(count/2));assert.equal(second.geometry.drawRange.count,0);
   earth.advanceRouteHighlights(earth.routeHighlightStart+1650);
   assert.equal(first.geometry.drawRange.count,count);assert.equal(second.geometry.drawRange.count,Math.ceil(count/2));
   earth.advanceRouteHighlights(earth.routeHighlightStart+2200);
  }
  assert.equal(first.geometry.drawRange.count,count);assert.equal(second.geometry.drawRange.count,count);
  assert.deepEqual(earth.routeHighlights,[]);
  earth.clear(earth.forecastGroup);earth.clear(earth.pathGroup);
 }
});

test('catalog and timeline changes refresh section evidence after projecting the current events',()=>{
 globalThis.document={querySelector:()=>null};
 try{
  const earth=Object.assign(Object.create(Earth.prototype),{eventGroup:new THREE.Group(),depthScale:1,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture(),syncPresentation(){}});
  let projected,snapshot;
  earth.geology={updateSectionEvents(){projected=earth.events.filter(e=>e.lat>0);},refreshProfile(){snapshot={events:structuredClone(projected),asOf:earth.asOf};}};
  const event={id:'arrival',lat:38,lon:-115,depth:6,mag:2.5,time:100};
  earth.setEvents([],0);assert.deepEqual(snapshot,{events:[],asOf:0});
  earth.setEvents([event],200);assert.deepEqual(snapshot,{events:[event],asOf:200});
  earth.setEvents([],50);assert.deepEqual(snapshot,{events:[],asOf:50});
  earth.clear(earth.eventGroup);
 }finally{delete globalThis.document;}
});


test('provider non-earthquake types keep distinct markers and no earthquake halo',()=>{
 globalThis.document={querySelector:()=>null};
 try{
  const earth=Object.assign(Object.create(Earth.prototype),{eventGroup:new THREE.Group(),depthScale:1,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture(),syncPresentation(){}});
  const events=['earthquake','explosion','quarry blast','unknown'].map((type,i)=>({id:String(i),type,lat:0,lon:i*30,depth:5,mag:6-i*.1,time:0}));
  for(const xray of [false,true])for(const scientific of [false,true]){
   earth.xray=xray;earth.scientific=scientific;earth.setEvents(events,0);
   assert.deepEqual([...earth.points.geometry.attributes.eventKind.array],[0,1,1,1]);
   assert.equal(earth.eventGroup.children.filter(p=>p.isLine).length,1);
   const points=earth.eventGroup.children.find(p=>p.userData.projection)??earth.points;
   assert.deepEqual([...points.geometry.attributes.eventKind.array],[0,1,1,1]);
   assert.equal(points.geometry.attributes.position.count,4);
  }
  earth.clear(earth.eventGroup);
 }finally{delete globalThis.document;}
});

test('a busy Pacific sequence leaves a separate ring around an Andean earthquake',()=>{
 globalThis.document={querySelector:()=>null};
 try{
  const earth=Object.assign(Object.create(Earth.prototype),{eventGroup:new THREE.Group(),depthScale:1,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture(),syncPresentation(){}});
  const pacific=Array.from({length:100},(_,i)=>({id:String(i),lat:32,lon:142,mag:6,depth:12,time:0}));
  earth.setEvents([...pacific,{id:'andes',lat:-33,lon:-72,mag:5.2,depth:40,time:0}],0);
  const rings=earth.eventGroup.children.filter(child=>child.isLineSegments);
  assert.equal(rings.length,1);
  const geometry=rings[0].geometry;
  assert.equal(geometry.index.count,101*96*2);
  const start=geometry.index.getX(100*96*2);
  assert.equal(geometry.index.getX(geometry.index.count-1),start);
  const point=new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,start);
  assert.ok(Math.abs(Math.atan2(-point.z,point.x)*180/Math.PI+72)<1);
  earth.clear(earth.eventGroup);
 }finally{delete globalThis.document;}
});

test('deep brackets distinguish catalog earthquakes strictly below 300 km from other event types',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{asOf:0,container:{clientHeight:690},
  renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture()});
 const rows=[300,300.001,510,12].map((depth,i)=>({mag:4.5,time:0,depth,type:i===2?'unknown':'earthquake'}));
 const points=earth.eventPoints(rows,new Float32Array(12),true);
 assert.deepEqual([...points.geometry.attributes.deepEvent.array],[0,1,0,0]);
 assert.match(eventMarkerLegend({eventColor:'magnitude',deepBrackets:true}),/Violet brackets: >300 km/);
 assert.doesNotMatch(eventMarkerLegend({eventColor:'depth',deepBrackets:false}),/Violet brackets/);
 points.geometry.dispose();points.material.dispose();
});


test('section marker builder preserves projected positions, type and selection order',()=>{
 const earth=Object.assign(Object.create(Earth.prototype),{asOf:86400000,container:{clientHeight:900},renderer:{getPixelRatio:()=>1},camera:{fov:35},glow:new THREE.Texture()});
 const events=[{id:'blast',type:'quarry blast',depth:-.5,mag:1,time:0},{id:'quake',type:'earthquake',depth:400,mag:5,time:86400000}],positions=[1,2,3,-1,-2,-3];
 const points=earth.eventPoints(events,positions);
 assert.deepEqual([...points.geometry.attributes.position.array],positions);
 assert.deepEqual([...points.geometry.attributes.eventKind.array],[1,0]);
 assert.equal(points.userData.events,events);assert.equal(points.material.depthTest,false);
 assert.ok(points.geometry.attributes.pointSize.getX(1)>points.geometry.attributes.pointSize.getX(0));
 assert.ok(points.geometry.attributes.alpha.getX(1)>points.geometry.attributes.alpha.getX(0));
 points.geometry.dispose();points.material.dispose();
 earth.scientific=true;earth.disc=new THREE.Texture();const scientific=earth.eventPoints(events,positions);
 assert.equal(scientific.material.uniforms.sprite.value,earth.disc);assert.equal(scientific.material.blending,THREE.NormalBlending);
 scientific.geometry.dispose();scientific.material.dispose();
});


test('resizing updates event shader scales outside the main event group',()=>{
 const scene=new THREE.Scene(),nested=new THREE.Group(),uniform={value:1};nested.add(new THREE.Points(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{pixelScale:uniform}})));scene.add(nested);
 const earth=Object.assign(Object.create(Earth.prototype),{scene,container:{clientWidth:800,clientHeight:600},renderer:{setSize(){},getPixelRatio:()=>2},camera:new THREE.PerspectiveCamera(35,1,.1,100),controls:{}});earth.camera.position.z=4;
 earth.resize();assert.ok(Math.abs(uniform.value-1200/(2*Math.tan(35*Math.PI/360)))<1e-9);
});

test('global camera fits the globe between panels and controls after rotation and resize',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;
 const nodes={'.event-panel':{offsetLeft:20,offsetWidth:295},'.globe-legend':{offsetTop:675},
  '.command-wrap':{offsetTop:204},'.scene-layer-summary':{offsetLeft:136,offsetWidth:180}};
 const container={parentElement:{querySelector:key=>nodes[key]}};
 const earth=Object.assign(Object.create(Earth.prototype),{container,renderer:{setSize(){}},camera,controls:{}});
 for(const [w,h,toolbar,bounds] of [
  [1440,860,{offsetLeft:1041,offsetTop:179},[315,10,1041,675]],
  [390,716,{offsetTop:489},[0,52,390,489]],
  [844,262,{offsetLeft:20,offsetWidth:265,offsetTop:60},[316,10,844,204]]
 ]){
  nodes['.globe-toolbar']=toolbar;
  Object.assign(container,{clientWidth:w,clientHeight:h});
  earth.resize();
  camera.updateMatrixWorld();
  const center=new THREE.Vector3().project(camera);
  const x=(center.x+1)*w/2,y=(1-center.y)*h/2;
  const radius=h/(2*Math.tan(camera.fov*Math.PI/360)*Math.sqrt(camera.position.lengthSq()-1));
  const [left,top,right,bottom]=bounds;
  assert.ok(x-radius>left&&x+radius<right&&y-radius>top&&y+radius<bottom);
  assert.ok(Math.abs(2*radius-Math.min(right-left,bottom-top)+26)<1e-6);
 }
});

test('expanded Earth retains regional zoom and fits above the timeline',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=3;
 const nodes={'.timeline':{offsetTop:872},'.globe-toolbar':{offsetTop:250}};
 const container={parentElement:{querySelector:key=>nodes[key]},clientWidth:1440,clientHeight:960};
 const earth=Object.assign(Object.create(Earth.prototype),{container,renderer:{setSize(){}},camera,controls:{},expanded:true,baseDistance:4.5});
 earth.resize();earth.resize();
 assert.deepEqual(earth.labelBounds,{left:0,right:1440,top:10,bottom:872});
 assert.ok(Math.abs(earth.baseDistance/camera.position.length()-1.5)<1e-6);
});

test('a watch crossing the dateline retains its geodesic boundary in one selectable volume',()=>{
 const earth=Object.create(Earth.prototype);
 const watch={center:{lat:0,lon:179},radiusKm:1200};
 const volume=earth.watchVolume(watch,undefined,false);
 const {position,uv}=volume.geometry.attributes;
 const center=new THREE.Vector3(-Math.cos(Math.PI/180),0,-Math.sin(Math.PI/180));
 assert.equal(volume.userData.forecast,watch);
 for(let i=0;i<position.count;i++){
   const v=new THREE.Vector3().fromBufferAttribute(position,i);
   assert.ok(Math.abs(v.length()-(uv.getY(i)?1.038:1.013))<1e-6);
   assert.ok(Math.abs(center.angleTo(v)*6371.0088-uv.getX(i)*1200)<.001);
 }
 earth.scientific=true;volume.onBeforeRender();
 assert.equal(volume.material.uniforms.cinematic.value,false);
});

test('the raised core follows the retained dateline leg and only pulses during the active window',()=>{
  const earth=Object.create(Earth.prototype);
  const f={center:{lat:0,lon:180},radiusKm:400,validFrom:1,validUntil:3,path:[{lat:0,lon:175},{lat:0,lon:-175}]};
  const volume=earth.watchVolume(f,undefined,false),[core]=volume.children;
  const {position,uv}=core.geometry.attributes;
  assert.deepEqual(core.userData.axis,{leg:1,bearing:90,majorKm:220,minorKm:100});
  const center=new THREE.Vector3(-1,0,0);
  for(let i=0;i<position.count;i++){
    const p=new THREE.Vector3().fromBufferAttribute(position,i);
    assert.ok(Math.abs(center.angleTo(p)*6371.0088-Math.hypot(220*uv.getX(i),100*uv.getY(i)))<.001);
    assert.ok(p.length()>1.013&&p.length()<1.035);
    if(uv.getX(i)===1)assert.ok(Math.abs(p.y)<1e-7&&p.z>0);
  }
  for(const [time,enabled,expected] of [[2,true,.76],[3,true,1],[1,false,1]]){
    pulseForecasts([volume],3375,time,enabled);
    assert.equal(core.material.uniforms.wave.value,expected);
  }
  earth.highlightedWatch=f;
  earth.watchInspection={forecast:f,probe:f.center};
  volume.onBeforeRender();
  assert.equal(core.material.uniforms.measuring.value,true);
  earth.watchInspection.probe=null;
  volume.onBeforeRender();
  assert.equal(core.material.uniforms.measuring.value,false);
  earth.scientific=true;volume.onBeforeRender();
  assert.equal(core.material.uniforms.cinematic.value,false);
});

test('a watch never infers an axis from a control, a missing leg, an antipode or an unrelated path',()=>{
  const center={lat:0,lon:0},p={lat:1,lon:0},f={center,radiusKm:400,path:[p,center,{lat:0,lon:1}]};
  assert.equal(watchAxis(f).bearing,180);
  for(const engine of ['Recent-rate','Null'])assert.equal(watchAxis({...f,engine}),null);
  for(const path of [[],[p,p],[center,{lat:0,lon:180}],[p,{lat:2,lon:0}],[null,center]]){
    assert.equal(watchAxis({...f,path}),null);
  }
});

test('radius checks handle poles, date line, exact boundary and antipodal points',()=>{
  const f={center:{lat:0,lon:179},radiusKm:Math.PI*6371.0088/90};
  assert.equal(measureWatch(f,{lat:0,lon:-179}).marginKm,0);
  assert.equal(measureWatch(f,f.center).bearing,null);
  assert.equal(measureWatch(f,{lat:0,lon:-1}).bearing,null);
  assert.ok(measureWatch(f,{lat:90,lon:0}).marginKm<0);
  assert.ok(measureWatch(f,{lat:0,lon:180}).marginKm>0);
  assert.throws(()=>measureWatch(f,{lat:NaN,lon:90}),RangeError);
});

test('overlapping targets retain independent boundaries, even at the dateline',()=>{
 const point={lat:0,lon:-180};
 const a={center:{lat:0,lon:179},radiusKm:2*Math.PI*6371.0088/360};
 const b={center:{lat:0,lon:-179.8},radiusKm:100};
 const c={center:{lat:0,lon:-179.8},radiusKm:10};
 const rows=coveringWatches([a,b,c],point);
 assert.deepEqual(rows.map(row=>row.watch),[b,a]);
 assert.equal(rows[1].marginKm,0);
 assert.ok(Math.abs(rows[0].km-22.239)<.001);
 assert.deepEqual(coveringWatches([c],point),[]);
 assert.deepEqual(coveringWatches([],point),[]);
});

test('the comparison arc measures to the pin and dotted remainder stops at the actual radius',()=>{
 const forecast={center:{lat:0,lon:179},radiusKm:400};
 const earth=Object.assign(Object.create(Earth.prototype),{forecastGroup:new THREE.Group(),watchInspection:{forecast}});
 const probe=point=>earth.showWatchProbe({...point,...measureWatch(forecast,point)});
 probe({lat:0,lon:-179});
 const {probeGroup}=earth.watchInspection;
 const [marker,line,gap]=probeGroup.children;
 const renderer={getCurrentViewport(){},getPixelRatio:()=>1};
 for(const mode of ['reduced','scientific','capturing']){
   earth[mode]=true;
   line.onBeforeRender(renderer);
   const {reveal,clock,network}=line.material.uniforms;
   assert.equal(reveal.value,1);
   assert.equal(clock.value,-1);
   assert.equal(network.value,false);
   earth[mode]=false;
 }
 const km=(mesh,i)=>{
  const pos=mesh.geometry.attributes.position;
  const v=new THREE.Vector3().fromBufferAttribute(pos,i<0?pos.count-1:i);
  return v.angleTo(new THREE.Vector3(-Math.cos(Math.PI/180),0,-Math.sin(Math.PI/180)))*6371.0088;
 };
 assert.ok(marker.isMesh);
 assert.ok(km(line,0)<.001);
 assert.ok(Math.abs(km(line,-1)-earth.watchInspection.probe.km)<.001);
 assert.ok(km(gap,0)>km(line,-1));
 assert.ok(Math.abs(km(gap,-1)-400)<.001);
 probe({lat:0,lon:-170});
 assert.equal(probeGroup.parent,null);
 assert.equal(earth.watchInspection.probeGroup.children.length,2);
 probe(forecast.center);
 assert.equal(earth.watchInspection.probeGroup.children.length,1);
 earth.showWatchSource(null);
 assert.equal(earth.forecastGroup.children.length,0);
});

test('the comparison camera keeps the entire watch radius clear of a phone sheet',()=>{
 const previous=globalThis.document;
 const panel={hidden:false,getBoundingClientRect:()=>({top:442,left:0,right:390})};
 globalThis.document={querySelector:id=>id==='#selection'?panel:null};
 try{
  const camera=new THREE.PerspectiveCamera(35,390/844,.01,100);
  const box={left:0,right:390,top:52,bottom:496};
  camera.setViewOffset(390,844,0,(844-box.top-box.bottom)/2,390,844);
  const forecast={center:{lat:-3,lon:179},radiusKm:400};
  const earth=Object.assign(Object.create(Earth.prototype),{camera,scientific:true,
    container:{clientHeight:844,getBoundingClientRect:()=>({top:63,left:0})},labelBounds:box,
    controls:{maxDistance:8},watchInspection:{forecast}});
  for(const point of [{lat:-6,lon:-180},{lat:-10,lon:-179}]){
   earth.watchInspection.probe={...point,...measureWatch(forecast,point)};
   earth.focusProbe();
   camera.lookAt(0,0,0);camera.updateMatrixWorld();
   const rim=earth.ring(forecast.center,forecast.radiusKm,0xffffff,1.045);
   const pos=rim.geometry.attributes.position;
   for(let i=0;i<pos.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(pos,i).project(camera);
    const y=63+(1-v.y)*422;
    assert.ok(y<442&&y>63+52&&Math.abs(v.x)<1);
   }
  }
 }finally{globalThis.document=previous;}
});

test('globe picking selects the visible watch and respects the Earth, filters and layer toggle',()=>{
  const selected=[];
  const earth=Object.assign(Object.create(Earth.prototype),{
    forecastGroup:new THREE.Group(),pathGroup:new THREE.Group(),glow:new THREE.Texture(),
    field:{material:{uniforms:{targets:{value:[new THREE.Vector4(),new THREE.Vector4()]},targetCount:{value:0}}}},
    surface:new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.MeshBasicMaterial()),
    raycaster:new THREE.Raycaster(new THREE.Vector3(0,0,3),new THREE.Vector3(0,0,-1)),
    onSelectForecast:watch=>selected.push(watch),syncPresentation(){}
  });
  const front={center:{lat:0,lon:-90},radiusKm:250,path:[]};
  const back={...front,center:{lat:0,lon:90}};
  const frozen={...front,id:'ledger-id',validFrom:20,validUntil:30};
  earth.setForecasts([back,front,frozen],25);
  assert.equal(earth.watchOpacity(back),1);
  assert.ok(earth.watchOpacity(front)<1);
  earth.previewWatch=front;
  assert.equal(earth.watchOpacity(front),1);
  assert.ok(earth.watchOpacity(back)<.2);
  earth.capturing=true;assert.equal(earth.watchOpacity(back),1);earth.capturing=false;
  earth.selected={id:'event'};assert.equal(earth.watchOpacity(back),1);earth.selected=null;
  earth.previewWatch=null;
  earth.scientific=true;assert.equal(earth.watchOpacity(front),1);earth.scientific=false;
  assert.equal(earth.field.material.uniforms.targetCount.value,2);
  assert.deepEqual(earth.fieldDrafts,[back,front]);
  assert.equal(earth.watchDisplayTime,25);
  assert.ok(earth.forecastGroup.children.some(child=>child.userData.forecast===frozen));
  earth.previewWatch=frozen;
  earth.setForecasts([back,front]);
  assert.equal(earth.previewWatch,null);
  assert.deepEqual(earth.watchPick(),{lat:0,lon:-90});
  assert.equal(earth.pickForecast(),true);
  assert.deepEqual(selected,[front]);
  earth.forecastGroup.visible=false;
  assert.equal(earth.watchPick(),null);
  assert.equal(earth.pickForecast(),false);
  earth.forecastGroup.visible=true;
  earth.setForecasts([back]);
  assert.equal(earth.pickForecast(),false);
  earth.xray=true;
  assert.equal(earth.watchPick(),null);
  assert.equal(earth.pickForecast(),true);
  earth.setForecasts([]);
  assert.equal(earth.pickForecast(),false);
  assert.deepEqual(selected,[front,back]);
});

test('tour fits the actual depth endpoints inside the free pane across the dateline',()=>{
 const event={lat:-20,lon:179.9,depth:571};
 for(const [w,h,box] of [[320,690,{left:12,right:308,top:136,bottom:340}],
     [1440,960,{left:325,right:1024,top:100,bottom:750}]]){
   const camera=new THREE.PerspectiveCamera(40,w/h,.001,100);
   camera.setViewOffset(w,h,0,0,w,h);
   const earth=Object.assign(Object.create(Earth.prototype),{camera,container:{clientHeight:h},controls:{minDistance:1.2},
     labelBounds:{left:0,right:w,top:0,bottom:h},depthScale:1,focus(p,d,flight,{depthFrame}){
       this.depthFrame=depthFrame;
       camera.position.setFromSphericalCoords(d,(90-p.lat)*Math.PI/180,(p.lon+90)*Math.PI/180);
       camera.lookAt(0,0,0);camera.updateMatrixWorld();this.applyDepthFrame(1);
     }});
   earth.focusDepth(event,box);
   assert.equal(earth.depthFrame.comparison,true);
   const points=[1,1-event.depth/6371.0088].map(r=>{
     const p=new THREE.Vector3().setFromSphericalCoords(r,(90-event.lat)*Math.PI/180,(90+event.lon)*Math.PI/180).project(camera);
     const x=(1+p.x)*w/2,y=(1-p.y)*h/2;
     assert.ok(x>box.left&&x<box.right&&y>box.top&&y<box.bottom);
     return {x,y};
   });
   assert.ok(Math.abs(points[0].x-points[1].x)>80);
   assert.ok(Math.abs(points[0].x+points[1].x-box.left-box.right)<.01);
   assert.ok(Math.abs(points[0].y+points[1].y-box.top-box.bottom)<.01);
 }
});

test('plate labels follow camera, projection and layer changes while idle frames leave the DOM alone',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;camera.updateMatrixWorld();
 const el={hidden:true,style:{}},coordinates={textContent:''};
 const earth=Object.assign(Object.create(Earth.prototype),{camera,container:{clientWidth:400,clientHeight:400},plates:{visible:true},labelPoints:[{el,p:new THREE.Vector3(0,0,1.014)}],coordinates});
 earth.updateGlobeLabels();
 assert.equal(el.hidden,false);assert.equal(el.style.transform,'translate3d(200px,200px,0) translate(-50%,-50%)');
 assert.match(coordinates.textContent,/-90.0° LON/);
 let writes=0;el.style=new Proxy(el.style,{set(target,key,value){writes++;return Reflect.set(target,key,value);}});
 earth.updateGlobeLabels();assert.equal(writes,0);
 camera.setViewOffset(400,400,20,0,400,400);
 earth.updateGlobeLabels();assert.ok(writes>0);assert.ok(Math.abs(parseFloat(el.style.transform.split('(')[1])-180)<1e-9);
 earth.xray=true;earth.updateGlobeLabels();assert.equal(el.hidden,true);
 earth.xray=false;earth.updateGlobeLabels();assert.equal(el.hidden,false);
 camera.position.set(4,0,0);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 earth.updateGlobeLabels();assert.equal(el.hidden,true);assert.match(coordinates.textContent,/0.0° LON/);
});

test('a high orbit approach stays within the starting radius while descending to a path',()=>{
 const camera=new THREE.PerspectiveCamera(),target=new THREE.Vector3(0,0,2);
 const earth=Object.assign(Object.create(Earth.prototype),{camera,baseDistance:3.35,controls:{maxDistance:6},targetCamera:target});
 camera.position.set(4,0,0);
 for(let t=0;t<=1400;t+=10){
   earth.advanceCamera(t);
   const r=camera.position.length();
   assert.ok(r>=2-1e-8&&r<=4+1e-8);
 }
 assert.ok(camera.position.distanceTo(target)<1e-8);
});
test('long camera moves lift to orbit, local moves stay close and a retarget starts at the current pose',()=>{
 const camera=new THREE.PerspectiveCamera(),target=new THREE.Vector3(-1.4,0,0);
 const earth=Object.assign(Object.create(Earth.prototype),{camera,baseDistance:3.5,controls:{maxDistance:6},targetCamera:target});
 camera.position.set(1.4,0,0);
 earth.advanceCamera(0);earth.advanceCamera(700);
 assert.ok(Math.abs(camera.position.length()-3.5)<1e-6);
 const pose=camera.position.clone();
 earth.targetCamera=new THREE.Vector3(0,0,1.4);
 earth.advanceCamera(710);
 assert.ok(camera.position.distanceTo(pose)<1e-6);
 earth.advanceCamera(2200);
 assert.equal(earth.cameraMove,null);
 assert.equal(camera.position.z,1.4);
 earth.targetCamera=new THREE.Vector3(.05,0,1.4);
 earth.advanceCamera(2300);earth.advanceCamera(2625);
 assert.ok(camera.position.length()<1.401);
 earth.reduced=true;earth.advanceCamera(2626);
 assert.equal(earth.targetCamera,null);
 assert.equal(camera.position.x,.05);
 earth.scientific=true;earth.reduced=false;earth.targetCamera=target;
 earth.advanceCamera(2700);
 assert.ok(camera.position.equals(target));
});

test('comparison ruler crosses the dateline on the short arc without drawing a flow or a false miss marker',()=>{
 const group=new THREE.Group();
 const earth=Object.assign(Object.create(Earth.prototype),{selectionGroup:group});
 const f={center:{lat:0,lon:179},radiusKm:400};
 earth.drawAssessment(f,{lat:0,lon:-179},0x72ddd0);
 const [volume,perimeter,ruler]=group.children;
 assert.equal(volume.userData.forecast,f);
 assert.equal(perimeter.userData.animatedPath,false);
 assert.equal(ruler.userData.animatedPath,false);
 const coords=ruler.geometry.attributes.position;
 for(let i=0;i<coords.count;i++){
  const point=new THREE.Vector3().fromBufferAttribute(coords,i);
  assert.ok(point.x<-1.025);
  assert.ok(Math.abs(point.length()-1.026)<1e-6);
 }
 earth.clear(group);
 earth.drawAssessment(f,null,0xff8f9a);
 assert.equal(group.children.length,2);
 earth.clear(group);
 earth.drawAssessment(f,f.center,0x72ddd0);
 assert.ok(group.children.every(c=>c.geometry.attributes.position.array.every(Number.isFinite)));
});

test('result lighting waits for framing, never shifts saved evidence and stays out of static views',()=>{
 const selectionGroup=new THREE.Group(),forecast={center:{lat:0,lon:179},radiusKm:400};
 const review={basis:'retained',result:{status:'HIT',event:{lat:0,lon:-179}}};
 const original=structuredClone({forecast,review});
 const earth=Object.assign(Object.create(Earth.prototype),{selectionGroup,frameWatch(f,axis,anchors){
  assert.equal(f,forecast);
  assert.equal(anchors.length,1);
  assert.ok(anchors[0].x<-1.025);
 }});
 const volume=earth.drawAssessment(forecast,review.result.event,0x72ddd0);
 const mesh=volume.geometry.attributes.position.array.slice();
 earth.resolvedWatch={forecast,review,volume};
 const sample=time=>{earth.advanceAssessment(time);volume.onBeforeRender();return volume.material.uniforms.settle.value;};
 earth.targetCamera={};
 earth.replayAssessment();
 assert.equal(sample(1000),0);
 earth.targetCamera=null;
 assert.equal(sample(4000),0);
 assert.equal(sample(4700),.5);
 earth.capturing=true;
 assert.equal(sample(4700),-1);
 earth.capturing=false;
 assert.equal(sample(5400),-1);
 for(const setting of ['scientific','reduced']){
  earth[setting]=true;
  earth.replayAssessment();
  assert.equal(sample(5500),-1);
  earth[setting]=false;
 }
 assert.deepEqual(volume.geometry.attributes.position.array,mesh);
 assert.deepEqual({forecast,review},original);
});

test('a resolved watch label retains the assessment, including a miss with no assigned event',async()=>{
 const annotationSource=readFileSync(new URL('../public/focus-annotation.js',import.meta.url),'utf8').replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href));
 const {FocusAnnotation}=await import('data:text/javascript;base64,'+Buffer.from(annotationSource).toString('base64'));
 const group=new THREE.Group(),earth=Object.assign(Object.create(Earth.prototype),{selectionGroup:group});
 const camera=new THREE.PerspectiveCamera(35,1,.01,10);camera.position.z=4;camera.updateMatrixWorld();
 const state={},annotation=Object.assign(Object.create(FocusAnnotation.prototype),{earth,getState:()=>state});
 for(const status of ['HIT','MISS','PARTIAL HIT','AMBIGUOUS']){
  earth.resolvedWatch={forecast:{id:'target',region:'Test region',radiusKm:400,center:{lat:0,lon:-90}},review:{id:'assessment',result:{status}}};
  const evidence=annotation.evidence(camera,300,300);
  assert.equal(evidence.forecastId,'target');assert.equal(evidence.reviewId,'assessment');assert.equal(evidence.status,status);
  assert.equal(evidence.anchor,status+' · FROZEN WATCH');assert.ok(Math.abs(evidence.x-150)<1e-8);
  assert.ok(Math.abs(evidence.world[2]-1.045)<1e-8);assert.equal(evidence.eventId,undefined);
 }
 earth.resolvedWatch.forecast.center.lon=90;assert.equal(annotation.evidence(camera,300,300),null);
 earth.clear(group);assert.equal(annotation.sample(),null);
 const marker=new THREE.Group();
 marker.userData.volcanoObservation={source:'USGS',id:'saved',name:'Example',lat:0,lon:-90,at:120,ground:'NORMAL',aviation:'GREEN'};
 group.add(marker);earth.asOf=120;
 const label=annotation.evidence(camera,300,300);
 assert.equal(label.volcanoRecord,'saved');assert.equal(label.measure,'NORMAL / GREEN');
 assert.equal(label.eventId,undefined);assert.equal(label.observedAt,120);
 earth.asOf=119;assert.equal(annotation.sample(),null);
});

test('a cinematic clock uses the remaining fraction without altering watch geometry',()=>{
 const earth=Object.create(Earth.prototype);
 const watch={center:{lat:12,lon:-90},radiusKm:400,validFrom:100,validUntil:500};
 const live=earth.watchVolume(watch,undefined,false);
 earth.futureWatches=true;earth.watchDisplayTime=400;
 const clock=earth.watchVolume(watch,0xb399ff,false);
 assert.equal(live.material.uniforms.remaining.value,-1);
 assert.equal(clock.material.uniforms.remaining.value,.25);
 assert.deepEqual(clock.geometry.attributes.position.array,live.geometry.attributes.position.array);
 const {bearing}=clock.geometry.attributes;
 assert.equal(bearing.getY(0),1);
 assert.equal(bearing.getX(24),1);
});
test('field change caps each run first and distinguishes zero earlier drafts from normal mode',()=>{
 const p={lat:0,lon:-180},a=new THREE.Vector4(-1,0,0,.75);
 assert.equal(fieldDifference([a,a],[a],p).change,.25);
 assert.equal(fieldDifference([a],[a,a],{...p,lon:180}).change,-.25);
 assert.equal(fieldDifference([],[a],p).change,-.75);
 const uniforms={previousCount:{value:-1},previousTargets:{value:[new THREE.Vector4()]}};
 const earth={field:{material:{uniforms}},syncField(){}};
 const compare=Earth.prototype.compareField.bind(earth);
 compare({drafts:[{center:p,modelMatch:75}]});
 assert.equal(uniforms.previousTargets.value[0].w,.75);
 assert.equal(uniforms.previousCount.value,1);
 assert.throws(()=>compare({drafts:[{},{}]}),/Too many/);
 compare({drafts:[]});assert.equal(uniforms.previousCount.value,0);
 compare(null);assert.equal(uniforms.previousCount.value,-1);
});
test('field change contour highlights respect scientific and reduced motion modes',()=>{
 const uniforms={waves:{},contours:{},phase:{},contextOpacity:{},shimmer:{}};
 const earth=Object.assign(Object.create(Earth.prototype),{controls:{},field:{visible:true,material:{uniforms}},
   fieldReference:{drafts:[]},forecastGroup:new THREE.Group(),pathGroup:new THREE.Group()});
 earth.syncField();earth.updateWatchDisplay(1500);
 assert.equal(earth.activeFieldMode(),'change');
 assert.equal(uniforms.phase.value,Math.PI/2);
 assert.equal(earth.frameInterval(0),1000/30);
 for(const flag of ['scientific','reduced']){
   earth[flag]=true;earth.syncField();earth.updateWatchDisplay(1500);
   assert.equal(uniforms.phase.value,0);
   assert.equal(earth.frameInterval(0),250);
   earth[flag]=false;
 }
});
