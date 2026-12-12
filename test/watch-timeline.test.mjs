import test from 'node:test';
import assert from 'node:assert/strict';
import {watchWindows,windowBands} from '../public/watch-timeline.js';

const hour=3600000,now=Date.UTC(2026,0,1);
const draft={key:'a',validFrom:now,validUntil:now+240*hour,magnitude:{central:5}};
const frozen={...draft,id:'f1',mode:'prospective',engine:'DS',issuedAt:now,validFrom:now+hour+1,validUntil:now+hour+100};
const scene={asOf:now,live:true,analysis:{asOf:now,candidates:[draft]},status:{config:{catalogProvider:'USGS'}},issuedWatches:[frozen],ledgerLoaded:true};

test('a short frozen window supersedes a draft exactly during its half-open interval',()=>{
 const schedule=watchWindows(scene,now);
 assert.deepEqual(schedule.segments.map(s=>[s.frozen,s.drafts]),[[0,1],[1,0],[0,1]]);
 assert.deepEqual(schedule.at(now),[]);
 assert.deepEqual(schedule.at(frozen.validFrom-1),[draft]);
 assert.deepEqual(schedule.at(frozen.validFrom),[frozen]);
 assert.deepEqual(schedule.at(frozen.validUntil),[draft]);
 assert.deepEqual(schedule.at(draft.validUntil),[]);
 assert.doesNotMatch(windowBands(schedule,240),/NaN|Infinity/);
});

test('forecast timeline respects issue cutoff, controls, source and magnitude filter',()=>{
 const issuedWatches=[{issuedAt:now+1},{engine:'Null'},{mode:'retrospective'},{config:{catalogProvider:'EMSC'}}].map(changes=>({...frozen,...changes}));
 const time=frozen.validFrom;
 assert.deepEqual(watchWindows({...scene,issuedWatches},now).at(time),[draft]);
 const filtered=watchWindows({...scene,watchFilter:{magnitude:5}},now);
 assert.deepEqual(filtered.at(time),[]);
 assert.ok(filtered.segments.every(s=>!s.frozen&&!s.drafts));
});

test('only a consistent live or future snapshot can populate a forward timeline',()=>{
 for(const change of [{live:false},{track:{}},{asOf:now+1},{analysis:null},{status:null}]){
   assert.equal(watchWindows({...scene,...change},now),null);
 }
 const anchor=now-3*hour,schedule=watchWindows({...scene,live:false,future:true},anchor);
 assert.equal(schedule.segments[0].start,now);
 assert.deepEqual(schedule.at(anchor+240*hour),[draft]);
 assert.deepEqual(schedule.at(anchor+240*hour+1),[]);
});
