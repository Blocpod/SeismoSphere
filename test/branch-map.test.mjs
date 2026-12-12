import test from 'node:test';
import assert from 'node:assert/strict';
import {branchRows,branchSources,placeBranches,branchFactors} from '../public/branch-map.js';

test('only distinct linked hypotheses at the displayed cutoff contribute to source counts',()=>{
 const now=40*86400000;
 const events=['A','B','C','D','E','F'].map((id,i)=>({id,time:now,mag:i,type:'earthquake'}));
 events[3].time++;events[4].time=0;events[5].type='explosion';
 const watches=[{sources:['A','B','C','C','D','E','F']},{sources:['A','B','D','E','F']},{engine:'Null',sources:['C']},{engine:'Recent-rate',sources:['C']}];
 assert.deepEqual(branchSources(watches,events,now).map(g=>[g.event.id,g.count]),[['B',2],['A',2]]);
});
test('tie scores share rank while labels and identities remain distinct',()=>{
 const rows=branchRows([88,88,79,77,77].map(modelMatch=>({modelMatch})));
 assert.deepEqual(rows.map(t=>t.rank),[1,1,3,4,4]);
 assert.deepEqual(rows.map(t=>t.number),[1,2,3,4,5]);
});
test('a dense group fits 44px touch targets without moving the geographic points',()=>{
 const points=Array.from({length:5},(_,i)=>({x:130+i,y:158-i}));
 const labels=placeBranches(points,{left:0,top:55,right:320,bottom:288},{x:136,y:178});
 for(const [i,label] of labels.entries()){
   assert.ok(label&&label.x>=22&&label.x<=298&&label.y>=77&&label.y<=266);
   for(const p of labels.slice(0,i))assert.ok(Math.hypot(p.x-label.x,p.y-label.y)>=44);
   assert.deepEqual(points[i],{x:130+i,y:158-i});
 }
 assert.deepEqual(placeBranches([{x:999,y:23}],{left:0,right:320,top:0,bottom:500}),[null]);
});

test('rule comparison sums repeated contributions, separates missing scores and shows differences first',()=>{
 const common={rule:'Source',points:15};
 const factors=branchFactors([
   {factors:[common,{rule:'Trigger',points:5},{rule:'Trigger',points:-5}]},
   {factors:[common,{rule:'Recency',points:3}]}
 ]);
 assert.deepEqual(factors,[
   {rule:'Trigger',scores:[0,null],changes:true},
   {rule:'Recency',scores:[null,3],changes:true},
   {rule:'Source',scores:[15,15],changes:false}
 ]);
});
