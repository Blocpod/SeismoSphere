import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../public/vendor/three.module.js';

async function moduleUrl(file){
 const code=(await readFile(new URL('../public/'+file,import.meta.url),'utf8'))
  .replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href));
 return 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
}
const mantle=await moduleUrl('mantle.js');
const source=(await readFile(new URL('../public/spatial-mantle.js',import.meta.url),'utf8'))
 .replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href))
 .replace("'./mantle.js'",JSON.stringify(mantle))
 .replace("'./lithosphere.js'",JSON.stringify(await moduleUrl('lithosphere.js')));
const {mantlePlacement,mantleLocation,mantleHit,viewingPoint,spatialMantle}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const {vertical}=await import(mantle);
const R=6371.0088;
test('VR mantle maps a tracked head to true depth without adding head pitch, roll or vertical drift',()=>{
 for(const at of [{lat:-22,lon:-177,depth:140},{lat:82,lon:179.99,depth:0},{lat:-89,lon:0,depth:680}]){
  const viewer=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.35,2,.12)).setPosition(1,1.7,-.5);
  const transform=mantlePlacement(at,viewer),inverse=transform.clone().invert();
  assert.ok(transform.determinant()>0);
  const get=v=>mantleLocation(inverse,v),actual=get(viewer);
  assert.ok(vertical(at).distanceTo(vertical(actual))<1e-10);
  assert.ok(Math.abs(at.depth-actual.depth)<1e-8);
  assert.ok(vertical(at).transformDirection(transform).distanceTo(new THREE.Vector3(0,1,0))<1e-10);
  const higher=get(viewer.clone().setPosition(1,1.8,-.5));
  assert.ok(Math.abs(at.depth-higher.depth-10)<1e-8);
  const east=get(viewer.clone().setPosition(2,1.7,-.5));
  assert.ok(Math.abs((R-east.depth)**2-(R-at.depth)**2-100**2)<1e-6);
 }
});
test('VR targets stay above the control panel and ahead of the viewer at different depths',()=>{
 for(const [lat,lon,depth] of [[-23.8,179.4,601.7],[-89.88,-170,355],[0,-31,4],[66,55,117]]){
  const e={lat,lon,depth},at=viewingPoint(e);
  const pos=vertical(e).multiplyScalar(R-depth).applyMatrix4(mantlePlacement(at,new THREE.Matrix4()));
  assert.ok(Math.abs(pos.x)<1e-8&&pos.z<-.55&&pos.y>0);
 }
});
test('controller selection excludes events behind the viewer, off ray and beyond the render cutoff',()=>{
 const events=new THREE.Float32BufferAttribute([0,0,150, 0,0,-1250, 20,0,-50, .7,0,-50, .8,0,-200],3);
 const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,0,-1));
 assert.equal(mantleHit(ray,events,new THREE.Vector3()),4);
 ray.direction.set(0,1,0);
 assert.equal(mantleHit(ray,events,new THREE.Vector3()),-1);
});
test('VR mesh jumps use local display facets, keep source positions and discard late slab loads',async()=>{
 const nodes=new Float32Array(4*39);
 for(const [i,[lat,lon]] of [[-2,-2],[-2,2],[2,-2],[2,2]].entries()){
  const j=39*i;
  nodes[j]=lat;nodes[j+2]=lon;
  nodes[j+3]=15000;nodes[j+12]=nodes[j+21]=70000;nodes[j+30]=170000;
 }
 let release;
 const geology={load:()=>new Promise(resolve=>{release=resolve;}),features:[]};
 const data={nodes,faces:new Uint32Array([0,1,2,1,2,3]),earth:{geology}};
 const event={type:'earthquake',id:'quake',time:8,lat:0,lon:0,depth:120,mag:5};
 const view=spatialMantle(data,{events:[event],asOf:10,chosen:'quake',mode:'strict'});
 event.depth=600;
 const viewer=new THREE.Matrix4(),listener=new THREE.PerspectiveCamera();
 view.update(viewer,listener);
 assert.equal(view.selected.depth,120);
 assert.ok(Math.abs(view.current.depth-142)<1e-9);
 assert.ok(Math.abs(listener.position.length()-(R-142)/R)<1e-10);
 view.jump('lid');assert.match(view.update(viewer).join(' '),/Mantle lid/);
 view.jump('asthenosphere');assert.match(view.update(viewer).join(' '),/Asthenosphere/);
 view.jump(-250);view.update(viewer);assert.ok(Math.abs(view.current.depth)<1e-8);
 view.dispose();release();await Promise.resolve();
 assert.equal(view.scene.children.length,0);assert.ok(!view.slabs);
});
