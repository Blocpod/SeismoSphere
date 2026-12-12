import test from 'node:test';
import assert from 'node:assert/strict';
import {swarms} from '../server/engine.mjs';
import {DAY,distance} from '../server/geo.mjs';
test('swarm summaries retain geometry, equal-window rate and centroid depth change',()=>{
 const events=Array.from({length:5},(_,i)=>({id:String(i),lat:1,lon:i<2?.1:1.1,depth:i<2?10:20,time:(i<2?1:8)*DAY,mag:2})),before=structuredClone(events);
 const [s]=swarms(events,{start:0,end:10*DAY});
 assert.equal(s.count,5);assert.ok(Math.abs(s.diameterKm-distance(events[0],events[4]))<1e-9);
 assert.equal(s.rate.earlyPerDay,.4);assert.equal(s.rate.latePerDay,.6);assert.equal(s.rate.changePerDay,.2);
 assert.equal(s.migration.depthChangeKm,10);assert.ok(Math.abs(s.migration.bearingDegrees-90)<.1);assert.deepEqual(events,before);
 const [same]=swarms(events.map(e=>({...e,time:0})));assert.equal(same.rate.changePerDay,null);assert.equal(same.migration.distanceKm,null);
 assert.equal(swarms(events.slice(0,4)).length,0);
});

import {swarmSnapshot} from '../server/swarm-assessment.mjs';
import {swarmTerrainCenter,terrainPlan,terrainObservations} from '../public/terrain-profile.js';

function clusterDraft(){
 const events=Array.from({length:6},(_,i)=>({
   id:'ev'+i,lat:80+i*.23,lon:-178.01-i*.3,depth:i===5?490:i*4,mag:i,
   provider:'EMSC',type:'earthquake',observedAt:9*DAY,time:(i+1)*DAY
 }));
 const asOf=10*DAY;
 const analysis={analysisId:'retained',asOf,swarms:swarms(events,{start:0,end:asOf})};
 return {analysis,events:events.reverse(),config:{catalogProvider:'EMSC'},mode:'strict'};
}
test('cluster snapshot preserves analysis membership, order and provider',()=>{
 const draft=clusterDraft();
 draft.events.push({...draft.events[0],provider:'USGS'}, {...draft.events[1],id:'outside'});
 const result=swarmSnapshot(draft,0);
 assert.equal(result.events.length,6);
 assert.deepEqual(result.events.map(e=>e.id),result.swarm.eventIds);
 assert.equal(result.provider,'EMSC');
 assert.ok(result.events.every(e=>e.provider==='EMSC'));
 assert.throws(()=>swarmSnapshot(undefined,0),/expired/);
 for(const index of [null,-1,1,.5])assert.throws(()=>swarmSnapshot(draft,index),/index/);
 draft.events.push(draft.events[0]);
 assert.throws(()=>swarmSnapshot(draft,0),/Ambiguous/);
});
test('cluster snapshot never silently drops members or adds post-cutoff revisions',()=>{
 for(const changes of [{provider:'USGS'},{observedAt:11*DAY},{time:-1},{time:11*DAY},{type:'explosion'},{status:'deleted'}]){
   const draft=clusterDraft();
   Object.assign(draft.events[0],changes);
   assert.throws(()=>swarmSnapshot(draft,0),/Incomplete/);
 }
});
test('cluster volume fits polar outliers and compact groups without a synthetic center event',()=>{
 for(const compact of [false,true]){
   const snapshot=swarmSnapshot(clusterDraft(),0);
   if(compact)for(const e of snapshot.events)Object.assign(e,snapshot.swarm.center,{depth:2});
   const center=swarmTerrainCenter(snapshot,'Cluster');
   const plan=terrainPlan(center);
   assert.equal(center.id,undefined);
   assert.equal(center.depth,compact?2:490);
   assert.equal(plan.interpolate,compact);
   assert.equal(terrainObservations(plan,center,snapshot.events,snapshot.asOf).length,6);
 }
});
