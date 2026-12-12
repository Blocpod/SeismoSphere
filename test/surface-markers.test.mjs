import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {SurfaceMarkers,surfaceLayout,surfaceScale,placeMagnitudes,eventDestinations,eventsInView} from '../public/surface-markers.js';

test('earthquake shortcuts follow the supplied catalog and prefer the newer of equal values',()=>{
 const quake={type:'earthquake',mag:5,depth:47,time:11,lat:12,lon:-95};
 const large={...quake,mag:6,time:10},deep={...quake,depth:487,time:8};
 const rows=[{...quake,type:'explosion',mag:7,time:18,depth:520},{...large,time:4},deep,quake,large];
 const before=structuredClone(rows);
 assert.deepEqual(eventDestinations(rows),{strongest:large,deepest:deep,newest:quake});
 assert.deepEqual(eventDestinations([deep]),{strongest:deep,deepest:deep,newest:deep});
 assert.deepEqual(eventDestinations([rows[0]]),{strongest:null,deepest:null,newest:null});
 assert.deepEqual(rows,before);
});

test('a small projected planet gets compact rings until regional zoom',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=5;
 assert.equal(surfaceScale(camera,420),.63);
 camera.position.z=1.6;
 assert.equal(surfaceScale(camera,420),1);
});

test('a strong quake near the bottom rim can use a gap beyond a plate label on a phone',()=>{
 const visible=[{x:118,y:308,r:12,index:0,space:1},{x:165,y:248,r:8,index:1,space:1}];
 const bounds={left:0,right:320,top:59,bottom:337};
 const obstacles=[{left:66,right:158,top:264,bottom:282}];
 const [first]=placeMagnitudes(visible,[{mag:5.9},{mag:4.6}],bounds,obstacles,true);
 assert.equal(first.index,0);
 assert.ok(first.cx>=27&&first.cx<=293&&first.cy<=315);
 assert.ok(first.cx+27<66||first.cx-27>158||first.cy-22>282||first.cy+22<264);
});

test('crowded surface rings yield to stronger neighbors without moving or hiding any catalog point',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;camera.updateMatrixWorld();
 const geometry=new THREE.BufferGeometry();
 const coords=[0,0,1,.008,0,1,.4,0,.916,0,0,-1];
 for(const [name,array] of Object.entries({position:coords,eventKind:[0,0,0,0],pointSize:[.045,.04,.02,.02],emphasis:[1,1,1,1]})){
   geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,name==='position'?3:1));
 }
 const points=new THREE.Points(geometry);
 const before=geometry.attributes.position.array.slice();
 const visible=surfaceLayout(points,camera,500,500);
 const catalog=['a','b','c','d'];
 assert.deepEqual(eventsInView(visible,catalog,{left:200,right:300,top:10,bottom:480}),['a','b']);
 assert.deepEqual(eventsInView(visible,catalog,{left:0,right:500,top:0,bottom:500}),['a','b','c']);
 assert.deepEqual(eventsInView(visible,catalog,{left:0,right:500,top:0,bottom:230}),[]);
 assert.deepEqual(visible.map(p=>p.index),[0,1,2]);
 assert.equal(visible[0].space,1);
 assert.ok(visible[1].space<.2);
 assert.equal(visible[2].space,1);
 geometry.setAttribute('groupRank',new THREE.Float32BufferAttribute([2,1,0,1],1));
 points.groupReplay={through:1};
 const first=surfaceLayout(points,camera,500,500);
 assert.deepEqual(first.map(p=>p.index),[1]);
 assert.equal(first[0].space,1);
 points.groupReplay.through=2;
 assert.deepEqual(surfaceLayout(points,camera,500,500).map(p=>p.index),[0,1]);
 points.groupReplay=null;
 assert.deepEqual(geometry.attributes.position.array,before);
 camera.position.z=1.35;camera.setViewOffset(500,500,10,-30,500,500);camera.updateMatrixWorld();
 const zoomed=surfaceLayout(points,camera,500,500);
 assert.ok(zoomed[1].space>.95);
 assert.ok(Math.abs(zoomed[0].x-240)<1e-6&&Math.abs(zoomed[0].y-280)<1e-6);
 camera.position.z=-4;camera.lookAt(0,0,0);camera.updateMatrixWorld();
 assert.deepEqual(surfaceLayout(points,camera,500,500).map(p=>p.index),[3]);
 assert.deepEqual([...geometry.attributes.emphasis.array],[1,1,1,1]);
});

test('strongest labels fit the viewport and skip non-earthquakes, collisions and low magnitudes',()=>{
 const bounds={left:10,right:1000,top:50,bottom:560};
 const events=[6.7,6,5.9,5.7,5.6,5.5,5.3,5.1,4,3.99].map(mag=>({mag}));
 const visible=events.map((_,index)=>({x:80+index%5*160,y:120+Math.floor(index/5)*150,r:12,space:1,index}));
 visible[0].other=true;
 visible[2].x=visible[1].x+16;
 const obstacles=[{left:430,right:670,top:60,bottom:195}];
 const labels=placeMagnitudes(visible,events,bounds,obstacles,false);
 assert.deepEqual(labels.map(p=>p.index),[1,4,5,6,7]);
 assert.equal(placeMagnitudes(visible,events,bounds,obstacles,true).length,3);
 assert.deepEqual(placeMagnitudes(visible.slice(-2),events,bounds,[],false).map(p=>p.index),[8]);
 assert.deepEqual(placeMagnitudes(visible,events,bounds,[bounds],false),[]);
});

import {overlappingEvents,groupView,groupSequence} from '../public/orbit-groups.js';
test('group replay reveals tied observations together from oldest to newest',()=>{
 const rows=[470,470,400,370,320,320,320].map(time=>({time}));
 const {starts,ranks}=groupSequence(rows);
 assert.deepEqual(starts,[4,3,2,0]);
 assert.deepEqual([...ranks],[4,4,3,2,1,1,1]);
 starts.forEach((i,n)=>assert.deepEqual(rows.filter((_,j)=>ranks[j]<=n+1),rows.filter(r=>r.time<=rows[i].time)));
});

const area={left:0,right:340,top:0,bottom:300};
function pixelGroup(count){
 const rows=Array.from({length:count},(_,i)=>({id:String(i),type:'earthquake',mag:3-i*.01,lat:0,lon:i%2?179.95:-179.95}));
 const points=rows.map((_,i)=>({x:135+i%5,y:145,index:i,r:7,space:i?0:1}));
 return {rows,points};
}
test('overlap counts use the front-facing filtered marks and keep the dateline connected',()=>{
 const {rows,points}=pixelGroup(10);
 rows[6].type='explosion';
 rows[7].lat=12;
 points[8].x=400;
 const before=structuredClone(points);
 const groups=overlappingEvents(points.slice(0,9),rows,area,true);
 assert.deepEqual(groups.map(g=>g.members),[[0,1,2,3,4,5]]);
 assert.deepEqual(points,before);
 assert.deepEqual(overlappingEvents(points.slice(0,5),rows,area,true),[]);
});
test('groups stay disjoint and do not chain along an entire coast',()=>{
 const {rows,points}=pixelGroup(18);
 points.forEach((p,i)=>p.x=75+Math.floor(i/6)*12);
 const groups=overlappingEvents(points,rows,area,true);
 assert.deepEqual(groups.map(g=>g.members.length),[12,6]);
 assert.equal(new Set(groups.flatMap(g=>g.members)).size,18);
 assert.equal(groups[0].index,0);
});
test('count targets avoid the magnitude badges and work with magnitude labels off',()=>{
 const {rows,points}=pixelGroup(12);
 rows[0].mag=5.1;
 const groups=overlappingEvents(points,rows,area,true);
 const [hit]=placeMagnitudes(points,rows,area,[],true,groups,false);
 assert.equal(hit.members.length,12);
 assert.ok(hit.cx>=48&&hit.cx<=area.right-48);
 assert.deepEqual(placeMagnitudes(points,rows,area,[area],true,groups),[]);
 assert.deepEqual(placeMagnitudes(points,rows,area,[],true,[],false),[]);
});
test('camera fits groups on the sphere across 180° and respects zoom limits',()=>{
 const {rows}=pixelGroup(10);
 const close=groupView(rows,1000,110,1.2,4);
 assert.ok(Math.abs(Math.abs(close.lon)-180)<1e-6);
 assert.equal(close.distance,1.2);
 rows[0].lat=2;
 const fit=groupView(rows,1000,100,1.2,4);
 assert.ok(fit.distance>1.2&&fit.distance<4);
 const a=(2-fit.lat)*Math.PI/180;
 assert.ok(1.009*Math.sin(a)*1000/(fit.distance-1.009*Math.cos(a))<=100.01);
 assert.equal(groupView(rows,1000,100,1.2,1.22).distance,1.22);
});

import {retainedGroup,screenSnapshot} from '../public/orbit-groups.js';
import {swarmTerrainCenter,terrainObservations,terrainPlan} from '../public/terrain-profile.js';
test('a live refresh preserves selection by ID while excluding new arrivals, withdrawals and reclassified events',()=>{
 const {rows}=pixelGroup(6);
 const next=[{...rows[2],mag:4,time:2},{...rows[5],time:3},{...rows[3],type:'explosion'}, {...rows[0],id:'new'}];
 const group=retainedGroup(rows,next,'2');
 assert.deepEqual(group.indices,[1,0]);
 assert.equal(group.index,1);
 assert.equal(group.rows[group.index].mag,4);
 assert.equal(retainedGroup(rows,next,'4'),null);
 assert.equal(retainedGroup(rows,next.slice(1),'5'),null);
});
test('overlap replay keeps the displayed cutoff, filter window and exact points independent of model bins',()=>{
 const {rows}=pixelGroup(8);
 rows.forEach((r,i)=>Object.assign(r,{provider:'USGS',time:i*1000,depth:i}));
 const filters={hours:1,search:'',filter:'all',mode:'live'};
 const snapshot=screenSnapshot(rows,groupView(rows,100,50,1.2,3),3600000,filters);
 assert.equal(snapshot.start,0);
 assert.equal(snapshot.swarm,undefined);
 assert.equal(snapshot.provider,'USGS');
 const center=swarmTerrainCenter(snapshot,'Overlapping earthquakes');
 const events=terrainObservations(terrainPlan(center),center,snapshot.events,snapshot.asOf);
 assert.deepEqual(events.map(p=>p.row),rows);
});

test('tilted rings pick only the rendered arcs and follow view offsets, zoom, and cutoff changes',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;camera.setViewOffset(1000,1000,66,-45,1000,1000);camera.updateMatrixWorld();
 const geometry=new THREE.BufferGeometry();
 const xyz=[.91,0,.43,0,0,1,0,-.91,.43,0,0,-1];
 for(const [name,array] of Object.entries({position:xyz,eventKind:[0,0,1,0],pointSize:[.06,.06,.06,.06],emphasis:[1,1,1,1]})){
   geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,name==='position'?3:1));
 }
 const points=new THREE.Points(geometry);
 points.userData.events=['rim','center','other','far'].map(id=>({id}));
 const rings=surfaceLayout(points,camera,1000,1000).filter(p=>p.ring);
 const earth={camera,points,eventGroup:{visible:true}};
 const markers=Object.assign(Object.create(SurfaceMarkers.prototype),{earth,layout:points,rings,
   projection:camera.projectionMatrix.clone(),view:camera.matrixWorld.clone()});
 assert.deepEqual(rings.map(p=>p.index),[0,1]);
 const [p,q]=rings;
 const hit=(dx,dy)=>markers.pickRing({pointerType:'mouse',clientX:17+p.x+dx,clientY:21+p.y+dy},{left:17,top:21});
 const major=.46*p.ring.diameter;
 assert.ok(p.ring.ax>.5&&Math.abs(p.ring.ay)<1e-6);
 assert.equal(q.ring.ax,0);
 assert.equal(hit(0,major).event.id,'rim');
 assert.equal(hit(major/Math.hypot(p.ring.ax,1),0).event.id,'rim');
 assert.equal(hit(major,0),null);
 assert.equal(hit(major,major),null);
 assert.equal(hit(0,0),null);
 earth.scientific=true;assert.equal(hit(0,major),null);
 earth.scientific=false;earth.points=null;assert.equal(hit(0,major),null);
 earth.points=points;camera.position.z=3;camera.updateMatrixWorld();
 assert.equal(hit(0,major),null);
});
test('isolated small earthquakes gain selectable rings on either hemisphere without moving any center',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 const geometry=new THREE.BufferGeometry();
 const xyz=[0,0,1,.3,0,.954,.302,0,.953,.6,0,.8,0,0,-1];
 for(const [name,array] of Object.entries({position:xyz,eventKind:[0,0,0,1,0],
   pointSize:Array(5).fill(.026),emphasis:Array(5).fill(1),compact:Array(5).fill(1),ringGain:Array(5).fill(0)})){
   geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,name==='position'?3:1));
 }
 const points=new THREE.Points(geometry);
 const before=geometry.attributes.position.array.slice(),gain=geometry.attributes.ringGain.array;
 for(const side of [1,-1]){
   camera.position.z=side*3;camera.lookAt(0,0,0);camera.updateMatrixWorld();
   const visible=surfaceLayout(points,camera,1000,1000);
   const isolated=side===1?0:4;
   assert.deepEqual([...gain],side===1?[1,0,0,0,0]:[0,0,0,0,1]);
   assert.deepEqual(visible.filter(p=>p.ring).map(p=>p.index),[isolated]);
   const compact=surfaceLayout(points,camera,1000,1000,false);
   const centers=rows=>rows.map(({index,x,y})=>[index,x,y]);
   assert.deepEqual(centers(visible),centers(compact));
   assert.ok(visible[0].r>compact[0].r*1.7);
   assert.ok(gain.every(value=>value===0));
 }
 assert.deepEqual(geometry.attributes.position.array,before);
});

test('a busy cell leaves its small centers compact while a distant event gets a larger ring',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;camera.updateMatrixWorld();
 const geometry=new THREE.BufferGeometry(),n=1001;
 for(const [name,value] of Object.entries({position:0,pointSize:.025,eventKind:0,emphasis:1,compact:1,ringGain:0})){
   const size=name==='position'?3:1;
   geometry.setAttribute(name,new THREE.Float32BufferAttribute(new Float32Array(n*size).fill(value),size));
 }
 for(let i=0;i<n;i++)geometry.attributes.position.setXYZ(i,i===n-1?.5:i%2?.016:-.019,0,1);
 const rows=surfaceLayout(new THREE.Points(geometry),camera,1000,1000);
 assert.equal(rows.length,n);
 assert.equal(geometry.attributes.ringGain.array.reduce((a,b)=>a+b),1);
 assert.ok(rows.at(-1).ring);
});

test('dense aftershocks share space without dropping a center, isolated symbols retain scale',()=>{
 const camera=new THREE.PerspectiveCamera(35,1,.01,100);
 camera.position.z=4;camera.updateMatrixWorld();
 const geometry=new THREE.BufferGeometry();
 const xyz=Array.from({length:90},(_,i)=>[i*.0001,0,1]).flat();
 xyz.push(.5,0,Math.sqrt(.75));
 for(const [name,array] of Object.entries({position:xyz,eventKind:Array(91).fill(0),pointSize:Array(91).fill(.07),emphasis:Array(91).fill(1),compact:Array(91).fill(1)})){
   geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,name==='position'?3:1));
 }
 const points=new THREE.Points(geometry);
 const before=geometry.attributes.position.array.slice();
 const shown=surfaceLayout(points,camera,900,900);
 const sizes=geometry.attributes.compact.array;
 assert.equal(shown.length,91);
 assert.ok(sizes[0]>.5&&sizes[0]<.6);
 assert.ok(sizes[1]>0&&sizes[1]<sizes[0]);
 assert.equal(sizes[90],1);
 assert.ok(shown[0].ring.diameter<shown[90].ring.diameter);
 assert.deepEqual(geometry.attributes.position.array,before);
 camera.position.z=-4;camera.lookAt(0,0,0);camera.updateMatrixWorld();
 surfaceLayout(points,camera,900,900);
 assert.ok(sizes.every(v=>v===1));
});
