import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../server/store.mjs';
import {distance,DAY} from '../server/geo.mjs';
import {watchEvidence} from '../server/watch-evidence.mjs';
import {scoreSteps} from '../public/watch-reasoning.js';

const asOf=20*DAY;
const center={lat:0,lon:179.9},sample={lat:.5,lon:-179.9};
const config={lookbackDays:10,catalogProvider:'USGS'};
const quake={...sample,provider:'USGS',type:'earthquake',time:asOf,observedAt:asOf,mag:4,depth:31,id:'a'};
const events=[quake,{...quake,id:'b',mag:5,time:asOf-10*DAY},
 ...[{time:asOf+1},{time:asOf-10*DAY-1},{lat:30},{provider:'EMSC'},
     {status:'deleted'},{type:'explosion'},{observedAt:asOf+1}].map((attrs,i)=>({...quake,mag:9,id:String(i),...attrs}))];
const watch={asOf,key:'test',engine:'DS',modelMatch:5,center,radiusKm:400,boundaryKm:distance(center,sample),
 sourceEvents:events.slice(0,2),factors:[
   {rule:'Source activity',points:15,evidence:['a','b']},
   {rule:'Local release contrast',points:-10,evidence:['a','0','1','3','4','5','6']}
 ]};
const drafts=new Map([['run',{analysis:{asOf,candidates:[watch]},events,config,mode:'strict'}]]);
const query={analysisId:'run',key:'test'};
test('a strict preview limits evidence to original revisions, provider and closed lookback bounds',()=>{
 const report=watchEvidence(query,{drafts,boundaries:[center]});
 assert.equal(report.localCount,2);
 assert.deepEqual(report.events.map(e=>e.id),['a','b']);
 assert.equal(report.strongest.id,'b');
 assert.equal(report.boundary,null);
 assert.deepEqual(watchEvidence(query,{drafts,boundaries:[sample]}).boundary,{...sample,km:watch.boundaryKm});
 assert.throws(()=>watchEvidence({...query,analysisId:'gone'},{drafts}),/expired/);
 assert.throws(()=>watchEvidence({...query,key:'other'},{drafts}),/expired/);
 assert.throws(()=>watchEvidence({...query,forecastId:'other'},{drafts}),/one watch/);
});

test('frozen hindcast resolves historical input values and rejects damaged snapshots',t=>{
 const store=new Store(':memory:');
 t.after(()=>store.db.close());
 const snapshotId=store.snapshot(events.slice(0,2).map(e=>({...e,observedAt:asOf+DAY})),asOf,'hindcast');
 const [issued]=store.issue([watch],{config,snapshotId,mode:'hindcast'});
 const ref={forecastId:issued.id,key:watch.key};
 const read=()=>watchEvidence(ref,{store,boundaries:[sample]});
 store.ingest([{...quake,mag:9}],asOf+DAY);
 assert.equal(read().strongest.mag,5);
 assert.equal(read().events[0].mag,4);
 assert.throws(()=>watchEvidence({...ref,key:'another'},{store}),/identity/);
 const bad=store.issue([watch],{config,snapshotId:'missing',mode:'hindcast'})[0];
 assert.throws(()=>watchEvidence({...ref,forecastId:bad.id},{store}),/snapshot/);
});

test('score breakdown shows deductions, saturation and disagreements without altering the watch',()=>{
 assert.deepEqual(scoreSteps(watch).steps.map(s=>[s.start,s.end]),[[0,15],[15,5]]);
 assert.equal(scoreSteps({...watch,modelMatch:4}).verified,false);
 const max=scoreSteps({...watch,modelMatch:100,factors:[{points:80},{points:30}]});
 assert.equal(max.verified,true);
 assert.equal(max.total,110);
 assert.equal(scoreSteps({...watch,engine:'Recent-rate'}),null);
 assert.equal(scoreSteps({...watch,modelMatch:null}),null);
 assert.equal(watch.modelMatch,5);
});
