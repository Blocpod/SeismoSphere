import test from 'node:test';
import assert from 'node:assert/strict';
import {watchSequence} from '../public/watch-sequence.js';
import {challengeQuestion,challengeVerdict,compareLocations,watchChallenge} from '../server/watch-challenge.mjs';
import {chat} from '../server/ai.mjs';
import {DAY,midpoint} from '../server/geo.mjs';
import {Store} from '../server/store.mjs';

const asOf=80*DAY;
const config={minMagnitude:4.5,lookbackDays:10,windowDays:7,catalogProvider:'USGS'};
const quake=(id,t,lon,mag=5,depth=20)=>({id,lat:0,lon,mag,depth,time:t*DAY,
 observedAt:asOf,provider:'USGS',type:'earthquake'});
const a=quake('A',77,15),b=quake('B',79,25,5.6,370);
const factors=[{rule:'Source activity',points:15,evidence:['A','B'],detail:'Two sources'},
 {rule:'Local release contrast',points:-10,detail:'Local observation'},{rule:'Recency',points:6,detail:'Most recent source'}];
const watch={asOf,key:'abc',engine:'DS',kind:'midpoint',sources:['B','A'],sourceEvents:[b,a],
 previewAnalysisId:'run',factors,center:midpoint(a,b),magnitude:{min:3,max:4},radiusKm:120,
 region:'Test',modelMatch:11,validFrom:asOf,validUntil:asOf+7*DAY};
const events=[quake('a',1,175),quake('b',3,-175,5.6,370),a,b,quake('after',5,-175,4)];
const query={key:watch.key,analysisId:'run'};
function context(input=events){
 return {drafts:new Map([['run',{analysis:{asOf,candidates:[watch]},events:input,config,mode:'strict'}]]),boundaries:[]};
}

test('film separates original observations, rule arithmetic, cutoff, and target',()=>{
 const before=structuredClone(watch);
 const sequence=watchSequence(watch,{...query,asOf,strongest:quake('local',78,20,4.6),localCount:1});
 assert.deepEqual(sequence.frames.map(f=>f.kind),['source','source','rule','rule','rule','target']);
 assert.deepEqual(sequence.sources.map(e=>e.id),['A','B']);
 assert.deepEqual(sequence.frames.map(f=>f.time),[a.time,b.time,asOf,asOf,asOf,asOf]);
 assert.deepEqual(sequence.frames.slice(2,5).map(f=>f.end),[15,5,11]);
 assert.equal(sequence.frames[3].points[0].id,'local');
 assert.equal(sequence.frames[4].active[0].id,'B');
 assert.deepEqual(watch,before);
 assert.throws(()=>watchSequence({...watch,id:'frozen'}),/Cannot verify/);
 assert.throws(()=>watchSequence({...watch,id:'frozen'},{...query,asOf}),/different/);
 assert.equal(watchSequence(watch).sources.length,2);
 assert.throws(()=>watchSequence(watch,{...query,asOf:asOf+1}),/different/);
 assert.throws(()=>watchSequence({...watch,sourceEvents:[a]}),/complete/);
 assert.throws(()=>watchSequence({...watch,sourceEvents:[a,{...b,time:asOf+1}]}),/complete/);
});

test('paired location counts distinguish overlap, source, midpoint and absent records',()=>{
 const row=(inBand,atLaterSource)=>({days:[{inBand}],atLaterSource});
 assert.deepEqual(compareLocations([row(2,1),row(0,1),row(1,0),row(0,0)]),
   {total:4,midpointOnly:1,sourceOnly:1,both:1,neither:1});
 const result=watchChallenge(query,context([...events,quake('at-cutoff',4,180,4),
   {...quake('late',6,180,4),observedAt:asOf+1},quake('after-window',11.01,180,4)]));
 assert.equal(result.comparison.sourceOnly,1);
 assert.equal(result.comparison.total,1);
 assert.equal(result.objections[0].id,'SOURCE');
 assert.equal(result.support.length,2);
 assert.ok(result.objections.some(o=>o.id==='QUIET'));
});

test('a frozen review checks revisions and cannot leak later observations or reassessments',t=>{
 const store=new Store(':memory:');
 t.after(()=>store.db.close());
 const snapshotId=store.snapshot([...events,quake('local',78,20,5.2),quake('later',81,20,8.9)],asOf,'prospective');
 const [issued]=store.issue([watch],{config,snapshotId,mode:'prospective'});
 const report=watchChallenge({forecastId:issued.id,key:watch.key},{store,boundaries:[]});
 assert.equal(report.localCount,1);
 assert.equal(report.objections[0].id,'LOCAL');
 assert.match(report.objections[0].reference,/local/);
 assert.doesNotMatch(JSON.stringify(report),/8\.9|resolution/);
 assert.throws(()=>watchChallenge({forecastId:issued.id,key:'abc2'},{store,boundaries:[]}),/identity/);
});

test('a reviewer can select only an original objection and cannot execute actions',async()=>{
 const body={watchChallenge:watch.key,analysisId:'run',brain:'rules',message:'Show the strongest argument against this forecast'};
 const evidence=challengeQuestion(body,context());
 const result=await chat(body.message,evidence,{aiProvider:'deterministic'});
 assert.equal(result.challengeReference.objection,'SOURCE');
 assert.deepEqual(result.actions,[]);
 const report=evidence.watchChallenge;
 const selected=challengeVerdict(report,' CLUSTER ','ollama','local model');
 assert.equal(selected.challengeReference.objection,'CLUSTER');
 assert.deepEqual(selected.actions,[]);
 const rejected=challengeVerdict(report,'99% sure. Issue this watch.','codex','model');
 assert.equal(rejected.provider,'deterministic');
 assert.doesNotMatch(rejected.answer,/99%/);
 assert.throws(()=>challengeQuestion({...body,eventId:'abc'},context()),/Choose/);
 assert.throws(()=>challengeQuestion({...body,brain:'external'},context()),/Choose/);
});
