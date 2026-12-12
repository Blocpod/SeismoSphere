import test from 'node:test';
import assert from 'node:assert/strict';
import {SphereGeometry} from '../public/vendor/three.core.js';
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
