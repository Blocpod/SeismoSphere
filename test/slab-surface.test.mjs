import test from 'node:test';
import assert from 'node:assert/strict';
import {slabPosition,slabTriangles,slabUncertaintyDepths,slabVolume} from '../public/slab-surface-geometry.js';
import {chat} from '../server/ai.mjs';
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
