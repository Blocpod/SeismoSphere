import test from 'node:test';
import assert from 'node:assert/strict';
import {loadVolcanoFeed} from '../public/volcano-feed.js';
function receiptLayer(weekly=false){
 const calls=[],data={available:true,id:'a',checkedAt:Date.now()-10*3600000};
 return {
  data,calls,key:()=>'live',queryKey:'live',pulses:{weekly},selected:{id:42},
  dialog:{querySelector:()=>({})},detail:{replaceChildren(){}},sync(){},draw(){},
  load(options){return loadVolcanoFeed(this,options);},
  async api(url,body){
   calls.push(url.split('?')[0]);
   if(body)data.checkedAt=Date.now();
   return {...data};
  }
 };
}
test('resume reads missed receipts, refreshes only due sources and preserves unchanged selections',async()=>{
 for(const weekly of [false,true]){
  const layer=receiptLayer(weekly),endpoint=weekly?'weekly-volcanoes':'volcano-status';
  await layer.load({resume:true});
  assert.deepEqual(layer.calls,[endpoint,endpoint+'-refresh',endpoint]);
  assert.equal(layer.selected.id,42);
  assert.equal(layer.refreshBusy,false);
  await layer.load({resume:true});
  assert.equal(layer.calls.length,4);
  layer.api=async()=>({...layer.data,id:'b'});
  await layer.load();
  assert.equal(layer.selected,null);
 }
});
test('paired viewers, replay and in-flight source checks never trigger a remote check',async()=>{
 for(const mode of ['viewer','replay','busy']){
  const layer=receiptLayer();
  if(mode==='replay'){layer.key=()=>'100';layer.getState=()=>({asOf:100});}
  if(mode==='busy')layer.data.busy=true;
  await layer.load({resume:true,viewer:mode==='viewer'});
  assert.deepEqual(layer.calls,['volcano-status']);
 }
});
test('failed reads stop motion, retain evidence and cannot overwrite a newer success',async()=>{
 const layer=receiptLayer(),before=layer.data;
 layer.api=async()=>{throw new Error('offline');};
 await layer.load();
 assert.equal(layer.lastError,'offline');
 assert.equal(layer.data,before);
 let reject;
 layer.api=()=>new Promise((_,fail)=>{reject=fail;});
 const late=layer.load();
 layer.api=async()=>({...before,id:'new'});
 await layer.load();
 reject(new Error('obsolete'));
 await late;
 assert.equal(layer.data.id,'new');
 assert.equal(layer.lastError,null);
});
import {activeReceipt,volcanoSequence,volcanoAnimationState,weeklyPulseRange} from '../public/volcano-animation-state.js';
test('mapped volcano playback orders actual receipts and excludes future, undated-location and premature records',()=>{
 const v={at:100,source:'USGS',kind:'change',lat:21,lon:-155,noticeTime:95};
 const report={...v,source:'GVP',kind:'report',at:120,publishedAt:new Date(120).toISOString()};
 const repeat={...v,at:150};
 const entries=[repeat,report,v,{...v,lat:null},{...v,lon:181},{...v,at:151},
  {...v,noticeTime:101},{...report,publishedAt:new Date(121).toISOString()},{...report,publishedAt:'invalid'}];
 const before=structuredClone(entries);
 assert.deepEqual(volcanoSequence(entries,150),[v,report,repeat]);
 assert.deepEqual(volcanoSequence(entries,100),[v]);
 assert.deepEqual(volcanoSequence(entries.filter(e=>e.kind==='change'),150),[v,repeat]);
 assert.deepEqual(entries,before);
});
test('a sequence must yield to a new cutoff, a different replay mode or the main timeline',()=>{
 const entry={at:120},state={playing:false,mode:'strict',asOf:120,live:false,future:false};
 assert.equal(activeReceipt(entry,state),true);
 for(const change of [{playing:true},{mode:'catalog-replay'},{asOf:119},{asOf:121},{live:true},{future:true}]){
  assert.equal(activeReceipt(entry,{...state,...change}),false);
 }
});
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
