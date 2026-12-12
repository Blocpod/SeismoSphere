import test from 'node:test';
import assert from 'node:assert/strict';
import {faultSurface} from '../public/fault-surface.js';
import {terrainPlan,terrainObservations,fillTerrain} from '../public/terrain-profile.js';

const north=[[0,-.1],[0,.1]];
function model(attributes={},coordinates=north){
 return faultSurface({properties:{average_dip:'(45,30,50)',upper_seis_depth:'(2,,)',lower_seis_depth:'(12,,)',dip_dir:'E',...attributes},geometry:{type:'LineString',coordinates}});
}
function close(a,b){assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);}

test('dip is perpendicular to local strike, uses preferred depths and is independent of digitization order',()=>{
 for(const line of [north,[...north].reverse()]){
   const {fault:f}=model({},line);
   close(f.faces[0],2);close(f.faces[6],12);close(f.faces[1],-2);close(f.faces[7],-12);
   close(f.faces[2],f.trace[2]);close(f.faces[8],f.trace[2]);
   close(model({dip_dir:'270'},line).fault.faces[6],-12);
 }
});

test('no projection for missing, ambiguous or contradictory geometry',()=>{
 for(const p of [{average_dip:'(,30,60)'},{upper_seis_depth:'(nan,,)'},{upper_seis_depth:'(-2,,)'},{lower_seis_depth:'(1,,)'},{average_dip:'(0,,)'},{average_dip:'(91,,)'},{dip_dir:'N'},{dip_dir:''},{dip_dir:'W, SW'},{dip_dir:'361'}])
   assert.equal(model(p),null);
 for(const line of [[],[[0,0],[0,0]],[[0,0],[180,0]],[[0,0],[20,0]],[[0,0],[0,91]]])assert.equal(model({},line),null);
 const {fault}=model({},[...north,[.1,.1]]);
 assert.equal(fault.omitted,1);assert.equal(fault.faces.length,18);assert.equal(fault.trace.length,12);
});

test('vertical faults cross the date line without a dip side and share the terrain and catalog frame',()=>{
 const center=model({average_dip:'(90,,)',dip_dir:undefined},[[179.9,0],[-179.9,0]]);
 close(Math.abs(center.lon),180);
 const {faces}=center.fault;
 close(faces[0],faces[6]);close(faces[2],faces[8]);
 const plan=terrainPlan(center,10);
 assert.equal(plan.width,70);
 const row={type:'earthquake',depth:4,time:5,lat:0,lon:-179.9};
 const hits=terrainObservations(plan,center,[row,{...row,time:6},{...row,lon:0}],5);
 assert.equal(hits.length,1);close(hits[0].x,faces[3]);close(hits[0].z,faces[5]);
});

test('a close-range terrain sample at the date line and equator blends four tiles',()=>{
 const plan=terrainPlan({lat:0,lon:180,fault:{width:70}},50);
 const heights=new Float32Array(plan.stride**2);
 assert.equal(plan.interpolate,true);
 assert.equal(plan.tiles.size,4);
 let i=0;
 for(const addresses of plan.tiles.values()){
   const bytes=new Uint8Array(900*900*2);
   const value=12000+10*++i;
   for(let j=1;j<addresses.length;j+=3){
     bytes[addresses[j]]=value&255;bytes[addresses[j]+1]=value>>8;
   }
   fillTerrain(heights,addresses,bytes,plan.interpolate);
 }
 close(heights[25*51+25],25);
});
