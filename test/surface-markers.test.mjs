import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {surfaceLayout,surfaceScale,placeMagnitudes,eventDestinations} from '../public/surface-markers.js';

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
 assert.deepEqual(visible.map(p=>p.index),[0,1,2]);
 assert.equal(visible[0].space,1);
 assert.ok(visible[1].space<.2);
 assert.equal(visible[2].space,1);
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
