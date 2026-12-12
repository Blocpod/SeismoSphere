import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {freshCatalog} from '../public/live-events.js';
import {catalogDetails} from '../public/catalog-details.js';
import {timeFrame,stepTarget} from '../public/time-navigation.js';
import {peakRows,peakPins} from '../public/timeline-peaks.js';
test('relative replay and future windows keep the last live cutoff until return to live',()=>{
 const hour=3600000,start=Date.UTC(2026,0,5);
 const live={live:true,asOf:start,mode:'strict'};
 const past=timeFrame(live,-72,start+18000);
 assert.equal(past.mode,'catalog-replay');
 assert.equal(timeFrame(past,-66,start+2*hour).asOf,past.asOf+6*hour);
 const future=timeFrame(past,24,start+3*hour);
 assert.equal(future.asOf,start);
 assert.equal(future.mode,'strict');
 assert.equal(future.future,true);
 const end=timeFrame(future,240,start+4*hour);
 assert.equal(end.displayTime-end.asOf,240*hour);
 assert.equal(timeFrame(end,0,start+5*hour).asOf,start+5*hour);
});
test('calendar replay retains its mode and can advance beyond the selected historical time',()=>{
 const hour=3600000,anchor=Date.UTC(2011,2,11);
 for(const mode of ['strict','catalog-replay']){
  const frame={timelineAnchor:anchor,asOf:anchor,mode};
  const next=timeFrame(frame,24,anchor+72*hour);
  assert.equal(next.mode,mode);assert.equal(next.future,false);
  assert.equal(next.asOf,anchor+24*hour);
  const projected=timeFrame({...frame,...next},96,anchor+72*hour);
  assert.equal(projected.asOf,anchor+72*hour);
  assert.equal(timeFrame({...frame,...projected},120,anchor+75*hour).asOf,projected.asOf);
 }
 assert.equal(stepTarget(-2,12,240,true),0);
 assert.equal(stepTarget(-2,12,240,false),10);
 assert.equal(stepTarget(154,24,168,false),168);
 assert.equal(stepTarget(-714,-12,240,true),-720);
});
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('peak markers preserve bin winners, distinct depth and magnitude ranks, and true UTC positions',()=>{
 const hour=3600000;
 const activity=new Function('DAY',source.slice(source.indexOf('function timelineActivity('),source.indexOf('function drawTimeline('))+'return timelineActivity;')(24*hour);
 const event=(id,h,mag,depth)=>({type:'earthquake',id,time:h*hour,mag,depth,lat:15,lon:160});
 const events=[event('a',-1,6,15),event('b',-3,5,645),event('edge',-4,4.5,300),
   event('old',-2,6,310),event('future',1,9,699),event('start',-720,4,301),
   {...event('other',-8,8,650),type:'explosion'},event('remote',-410,5,500)];
 const data=activity(events,0,0,240),rows=peakRows(data,0);
 assert.deepEqual(rows.map(r=>r.event.id),['a','remote','edge','start']);
 assert.deepEqual(peakRows(data,0,true).map(r=>r.event.id),['b','remote','start']);
 assert.equal(rows[0].count,3);
 assert.equal(rows[0].offset,719/960);
 assert.deepEqual(peakPins(rows,960,[],32).map(r=>r.event.id),['remote','a']);
 assert.deepEqual(peakPins(rows,960,[[690,745]],32).map(r=>r.event.id),['remote']);
 assert.equal(peakPins(rows,40,[],44).length,0);
});
test('timeline activity uses the loaded catalog interval, with no events beyond the cutoff',()=>{
 const activity=new Function('DAY',source.slice(source.indexOf('function timelineActivity('),source.indexOf('function drawTimeline('))+'return timelineActivity;')(24);
 const events=[-721,-720,-716,-25,-24,-23,0].map(time=>({time,type:'earthquake'}));
 events.push({time:-80,type:'explosion'});
 events[3].mag=4;events[4].mag=5;events[5].mag=7;
 const {bins,from,to,count,peaks}=activity(events,-24,0,240);
 assert.equal(peaks[173],5);assert.equal(peaks[174],-Infinity);
 assert.equal(from,0);assert.equal(to,174);assert.equal(count,4);
 assert.equal(bins[0],2);assert.equal(bins[1],0);
 assert.equal(bins[173],2);assert.equal(bins[174],0);
 assert.equal(activity(events,-24,0,40).count,count);
 const later=activity([{time:240,type:'earthquake'}],240,0,40);
 assert.equal(later.from,10);assert.equal(later.to,40);assert.equal(later.bins[39],1);
});
test('scrubbing during a live load renders only the latest requested historical cutoff',async()=>{
 const state={live:true,mode:'strict',asOf:1,analysis:{candidates:[]}};
 const applied=[],queries=[],activity=[];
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
 const load=new Function('state','api','renderEvents','activityPanel',`
  const earth=null,previewIds=new Map(),renderCatalogBadge=()=>{},setupLiveEvents=()=>({update(){}}),
   updateStatus=()=>{},renderForecasts=()=>{},renderActivity=()=>{},updateTime=()=>{},toast=()=>{};
  const sequences={update(){}},frameCover={hidden:true};
  ${loadSource}
  return load;
 `)(state,api,()=>applied.push([...state.events]),label=>activity.push(label));
 const first=load();
 Object.assign(state,{live:false,mode:'catalog-replay',asOf:20});load();
 state.asOf=10;const last=load();release();
 assert.equal(await first,true);assert.equal(await last,true);
 assert.deepEqual(activity,['REPLAY']);assert.deepEqual(applied,[[10]]);assert.equal(queries.length,2);assert.equal(state.asOf,10);
});
test('catalog details separate observation, feed and replay times and respect provider',()=>{
 const newest={type:'earthquake',time:15};
 const state={asOf:25,live:true,status:{config:{catalogProvider:'USGS'},feed:{status:'live',generated:17,fetchedAt:20}},
  events:[{type:'earthquake',time:40},{type:'explosion',time:22},newest,{type:'earthquake',time:3}]};
 assert.equal(catalogDetails(state,30).event,newest);
 assert.match(catalogDetails(state,900018).note,/freshness/);
 state.catalogError='Load failed';
 assert.match(catalogDetails(state).note,/reach the host/);
 state.status.config.catalogProvider='EMSC';
 assert.equal(catalogDetails(state).rows.length,2);
 state.live=false;
 assert.match(catalogDetails(state).note,/Replay/);
 state.future=true;
 assert.equal(catalogDetails(state).event,null);
});
test('preview skips analysis and repeated catalog notifications during load produce one more read',async()=>{
 const state={live:true,mode:'strict'},renders=[];
 let reads=0,calculations=0,release;
 const gate=new Promise(resolve=>{release=resolve;});
 const api=async url=>{
  if(url==='status')return {feed:{fetchedAt:99}};
  if(url.startsWith('events?'))return {events:[++reads],feed:{fetchedAt:reads}};
  calculations++;
  if(calculations===1)await gate;
  return {asOf:Date.now(),candidates:[]};
 };
 const loadSource=source.slice(source.indexOf('let loadPending='),source.indexOf('function showSelection'));
 const load=new Function('state','api','renderEvents','activityPanel',`
  const earth=null,previewIds=new Map(),renderCatalogBadge=()=>{},setupLiveEvents=()=>({update(){}}),
   updateStatus=s=>state.status=s,renderSwarmSummary=()=>{},renderForecasts=()=>{},renderActivity=()=>{},updateTime=()=>{},toast=()=>{};
  const sequences={update(){}},frameCover={hidden:true};
  ${loadSource}
  return load;
 `)(state,api,()=>renders.push(state.status.feed.fetchedAt),()=>assert.fail('Live load disabled activity'));
 assert.equal(await load({previewOnly:true}),true);
 assert.equal(calculations,0);
 const read=load();
 load({afterPending:true});load({afterPending:true});
 release();
 assert.equal(await read,true);
 assert.deepEqual(renders,[1,2,3]);
 assert.equal(calculations,2);
});
test('first live catalog renders while analysis is pending and survives a model failure',async()=>{
 const state={live:true,mode:'strict',asOf:1,analysis:null};
 const applied=[],list={};
 let rejectAnalysis,started;
 const pending=new Promise((_,reject)=>{rejectAnalysis=reject;});
 const calculating=new Promise(resolve=>{started=resolve;});
 const api=async url=>{
  if(url==='status')return {};
  if(url.startsWith('events?'))return {events:['observed']};
  started();
  return pending;
 };
 const loadSource=source.slice(source.indexOf('let loadPending='),source.indexOf('function showSelection'));
 const load=new Function('state','api','renderEvents','$',`
  const earth=null,renderCatalogBadge=()=>{},setupLiveEvents=()=>({update(){}}),
   updateStatus=()=>{},renderActivity=()=>{},updateTime=()=>{},toast=()=>{};
  const sequences={update(){}},frameCover={hidden:true};
  ${loadSource}
  return load;
 `)(state,api,()=>applied.push([...state.events]),()=>list);
 const result=load();
 await calculating;
 assert.deepEqual(applied,[['observed']]);
 rejectAnalysis(new Error('offline'));
 assert.equal(await result,false);
 assert.deepEqual(state.events,['observed']);
 assert.match(list.textContent,/Refresh/);
});
const body=source.slice(source.indexOf('function renderCatalogBadge('),source.indexOf('function updateStatus('))+
 source.slice(source.indexOf('async function refreshCatalogOnOpen(){'),source.indexOf("$('#refresh').onclick="));
function harness({role='owner',pending=null,loaded=true,saved=true,feed={status:'live'}}={}){
 const elements={'#refresh':{disabled:false},'#feed-status':{set innerHTML(html){this.textContent=html.replace('<i></i> ','');}}},calls=[],messages=[];
 const create=new Function('state','deviceRole','loadPending','api','load','$','toast','freshCatalog','activityPanel','let catalogSyncing=false,lastCatalogSync=0,renderFeedDetails;'+body+';return {run:refreshCatalogOnOpen,badge:renderCatalogBadge,synced:()=>lastCatalogSync};');
 const state={live:true,status:{config:{catalogProvider:'USGS'},feed:saved?{fetchedAt:1}:{}}};
 const activity=[];
 const controller=create(state,role,pending,async()=>{calls.push('fetch');return feed;},async()=>{calls.push('load');return loaded;},s=>elements[s],s=>messages.push(s),freshCatalog,label=>activity.push(label));return {...controller,state,elements,calls,messages,activity};
}
test('a launch preview cannot claim a completed sync, and navigation retains its own status',async()=>{
 let release;
 const h=harness({saved:false,pending:new Promise(resolve=>{release=resolve;})});
 const run=h.run(),badge=h.elements['#feed-status'];
 assert.equal(badge.textContent,'SYNCING CATALOG');
 const now=Date.now();
 h.state.status.feed={status:'live',generated:now,fetchedAt:now};
 h.badge();assert.equal(badge.textContent,'SYNCING · CACHED');
 h.state.live=false;h.badge();assert.equal(badge.textContent,'REPLAY');
 h.state.future=true;h.badge();assert.equal(badge.textContent,'MODEL VIEW');
 assert.deepEqual(h.activity,['SYNCING CATALOG','SYNCING · CACHED','REPLAY','MODEL VIEW']);
 release(true);await run;
 assert.equal(badge.textContent,'MODEL VIEW');
 h.state.live=true;h.state.future=false;h.badge();assert.equal(badge.textContent,'LIVE DATA');
 h.state.status.feed.generated=1;h.badge();assert.equal(badge.textContent,'CACHED · USGS');
});
test('launch refresh waits for older workspace requests and only marks rendered success',async()=>{
 let release;const pending=new Promise(resolve=>release=resolve),h=harness({pending});
 const run=h.run();await Promise.resolve();assert.deepEqual(h.calls,['fetch']);assert.equal(h.elements['#refresh'].disabled,true);
 release(true);await run;assert.deepEqual(h.calls,['fetch','load']);assert.ok(h.synced()>0);assert.equal(h.elements['#refresh'].disabled,false);
 const failed=harness({loaded:false});await failed.run();assert.equal(failed.synced(),0);assert.equal(failed.elements['#feed-status'].textContent,'CACHED · SYNC FAILED');assert.match(failed.messages[0],/workspace could not update/);assert.equal(failed.elements['#refresh'].disabled,false);
 const offline=harness({feed:{status:'stale',error:'offline'}});await offline.run();assert.equal(offline.synced(),0);assert.match(offline.messages[0],/offline/);
 const empty=harness({saved:false,feed:{status:'stale'}});await empty.run();assert.equal(empty.elements['#feed-status'].textContent,'SYNC FAILED');assert.match(empty.messages[0],/No successful USGS sync/);
 const viewer=harness({role:'viewer'});await viewer.run();assert.deepEqual(viewer.calls,[]);
});

test('resuming a live workspace refreshes the owner feed and immediately reloads paired viewers',()=>{
 const hooks=source.slice(source.indexOf('function resumeLiveCatalog(){'),source.indexOf('renderFeedDetails=setupCatalogDetails('));
 function simulate(role){
  const handlers={},calls=[],state={live:true},doc={visibilityState:'visible',addEventListener:(key,fn)=>handlers[key]=fn};
  let now=100000;
  new Function('state','deviceRole','load','refreshCatalogOnOpen','resumeVolcanoFeeds','window','document','setInterval','Date','lastCatalogSync',hooks)(
   state,role,()=>calls.push('read'),()=>calls.push('refresh'),()=>calls.push('volcanoes'),doc,doc,fn=>handlers.tick=fn,{now:()=>now},now
  );
  const tick=ms=>{now+=ms;handlers.tick();};
  tick(60000);tick(1800000);handlers.online();handlers.pageshow({persisted:false});handlers.pageshow({persisted:true});
  doc.visibilityState='hidden';tick(1800000);handlers.visibilitychange();doc.visibilityState='visible';handlers.visibilitychange();
  state.live=false;tick(1800000);handlers.online();handlers.pageshow({persisted:true});handlers.visibilitychange();
  return calls;
 }
 assert.deepEqual(simulate('owner'),['read',...Array(4).fill(['volcanoes','refresh']).flat()]);
 assert.deepEqual(simulate('viewer'),['read',...Array(4).fill(['volcanoes','read']).flat()]);
});

test('event replay selects the returned revision at the occurrence or local reception cutoff',async()=>{
 const replaySource=source.slice(source.indexOf('async function replayCatalogEvent'),source.indexOf('function selectForecast'));
 const initial={id:'USGS:a',time:100,observedAt:180,mag:6},revision={id:'USGS:b',aliases:['USGS:a'],mag:5};
 const state={events:[revision]},calls=[],selected=[],messages=[];
 const replay=new Function('state','showModelEarth','selectEvent','toast',replaySource+';return replayCatalogEvent;')(
  state,async(cutoff,mode,show)=>{calls.push([cutoff,mode]);show();},event=>selected.push(event),message=>messages.push(message)
 );
 await replay(initial,'catalog-replay');await replay(initial,'strict');
 assert.deepEqual(calls,[[100,'catalog-replay'],[180,'strict']]);assert.deepEqual(selected,[revision,revision]);
 state.events=[];await replay(initial,'strict');assert.equal(selected.length,2);assert.match(messages[0],/absent/);
});
