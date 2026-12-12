import test from 'node:test';
import assert from 'node:assert/strict';
import {slabPosition,slabTriangles,slabUncertaintyDepths,slabVolume,compareSlabDepth} from '../public/slab-surface-geometry.js';
import {chat} from '../server/ai.mjs';
import {nearestSlabPoint} from '../public/slab-distance.js';
import {slabSurfaceLegend} from '../public/figure.js';

test('shared export legend distinguishes source uncertainty from confidence coverage',()=>{
 assert.deepEqual(slabSurfaceLegend(null),[]);
 const slab={region:'ker',depthScale:3,uncertaintyEnvelope:{confidenceInterval:false}},before=structuredClone(slab);
 const lines=slabSurfaceLegend(slab);assert.match(lines[0],/ker.*3× EXAGGERATED/);assert.match(lines[1],/±1 PDF STANDARD DEVIATION.*NOT A CONFIDENCE INTERVAL/);assert.deepEqual(slab,before);
 assert.equal(slabSurfaceLegend({...slab,uncertaintyEnvelope:null}).length,1);
});

test('uncertainty envelope preserves source signs and gaps without assuming confidence coverage',()=>{
 const cells=new Float32Array([10,20,0,0,0,600,5,0,0,0,NaN,1,0,0,0,40,-1,0,0,0]),original=cells.slice();
 assert.deepEqual([...slabUncertaintyDepths(cells,-1)],[-10,595,NaN,NaN]);assert.deepEqual([...slabUncertaintyDepths(cells,1)],[30,605,NaN,NaN]);assert.deepEqual(cells,original);
 assert.equal(slabTriangles(2,2,slabUncertaintyDepths(cells,1)).length,0);assert.throws(()=>slabUncertaintyDepths(cells,2));assert.throws(()=>slabUncertaintyDepths([1],1));
});
test('event comparisons sample the same two triangles as the slab across the date line',()=>{
 const region={longitudeStart:179,latitudeStart:-20,width:2,height:2,step:2};
 const cells=new Float32Array([100,10,0,0,0,200,20,0,0,0,300,30,0,0,0,500,50,0,0,0]);
 const event={type:'earthquake',lon:179.5,lat:-19.5,depth:192.5};
 const original=structuredClone({event,cells});
 const first=compareSlabDepth(region,cells,event);
 assert.deepEqual(first.triangle,[0,1,2]);
 assert.equal(first.depthKm,175);
 assert.equal(first.sdKm,17.5);
 assert.equal(first.signedOffsetKm,17.5);
 assert.equal(first.withinEnvelope,true);
 const second=compareSlabDepth(region,cells,{...event,lon:-179.5,lat:-18.5});
 assert.deepEqual(second.triangle,[1,3,2]);
 assert.equal(second.depthKm,375);
 assert.equal(second.sdKm,37.5);
 assert.equal(second.signedOffsetKm,-182.5);
 assert.equal(second.withinEnvelope,false);
 assert.equal(compareSlabDepth(region,cells,{...event,lon:-179,lat:-18}).depthKm,500);
 for(const changed of [{lon:-178},{lon:NaN},{lat:-22},{depth:Infinity},{type:'quarry blast'}]){
  assert.equal(compareSlabDepth(region,cells,{...event,...changed}),null);
 }
 assert.deepEqual({event,cells},original);
 for(const missing of [NaN,-1]){
  cells[16]=missing;
  assert.equal(compareSlabDepth(region,cells,event),null);
 }
});

test('closest 3D point follows true-scale dipping triangles and excludes masked cells',()=>{
 const region={longitudeStart:179,latitudeStart:-1,width:2,height:2,step:2};
 const cells=new Float32Array(20);
 for(let i=0;i<4;i++)cells[5*i]=i%2?400:100;
 const event={type:'earthquake',lat:0,lon:-180,depth:350};
 const v=compareSlabDepth(region,cells,event),p=nearestSlabPoint(region,cells,event);
 assert.ok(p.distanceKm>0&&p.distanceKm<Math.abs(v.signedOffsetKm));
 assert.ok(p.depthKm>v.depthKm&&p.depthKm<event.depth);
 assert.ok(p.lon< -179&&p.lon> -180);
 const measured=slabPosition(p.lon,p.lat,p.depthKm),source=slabPosition(event.lon,event.lat,event.depth);
 assert.ok(Math.abs(Math.hypot(...measured.map((x,i)=>x-source[i]))*6371.0088-p.distanceKm)<1e-8);
 const corner=nearestSlabPoint(region,cells,{lon:179,lat:-1,depth:100});
 assert.ok(corner.distanceKm<1e-8);
 cells[0]=NaN;
 assert.equal(nearestSlabPoint(region,cells,event),null);
});

test('an exact grid edge can use the adjacent complete cell but never extrapolates into a gap',()=>{
 const region={longitudeStart:180,latitudeStart:-20,width:3,height:2,step:.05};
 const cells=new Float32Array(30).fill(10);cells[10]=NaN;
 const point={type:'earthquake',lon:-179.95,lat:-19.98,depth:15};
 assert.equal(compareSlabDepth(region,cells,point).column,0);
 assert.equal(compareSlabDepth(region,cells,{...point,lon:-179.94999}),null);
});

test('each cut closes both bounds and the edge of a masked hole without bridging it',()=>{
 const region={width:9,height:9,latitudeStart:-2,longitudeStart:178,step:.5};
 const cells=new Float32Array(81*5);
 for(let i=0;i<81;i++){cells[5*i]=10+i;cells[5*i+1]=15;}
 cells[40*5+1]=NaN;
 const before=cells.slice();
 for(const stride of [1,2]){
  const v=slabVolume(region,cells,1,stride);
  assert.ok(!v.nodes.includes(40));
  assert.equal(v.indices.length,((8/stride)**2-4)*12);
  assert.equal(v.sides.length,(32/stride+8)*6);
  for(const row of v.rows){
   const triangles=[...v.indices.subarray(row.start),...v.sides.subarray(row.cutWallStart),...row.cap];
   const edges=new Map();
   for(let i=0;i<triangles.length;i+=3)for(let j=0;j<3;j++){
    const a=triangles[i+j],b=triangles[i+(j+1)%3];
    const key=a+','+b;
    edges.set(key,(edges.get(key)??0)+1);
    assert.ok(Math.floor(v.nodes[a%v.count]/region.width)>=row.y);
   }
   for(const [key,n] of edges)assert.equal(edges.get(key.split(',').reverse().join(',')),n);
   for(const i of row.segments)assert.equal(Math.floor(v.nodes[i]/region.width),row.y);
  }
  for(let i=0;i<v.count;i++){
   const k=v.nodes[i];
   for(const sign of [-1,1]){
    const j=i+(sign>0?v.count:0),depth=10+k+sign*15;
    assert.equal(v.depths[j],depth);
    const expected=slabPosition(178+k%9*.5,-2+Math.floor(k/9)*.5,depth);
    assert.deepEqual(v.positions.slice(j*3,j*3+3),new Float32Array(expected));
   }
  }
 }
 assert.deepEqual(cells,before);
});

test('slab mesh retains depth and dateline coordinates without bridging masked source cells',()=>{
 const values=new Float32Array(25).fill(300),copy=values.slice();assert.equal(slabTriangles(5,5,values,2).length,24);values[1]=NaN;assert.equal(slabTriangles(5,5,values,2).length,18);values[12]=NaN;assert.equal(slabTriangles(5,5,values,4).length,0);assert.deepEqual(copy,new Float32Array(25).fill(300));
 const a=slabPosition(181,-22,600),b=slabPosition(-179,-22,600);assert.ok(Math.hypot(...a.map((v,i)=>v-b[i]))<1e-14);assert.ok(Math.abs(Math.hypot(...a)-(1-600/6371.0088))<1e-14);assert.ok(Math.abs(Math.hypot(...slabPosition(181,-22,600,5))-(1-3000/6371.0088))<1e-14);assert.throws(()=>slabPosition(0,91,300));assert.throws(()=>slabTriangles(2,2,new Float32Array(3)));
 assert.ok(Math.hypot(...slabPosition(-67.24,17.38,-.087225385))>1);
});
test('slab AI withholds an explanation that reverses the supplied depth direction',async t=>{
 const depthText='below the reference radius';let answer=depthText.replace('below','above');
 t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({answer,actions:[]})}})}));
 const context={slabEvidence:{depthText}};
 await assert.rejects(chat('Explain this node',context,{aiProvider:'ollama',localModel:'test'}),/withheld/);
 answer=depthText;assert.equal((await chat('Explain this node',context,{aiProvider:'ollama',localModel:'test'})).answer,depthText);
});
