import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crustCell,crustColumn} from '../server/crust.mjs';
import {boundaryHash,decodeBoundaries,sampleWall,strata} from '../public/crust-grid.js';
import {terrainFrame} from '../public/terrain-profile.js';

const metadata=JSON.parse(readFileSync('config/crust1.json'));
test('the local cut face uses the pinned CRUST1.0 data and rejects damaged boundaries',async()=>{
 assert.equal(boundaryHash,metadata.files.bnds.sha256);
 await assert.rejects(decodeBoundaries(new ArrayBuffer(metadata.files.bnds.bytes)),/verification/);
 await assert.rejects(decodeBoundaries(new ArrayBuffer(8)),/verification/);
});

test('probe and column endpoint agree on cell, sea-level sign, absent layers and open mantle',()=>{
 const bounds=new Float32Array(360*180*12);
 const bnds=[0,-4,-4,-5,-5,-5,-9,-12,-21],vp=Array(9).fill(1);
 const layers=crustColumn(metadata.layers,{bnds,vp,vs:vp,rho:vp});
 const frame=terrainFrame({lat:0,lon:179.9});
 for(const x of [-40,40]){
   const {lat,lon}=frame.location(x,0);
   assert.equal(Math.sign(lon),-Math.sign(x));
   const cell=crustCell(lat,lon);
   bounds.set(bnds.map(x=>-x),12*cell.index);
   const sample=sampleWall(bounds,frame,x,0);
   assert.deepEqual(sample.cell,cell);
   assert.equal(sample.moho,21);
   assert.equal(sample.layers.length,layers.filter(l=>l.present).length);
   for(const {index,top,bottom} of sample.layers){
     assert.equal(top,layers[index].topDepthKm);
     assert.equal(bottom,layers[index].bottomDepthKm);
     assert.equal(strata[index][0].toLowerCase(),metadata.layers[index].split(' below')[0]);
   }
 }
});

test('wall shader basis matches the probe across polar and tilted frames',()=>{
 for(const center of [{lat:89.95,lon:175},{lat:-44,lon:-171},{lat:33.6,lon:135.5}]){
   const frame=terrainFrame(center);
   for(const [x,z] of [[0,0],[-160,150],[100,-30],[650,300]]){
     const km=Math.hypot(x,z),a=km/6371.0088,k=km?Math.sin(a)/km:0;
     const [u,v,w]=frame.radial.map((r,i)=>r*Math.cos(a)+(x*frame.east[i]-z*frame.north[i])*k);
     const cell=crustCell(Math.atan2(v,Math.hypot(u,w))*180/Math.PI,Math.atan2(-w,u)*180/Math.PI);
     const location=frame.location(x,z);
     assert.deepEqual(cell,crustCell(location.lat,location.lon));
   }
 }
});
