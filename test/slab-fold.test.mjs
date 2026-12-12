import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {slabFold,foldLimits} from '../public/slab-surface-geometry.js';
import {slabSurfaceLegend} from '../public/figure.js';

const csv=rows=>new Float32Array(rows.flatMap(p=>[...p,0,0,NaN,NaN,NaN,NaN]));

test('multiple depths at the same longitude and latitude survive the date line',()=>{
 const data=csv([[179.99,0,100],[-179.99,0,100],[179.99,0,102],[-179.99,0,102]]);
 const {indices,positions,isolated}=slabFold(data);
 assert.deepEqual([...indices],[0,1,2,1,3,2]);
 assert.notEqual(positions[0],positions[6]);
 assert.deepEqual(isolated,[]);
 assert.match(slabSurfaceLegend({fold:{interpolated:true}})[0],/INTERPOLATED FOLD/);
});

test('contour breaks, missing depth rows and distant traverses stay open',()=>{
 const data=csv([100,102,110].flatMap(z=>[0,.02,2,2.02].map(x=>[x,0,z])));
 const {rows,indices,isolated}=slabFold(data);
 assert.deepEqual(rows[0].segments,[0,1,2,3]);
 assert.deepEqual([...indices],[0,1,4,1,5,4,2,3,6,3,7,6]);
 assert.deepEqual(isolated,[8,9,10,11]);
 assert.equal(slabFold(csv([[0,0,10],[.02,0,10],[0,.1,12],[.02,.1,12]])).indices.length,0);
 assert.throws(()=>slabFold(csv([[0,0,100],[0,0,90]])),/order/);
 assert.throws(()=>slabFold(data.subarray(1)),/supplement/);
});

test('all pinned overturned models respect the 3D edge bounds and account for every CSV node',()=>{
 const {regions}=JSON.parse(readFileSync('config/slab-surfaces.json'));
 const stats={};
 for(const {id,supplement:s} of regions){
  if(!s)continue;
  const raw=readFileSync('public/assets/slab-surfaces/'+s.file);
  assert.equal(createHash('sha256').update(raw).digest('hex'),s.sha256);
  const {rows,indices,positions:p,isolated}=slabFold(new Float32Array(raw.buffer,raw.byteOffset,raw.length/4));
  stats[id]=[rows.length,indices.length/3,isolated.length];
  assert.equal(new Set([...indices,...isolated]).size,s.count);
  assert.ok(p.every(Number.isFinite));
  for(let k=0;k<rows.length-1;k++){
   const row=rows[k],next=rows[k+1];
   for(let j=row.offset;j<next.offset;j+=3){
    const a=indices[j],b=indices[j+1],c=indices[j+2];
    if(a<row.start||a>=row.end||c<next.start||c>=next.end||
       !(b===a+1&&b<row.end||b===c+1&&b<next.end))assert.fail('Non-adjacent source nodes');
    for(let h=0;h<3;h++){
     const u=indices[j+h]*3,v=indices[j+(h+1)%3]*3;
     const length=6371.0088*Math.hypot(p[u]-p[v],p[u+1]-p[v+1],p[u+2]-p[v+2]);
     if(!(length>0&&length<=foldLimits.crossKm))assert.fail('Invalid display edge');
    }
   }
  }
 }
 assert.deepEqual(stats,{izu:[148,193680,0],ker:[110,161365,0],man:[135,131094,0],sol:[192,95399,2]});
});
