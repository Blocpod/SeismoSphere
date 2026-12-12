// Run after preparing the 27 pinned Slab2 grids. Check every successive
// latitude section in reverse order to avoid rescanning the full volume.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {slabVolume} from '../public/slab-surface-geometry.js';
import assert from 'node:assert/strict';
const regions=JSON.parse(readFileSync('config/slab-surfaces.json')).regions;
assert.equal(regions.length,27);
let nodes=0,triangles=0,sections=0;
for(const r of regions){
 const bytes=readFileSync('public/assets/slab-surfaces/'+r.gridFile);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256);
 const cells=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
 for(const s of [1,2]){
  const v=slabVolume(r,cells,1,s);
  assert.ok(v.rows.length&&v.count>0&&v.positions.every(Number.isFinite));
  const edges=new Map(),n=2*v.count;
  function check(a,b,c){
   for(const [i,j] of [[a,b],[b,c],[c,a]]){
    const rev=j*n+i;
    if(edges.has(rev)){const m=edges.get(rev);if(m>1)edges.set(rev,m-1);else edges.delete(rev);}
    else edges.set(i*n+j,(edges.get(i*n+j)??0)+1);
   }
  }
  function add(idx,start=0,end=idx.length){for(let k=start;k<end;k+=3)check(idx[k],idx[k+1],idx[k+2]);}
  let stop=v.indices.length,wall=v.sides.length;
  for(let j=v.rows.length-1;j>=0;--j){
   const row=v.rows[j];
   add(v.indices,row.start,stop);add(v.sides,row.cutWallStart,wall);add(row.cap);
   assert.equal(edges.size,0,r.id+' row '+row.y);
   for(let k=0;k<row.cap.length;k+=3)check(row.cap[k+2],row.cap[k+1],row.cap[k]);
   add(v.sides,row.wallStart,row.cutWallStart);
   stop=row.start;wall=row.wallStart;
  }
  assert.equal(edges.size,0,r.id+' full volume');
  if(s===1){nodes+=v.count;triangles+=(v.indices.length+v.sides.length)/3;sections+=v.rows.length;}
 }
}
console.log({regions:regions.length,nodes,triangles,sections});
