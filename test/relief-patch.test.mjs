import test from 'node:test';
import assert from 'node:assert/strict';
import {SphereGeometry} from '../public/vendor/three.core.js';
import {globalMesh} from '../public/global-relief.js';
import {patchPlan,patchRows,coarsePatch,buildPatch,patchHeight,tileHeight} from '../public/relief-patch.js';
import {regionAt} from '../public/regional-grid.js';
import {RELIEF_RADIUS_M} from '../public/relief-grid.js';

test('one-minute samples interpolate four signed elevations in south-to-north order',()=>{
 const data=new Uint8Array(10800),view=new DataView(data.buffer);
 for(const [i,z] of [[0,-200],[2,0],[5400,200],[5402,400]])view.setUint16(i,12000+z,true);
 assert.equal(tileHeight(data,0,0),-200);
 assert.equal(tileHeight(data,.5,.5),100);
 assert.equal(tileHeight(data,.25,.75),150);
});

test('global relief matches the sphere index layout and joins the seam and both pole fans',()=>{
 const width=32,stride=width+1,rows=width/2;
 const plan={north:90,west:-180,spacing:360/width,segments:width,rows};
 const grid={heightAt:lat=>lat>=0?2200:-2000};
 const mesh=globalMesh(grid,width,5,true,true);
 const sphere=new SphereGeometry(1,width,rows);
 assert.deepEqual([...mesh.indices],[...sphere.index.array]);
 assert.deepEqual(mesh.uv,sphere.attributes.uv.array);
 assert.ok(mesh.normal.every(Number.isFinite)&&mesh.color.every(Number.isFinite));
 for(let row=0;row<=rows;row++){
  const a=3*row*stride,b=a+width*3;
  assert.deepEqual(mesh.position.slice(a,a+3),mesh.position.slice(b,b+3));
  assert.deepEqual(mesh.normal.slice(a,a+3),mesh.normal.slice(b,b+3));
 }
 for(const lon of [-180,0,180])for(const lat of [-90,-45,45,90]){
  assert.ok(Math.abs(patchHeight(plan,mesh.position,lat,lon)-grid.heightAt(lat)*5)<1);
 }
 const flat=globalMesh(grid,width,1,false,false);
 assert.ok(!flat.color);
 assert.ok(Math.abs(Math.abs(flat.position.at(-2))-1)<1/RELIEF_RADIUS_M);
});

test('high-detail regional replacement preserves shell extent and index bounds',()=>{
 for(const lon of [-180,179.99,0])for(const lat of [-90,-20,90]){
  const plan=patchPlan(lat,lon,2048);
  assert.equal(plan.span,patchPlan(lat,lon,1024).span);
  assert.ok(Math.abs(plan.spacing*60-1)<.05);
  for(const {start,count} of patchRows(plan)){
   assert.ok(start>=2048*3&&start+count<=6*2048*1023-2048*3);
  }
 }
});

test('local terrain replaces only the intended triangles, including the seam and both polar limits',()=>{
 const sphere=new SphereGeometry(1,512,256);
 for(const lat of [-90,-21,28,90])for(const lon of [-180,0,179.99]){
  const plan=patchPlan(lat,lon,512),rows=patchRows(plan);
  assert.equal(rows.reduce((count,r)=>count+r.count,0),plan.side**2*6);
  const vertices=coarsePatch(plan,sphere.attributes.position.array);
  assert.ok(vertices.every(Number.isFinite));
  for(const {start,count} of rows){
   assert.ok(start>=512*3&&start+count<=sphere.index.count-512*3);
   for(let i=start;i<start+count;i+=6){
    const tl=sphere.index.array[i+1],x=tl%513,y=Math.floor(tl/513);
    assert.ok((x-plan.left+512)%512<plan.side&&y>=plan.top&&y<plan.top+plan.side);
    assert.deepEqual([...sphere.index.array.subarray(i,i+6)],[tl+1,tl,tl+514,tl,tl+513,tl+514]);
   }
  }
 }
});

test('local surface matches the global edge, wraps the date line, respects scale and optional seafloor',()=>{
 const sphere=new SphereGeometry(1,512,256),plan=patchPlan(-20,179.9,512);
 const base=coarsePatch(plan,sphere.attributes.position.array),region=regionAt(-20,179.9);
 const bytes=new Uint8Array(2700*2700*2);
 for(const [elevation,exposed,scale] of [[-5400,false,20],[-5400,true,1],[3700,true,5]]){
  new Uint16Array(bytes.buffer).fill(elevation+12000);
  const {position,indices,uv}=buildPatch(plan,region,bytes,base,scale,exposed);
  const n=plan.segments;
  assert.equal(indices.length,n*n*6);
  assert.ok(indices.every(i=>i<(n+1)**2));
  assert.ok(uv[0]<0&&uv[n*2]>0);
  for(let j=0;j<=n;j++)for(const [x,y] of [[0,j],[j,0],[n,j],[j,n]]){
   const offset=3*(y*(n+1)+x),a=Math.floor(j/plan.sub),b=Math.min(plan.side,a+1),t=j/plan.sub-a;
   const src=k=>3*((y===j?k:y/plan.sub)*(plan.side+1)+(x===j?k:x/plan.sub));
   for(let d=0;d<3;d++)assert.ok(Math.abs(position[offset+d]-((1-t)*base[src(a)+d]+t*base[src(b)+d]))<1e-6);
  }
  for(const lon of [-179.9,179.9]){
   assert.ok(Math.abs(patchHeight(plan,position,-20,lon)-(exposed?elevation:Math.max(elevation,0))*scale)<1);
  }
  assert.equal(patchHeight(plan,position,-20,0),null);
  const center=3*(n/2*(n+1)+n/2);
  const radius=Math.hypot(...position.subarray(center,center+3));
  assert.ok(Math.abs((radius-1)*RELIEF_RADIUS_M-(exposed?elevation:Math.max(elevation,0))*scale)<.5);
 }
 assert.ok(patchPlan(28,86,1024).spacing*60<1.01);
 assert.ok(plan.spacing*60<1.76);
});
