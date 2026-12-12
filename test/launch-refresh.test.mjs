import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('scrubbing during a live load renders only the latest requested historical cutoff',async()=>{
 const state={live:true,mode:'strict',asOf:1};
 const applied=[],queries=[];
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const api=async url=>{
  if(url==='status')return {};
  const cutoff=Number(new URLSearchParams(url.split('?')[1]).get('asOf'));
  if(url.startsWith('events?'))return {events:[cutoff]};
  queries.push(cutoff);
  if(queries.length===1)await gate;
  return {asOf:cutoff,candidates:[]};
 };
 const loadSource=source.slice(source.indexOf('let loadPending='),source.indexOf('function showSelection'));
 const load=new Function('state','api','renderEvents',`
  const earth=null,previewIds=new Map(),setupLiveEvents=()=>({update(){}}),
   updateStatus=()=>{},renderForecasts=()=>{},renderActivity=()=>{},updateTime=()=>{},toast=()=>{};
  ${loadSource}
  return load;
 `)(state,api,()=>applied.push([...state.events]));
 const first=load();
 Object.assign(state,{live:false,mode:'catalog-replay',asOf:20});load();
 state.asOf=10;const last=load();release();
 assert.equal(await first,true);assert.equal(await last,true);
 assert.deepEqual(applied,[[10]]);assert.equal(queries.length,2);assert.equal(state.asOf,10);
});
const body=source.slice(source.indexOf('async function refreshCatalogOnOpen(){'),source.indexOf("$('#refresh').onclick="));
function harness({role='owner',pending=null,loaded=true,saved=true,feed={status:'live'}}={}){
 const elements={'#refresh':{disabled:false},'#feed-status':{textContent:''}},calls=[],messages=[];
 const create=new Function('state','deviceRole','loadPending','api','load','$','toast','let catalogSyncing=false,lastCatalogSync=0;'+body+';return {run:refreshCatalogOnOpen,synced:()=>lastCatalogSync};');
 const controller=create({status:{config:{catalogProvider:'USGS'},feed:saved?{fetchedAt:1}:{}}},role,pending,async()=>{calls.push('fetch');return feed;},async()=>{calls.push('load');return loaded;},s=>elements[s],s=>messages.push(s));return {...controller,elements,calls,messages};
}
test('launch refresh waits for older workspace requests and only marks rendered success',async()=>{
 let release;const pending=new Promise(resolve=>release=resolve),h=harness({pending});
 const run=h.run();await Promise.resolve();assert.deepEqual(h.calls,['fetch']);assert.equal(h.elements['#refresh'].disabled,true);
 release(true);await run;assert.deepEqual(h.calls,['fetch','load']);assert.ok(h.synced()>0);assert.equal(h.elements['#refresh'].disabled,false);
 const failed=harness({loaded:false});await failed.run();assert.equal(failed.synced(),0);assert.equal(failed.elements['#feed-status'].textContent,'CACHED · SYNC FAILED');assert.match(failed.messages[0],/workspace could not update/);assert.equal(failed.elements['#refresh'].disabled,false);
 const offline=harness({feed:{status:'stale',error:'offline'}});await offline.run();assert.equal(offline.synced(),0);assert.match(offline.messages[0],/offline/);
 const empty=harness({saved:false,feed:{status:'stale'}});await empty.run();assert.equal(empty.elements['#feed-status'].textContent,'SYNC FAILED');assert.match(empty.messages[0],/No successful USGS sync/);
 const viewer=harness({role:'viewer'});await viewer.run();assert.deepEqual(viewer.calls,[]);
});
