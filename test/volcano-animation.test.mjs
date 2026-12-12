import test from 'node:test';
import assert from 'node:assert/strict';
import {volcanoAnimationState,weeklyPulseRange} from '../public/volcano-animation-state.js';
test('volcano motion requires fresh eligible live evidence and respects static presentation',()=>{
 const now=Date.now(),base={enabled:true,eligible:true,live:true,checkedAt:now,now};assert.equal(volcanoAnimationState(base).active,true);
 for(const change of [{enabled:false},{eligible:false},{live:false},{scientific:true},{reduced:true},{error:'offline'},{checkedAt:now-31*60000}])assert.equal(volcanoAnimationState({...base,...change}).active,false);
 assert.equal(volcanoAnimationState({...base,weekly:true,publishedAt:now-86400000}).active,true);
 for(const publishedAt of [NaN,now+1,now-10*86400000])assert.equal(volcanoAnimationState({...base,weekly:true,publishedAt}).active,false);
});
test('weekly pulse geometry covers only current individual reports and ages out while open',()=>{
 const now=Date.now(),lifetime=9*86400000;
 const times=[now-lifetime-1,now-lifetime,now,now+100];
 assert.deepEqual(weeklyPulseRange(times,now),{start:1,count:2,nextChange:now+1});
 assert.deepEqual(weeklyPulseRange(times,now+1),{start:2,count:1,nextChange:now+100});
 assert.deepEqual(weeklyPulseRange(times,now+100),{start:2,count:2,nextChange:now+lifetime+1});
 assert.deepEqual(weeklyPulseRange([],now),{start:0,count:0,nextChange:Infinity});
 assert.equal(volcanoAnimationState({enabled:true,eligible:true,live:true,weekly:true,checkedAt:now,publishedAt:now,markerCount:0,now}).active,false);
});
