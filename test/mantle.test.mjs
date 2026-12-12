import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function load(name){
 const vendor=new URL('../public/vendor/three.module.js',import.meta.url).href;
 const code=readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8').replace("'three'",JSON.stringify(vendor));
 return import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
}
const {vertical,bearing,advance,approach,catalogSnapshot,makeBoundaries,sampleColumn,slabLines}=await load('mantle');
const {lithospherePositions}=await load('lithosphere');
const R=6371.0088;
test('mantle navigation follows great circles through the dateline and poles',()=>{
 for(const [lat,lon,heading] of [[0,179.9,90],[89.8,0,0],[-89.9,-24,180],[-17,-179.99,255]]){
  const start={lat,lon},next=advance(start,heading,50),back=advance(next,next.heading,-50);
  assert.ok(Math.abs(vertical(next).angleTo(vertical(start))*R-50)<1e-6);
  assert.ok(vertical(back).distanceTo(vertical(start))<1e-10);
  assert.ok(bearing(back,back.heading).distanceTo(bearing(start,heading))<1e-10);
 }
 assert.throws(()=>vertical({lat:0,lon:200}));
});
test('shallow and deep camera destinations point directly at the catalog hypocenter',()=>{
 for(const [lat,lon,depth] of [[-23.8,179.38,601.7],[35,-117,2],[-89.9,140,402],[90,-170,10],[8,0,300]]){
  const e={lat,lon,depth},eye=approach(e),angle=eye.pitch*Math.PI/180;
  const sight=vertical(e).multiplyScalar(R-depth).addScaledVector(vertical(eye),eye.depth-R).normalize();
  const look=bearing(eye,eye.heading).multiplyScalar(Math.cos(angle)).addScaledVector(vertical(eye),Math.sin(angle));
  assert.ok(sight.distanceTo(look)<1e-9);
  assert.ok(eye.depth>=0&&eye.depth<=800);
 }
});
test('mantle snapshot omits future and invalid origins and holds displayed revisions',()=>{
 const e={id:'a',type:'earthquake',time:1234,depth:80,mag:3,lat:2,lon:1,place:'a'};
 const snap=catalogSnapshot([e,...[{time:1235},{depth:-1},{lon:185},{mag:NaN},{type:'quarry blast'}].map(o=>({...e,...o}))],1234);
 e.mag=7;
 assert.equal(snap.length,1);assert.equal(snap[0].mag,3);
});
test('radial probe intersects display facets at 1× even when hidden, then crosses into a new facet',()=>{
 const data=new Float32Array(4*39);
 for(const [i,[lat,lon]] of [[-1,-1],[-1,1],[1,-1],[1,1]].entries()){
  const j=i*39;
  data[j]=lat;data[j+2]=lon;
  data[j+3]=17000;data[j+12]=data[j+21]=72000;data[j+30]=172000;
 }
 const meshes=makeBoundaries(data,new Uint32Array([0,1,2,1,2,3]),lithospherePositions);
 for(const mesh of meshes)mesh.visible=false;
 const column=sampleColumn(meshes,{lat:-.8,lon:-.8});
 const same=sampleColumn(meshes,{lat:-.9,lon:-.9},column);
 const next=sampleColumn(meshes,{lat:.9,lon:.9},same);
 for(const [i,depth] of [17,72,172].entries()){
  const expected=R-(R-depth)*Math.cos(Math.PI/180)**2/vertical({lat:.9,lon:.9}).x;
  assert.ok(Math.abs(next[i].depth-expected)<.001);
  assert.equal(same[i].face,0);assert.equal(next[i].face,1);
  assert.deepEqual(next[i].nodes,[2,3,4]);
  assert.equal(meshes[i].geometry.drawRange.count,Infinity);
 }
});
test('Slab2 lines retain depth and separate disconnected contours across the dateline',()=>{
 const line=slabLines([{properties:{depth:510},geometry:{type:'MultiLineString',coordinates:[[[179,0],[180.0000000000001,0]],[[-177,-12],[-177,-13]]]}}]);
 const p=line.geometry.attributes.position;
 assert.equal(p.count,4);
 for(let i=0;i<p.count;i++)assert.ok(Math.abs(Math.hypot(p.getX(i),p.getY(i),p.getZ(i))-(R-510))<.001);
});
