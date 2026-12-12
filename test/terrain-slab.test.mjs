import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainSlabBounds,localSlabMesh} from '../public/terrain-slab-geometry.js';
import {terrainFrame} from '../public/terrain-profile.js';
import {compareSlabDepth} from '../public/slab-surface-geometry.js';

const region={longitudeStart:179,latitudeStart:-1,width:5,height:5,step:.5};
const center={lat:0,lon:-179.5};
const grid=()=>Float32Array.from({length:125},(_,i)=>i%5===0?10+Math.floor(i/5):1);
const plan={width:500,frame:terrainFrame(center)};
const bounds=terrainSlabBounds(region,center,plan.width);

test('terrain crop uses continuous Slab2 longitudes and retains a halo across 180°',()=>{
 assert.deepEqual(bounds,{left:0,first:0,columns:5,rows:5,central:true});
 assert.equal(terrainSlabBounds(region,{lat:0,lon:0},300),null);
 assert.deepEqual(terrainSlabBounds(region,center,8),{left:1,first:0,columns:4,rows:5,central:true});
 const polar={...region,latitudeStart:88};
 assert.ok(terrainSlabBounds(polar,{lat:89.8,lon:0},500));
});
test('local surface aligns with catalog coordinates and preserves the regular model triangle order',()=>{
 const cells=grid(),{positions,indices}=localSlabMesh(region,cells,bounds,plan,100);
 assert.equal(indices.length,16*6);
 assert.deepEqual([...indices.slice(0,6)],[0,1,5,1,6,5]);
 const node=13;
 assert.deepEqual([...positions.slice(node*3,node*3+3)],[0,-23,0]);
 const point={lat:-.125,lon:-179.625,type:'earthquake',depth:11};
 const comparison=compareSlabDepth(region,cells,point);
 const depth=comparison.triangle.reduce((d,i,j)=>d-positions[i*3+1]*comparison.weights[j],0);
 assert.equal(depth,comparison.depthKm);
});
test('masked grid cells stay open and no triangles remain below the block',()=>{
 const cells=grid();
 cells[13*5]=NaN;
 const {indices}=localSlabMesh(region,cells,bounds,plan,100);
 assert.equal(indices.length,12*6);
 assert.ok(!indices.includes(13));
 assert.equal(localSlabMesh(region,cells,bounds,plan,4).indices.length,0);
 assert.throws(()=>localSlabMesh(region,cells.subarray(1),bounds,plan,100),/dimensions/);
});
test('a small block between source nodes retains the intersecting triangles',()=>{
 const point={lat:.24,lon:179.24},small={width:6,frame:terrainFrame(point)};
 const crop=terrainSlabBounds(region,point,small.width);
 const {indices}=localSlabMesh(region,grid(),crop,small,60);
 assert.ok(indices.length>0&&indices.length<16*6);
});

test('depth bounds do not bridge absent uncertainties or remove available depth cells',()=>{
 const cells=grid();
 for(const invalid of [NaN,-1,6371]){
   cells[13*5+1]=invalid;
   const mesh=localSlabMesh(region,cells,bounds,plan,100);
   assert.equal(mesh.indices.length,16*6);
   assert.equal(mesh.boundsIndices.length,12*6);
   assert.ok(!mesh.boundsIndices.includes(13));
   assert.equal(mesh.sd[0],1);
 }
});
