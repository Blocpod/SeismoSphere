import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveEventTracker,liveMarkerArrivals} from '../public/live-events.js';
test('pending sources survive a preferred ID change and drop withdrawals without repeating arrivals',()=>{
 const tracker=new LiveEventTracker();
 const source=(id,mag,aliases=[])=>({id,aliases,time:105,mag,depth:405,provider:'USGS',type:'earthquake'});
 const update=(now,events)=>tracker.update(events,{live:true,provider:'USGS',now,feed:{status:'live',generated:now,fetchedAt:now},
  triggerDepth:300,minMagnitude:4.5,strictDepth:true});
 update(100,[source('a',5,['x'])]);
 assert.deepEqual(update(110,[source('x',6),source('b',5),source('c',6),{...source('d',7),depth:300}]).map(r=>r.id),['c','b']);
 assert.deepEqual(update(115,[source('y',6,['c']),source('b',4.7),source('d',8)]),[]);
 assert.deepEqual(tracker.pending.map(r=>r.id),['y','b']);
 assert.deepEqual(update(120,[{...source('y',6),status:'deleted'},source('b',4.8),source('e',5)]).map(r=>r.id),['e']);
 assert.deepEqual(tracker.pending.map(r=>r.id),['b','e']);
 assert.deepEqual(update(130,[source('b',4),source('e',6)]),[]);
 assert.equal(tracker.current.id,'e');
 assert.deepEqual(update(110,[source('again',7)]),[]);
 assert.equal(tracker.current,null);
});
test('source monitoring re-arms on long gaps and feed rollbacks without playing catch-up',()=>{
 const tracker=new LiveEventTracker();
 const update=(now,generated,id)=>tracker.update([{id,type:'earthquake',time:now-1,mag:5,depth:401}],
  {live:true,provider:'USGS',now,feed:{status:'live',generated,fetchedAt:now},triggerDepth:300,minMagnitude:4.5});
 update(100,100,'one');
 assert.deepEqual(update(109,90,'two'),[]);
 assert.deepEqual(update(1000000,1000000,'three'),[]);
 assert.equal(update(1000010,1000010,'four')[0].id,'four');
});
test('live ring animation uses fresh arrivals, excluding replays, revisions and historical imports',()=>{
 const tracker=new LiveEventTracker(),s={live:true,status:{config:{catalogProvider:'USGS'}},events:[]};
 const next=(now,events)=>{
   s.asOf=now;s.events=events;s.status.feed={status:'live',generated:now,fetchedAt:now};
   return liveMarkerArrivals(tracker,s).map(e=>e.id);
 };
 const event=(id,time)=>({time,id,mag:1,depth:-1,type:'earthquake'});
 assert.deepEqual(next(100,[event('initial',50)]),[]);
 assert.deepEqual(next(110,[event('initial',105),event('a',108),{...event('b',109),type:'explosion'}]),['a']);
 assert.deepEqual(next(120,[event('a',118)]),[]);
 assert.deepEqual(next(1000000,[event('late',125)]),[]);
 s.live=false;
 assert.deepEqual(next(110,[event('past',1)]),[]);
 s.live=true;
 assert.deepEqual(next(1000010,[event('return',1000005)]),[]);
 s.status.config.catalogProvider='EMSC';
 assert.deepEqual(next(1000020,[event('import',1000015)]),[]);
});
test('live source notices exclude initial catalogs, revisions, delayed historical arrivals and replay',()=>{
 const tracker=new LiveEventTracker(),event=(id,time,extra={})=>({id,time,type:'earthquake',mag:5,depth:400,...extra}),options=now=>({live:true,provider:'USGS',now,feed:{status:'live',generated:now,fetchedAt:now},triggerDepth:300,minMagnitude:4.5});
 assert.deepEqual(tracker.update([event('initial',90),event('revision',95,{mag:2})],options(100)),[]);
 const next=[event('initial',90),event('revision',95,{mag:6}),event('late',99),event('new',101),event('large',102,{mag:6}),event('shallow',103,{depth:5}),event('explosion',103,{type:'explosion'}),event('future',1000)];
 assert.deepEqual(tracker.update(next,options(110)).map(e=>e.id),['large','new']);
 assert.deepEqual(tracker.update(next,options(111)),[]);
 assert.deepEqual(tracker.update(next,{...options(112),live:false}),[]);
 assert.deepEqual(tracker.update([...next,event('during-replay',113)],options(120)),[]);
 assert.deepEqual(tracker.update([event('provider-switch',121)],{...options(122),provider:'EMSC'}),[]);
});
test('stale or future feed receipts do not arm monitoring or announce events',()=>{
 const tracker=new LiveEventTracker(),e={id:'new',type:'earthquake',time:2,depth:300,mag:4.5},o={live:true,provider:'USGS',now:1,triggerDepth:300,minMagnitude:4.5};
 for(const feed of [{status:'stale',fetchedAt:1},{status:'live',generated:2,fetchedAt:2},{status:'live',generated:-900000,fetchedAt:-900000}])assert.deepEqual(tracker.update([],{...o,feed}),[]);
 assert.equal(tracker.started,null);
 tracker.update([],{...o,feed:{status:'live',generated:1,fetchedAt:1}});
 assert.deepEqual(tracker.update([e],{...o,now:3,feed:{status:'stale',fetchedAt:1}}),[]);
 assert.deepEqual(tracker.update([e],{...o,now:4,feed:{status:'live',generated:4,fetchedAt:4}}),[e]);
});

test('visible notice follows corrections and clears on retraction, threshold changes, or stale data',()=>{
 const tracker=new LiveEventTracker(),o={live:true,provider:'USGS',now:10,feed:{status:'live',generated:10,fetchedAt:10},triggerDepth:300,minMagnitude:4.5};
 tracker.update([],o);o.now=20;
 const event={id:'observed',time:15,type:'earthquake',depth:400,mag:5,place:'original'};
 tracker.update([event],o);assert.equal(tracker.current,event);
 const corrected={...event,mag:4.8,depth:350,place:'corrected'};
 assert.deepEqual(tracker.update([corrected],o),[]);assert.equal(tracker.current,corrected);
 tracker.update([{...corrected,mag:4}],o);assert.equal(tracker.current,null);
 tracker.update([corrected],o);assert.equal(tracker.current,null); // Revision is not a new arrival.
 tracker.update([{...event,id:'second'}],o);assert.equal(tracker.current.id,'second');
 tracker.update([],o);assert.equal(tracker.current,null);
 tracker.update([{...event,id:'third'}],o);tracker.update([{...event,id:'third'}],{...o,triggerDepth:500});assert.equal(tracker.current,null);
 tracker.update([{...event,id:'fourth'}],o);tracker.update([{...event,id:'fourth'}],{...o,feed:{status:'stale',fetchedAt:10}});assert.equal(tracker.current,null);
});
