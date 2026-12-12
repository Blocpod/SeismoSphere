import test from 'node:test';
import assert from 'node:assert/strict';
import {ActivityMonitor,activitySnapshot,activityReplay} from '../public/activity-monitor.js';

const now=Date.UTC(2026,11,12,15),h=3600000;
const row=(id,time=now-1,extra={})=>({id:String(id),time,provider:'USGS',type:'earthquake',lat:-1.5,lon:-179.5,mag:2,depth:7,...extra});
function state(events,asOf=now){
 return {live:true,asOf,events,mode:'strict',status:{config:{catalogProvider:'USGS'},
   feed:{status:'live',fetchedAt:asOf,generated:asOf}}};
}
const snapshot=(events,asOf=now,hours=1)=>activitySnapshot(state(events,asOf),hours,asOf);
const rows=Array.from({length:5},(_,i)=>row(i,now-1000-i));

test('activity uses two equal disjoint windows, preserves revisions and exports a reproducible selection',()=>{
 const events=[row('excluded',now-2*h),row('first',now-2*h+1),row('middle',now-h),
   row('next',now-h+1),...rows,row('last',now,{mag:4.5}),row('future',now+1)];
 const before=structuredClone(events);
 const report=snapshot(events),[cell]=report.increases;
 assert.deepEqual([cell.early,cell.late,cell.key],[2,7,'-2:-180']);
 assert.equal(cell.latest.id,'last');
 assert.equal(cell.peak.id,'last');
 assert.equal(report.significant.length,1);
 assert.deepEqual(events,before);
 const exportData=JSON.parse(JSON.stringify(activityReplay(report,cell)));
 assert.equal(exportData.events.length,9);
 assert.equal(exportData.activity.histogram[0],1);
 assert.equal(exportData.activity.histogram[11],1);
 assert.equal(exportData.activity.histogram[12],1);
 assert.equal(exportData.activity.histogram[23],6);
 assert.equal(exportData.middle,now-h);
 assert.equal(exportData.feed.generated,now);
 assert.equal(exportData.maxMagnitude,4.5);
 assert.deepEqual(exportData.events.at(-1),events.at(-2));
});

test('both increase conditions are required and adjacent cells, duplicates and other sources are excluded',()=>{
 const four=rows.slice(0,4);
 assert.equal(snapshot([...four,row(0),row('dup',now,{aliases:['0']}),row('d',now,{lon:179.9}),
   row('e',now,{provider:'EMSC'}),row('f',now,{type:'quarry blast'}),row('g',now,{depth:NaN})]).increases.length,0);
 const early=[row('a',now-h),row('b',now-h),row('c',now-h)];
 assert.equal(snapshot([...rows,...early]).increases.length,0);
 assert.equal(snapshot([...rows,...early,row('sixth')]).increases.length,1);
 assert.equal(snapshot(rows).increases[0].early,0);
});

test('only fresh USGS live observations can be monitored',()=>{
 for(const patch of [{live:false},{future:true},{catalogError:'offline'},{asOf:now+1},{asOf:now-900001}]){
   assert.equal(activitySnapshot({...state(rows),...patch},1,now),null);
 }
 for(const patch of [{status:'stale'},{error:'unavailable'},{generated:now-900001},{fetchedAt:now+1}]){
   const s=state(rows);Object.assign(s.status.feed,patch);
   assert.equal(activitySnapshot(s,1,now),null);
 }
 const s=state(rows);
 assert.equal(activitySnapshot(s,3,now),null);
 s.status.config.catalogProvider='EMSC';
 assert.equal(activitySnapshot(s,1,now),null);
});

test('a new crossing and significant arrival are counted once, then retracted or acknowledged',()=>{
 const tracker=new ActivityMonitor(),before=rows.slice(0,4);
 const after=[...before,row('new',now+1,{mag:4.5})];
 tracker.update(snapshot(before));
 assert.equal(tracker.pending.size,0);
 tracker.update(snapshot(after,now+10));
 assert.deepEqual([...tracker.pending.keys()],['new','-2:-180']);
 tracker.update(snapshot(after,now+20));
 assert.equal(tracker.pending.size,2);
 tracker.update(snapshot([...before,row('new',now+1)],now+30));
 assert.deepEqual([...tracker.pending.keys()],['-2:-180']);
 tracker.update(snapshot(before,now+40));
 assert.equal(tracker.pending.size,0);
 tracker.update(snapshot(after,now+50));
 assert.equal(tracker.pending.size,0);
 tracker.update(snapshot([...after,row('more',now+56,{mag:5})],now+60));
 assert.equal(tracker.pending.size,1);
 tracker.read();assert.equal(tracker.pending.size,0);
 tracker.update(snapshot([...after,row('more',now+56,{mag:5})],now+70));
 assert.equal(tracker.pending.size,0);
});

test('no notifications for baseline, revisions, expiry, aliases, provider interruption or window change',()=>{
 const tracker=new ActivityMonitor();
 const late=rows.concat(row('big',now,{mag:5}),row('old',now-3*h,{type:'unknown'}));
 tracker.update(snapshot(late));
 assert.equal(tracker.pending.size,0);
 tracker.update(snapshot([...rows,row('b',now+1,{mag:5,aliases:['big']}),row('old',now+1,{mag:5})],now+2));
 assert.equal(tracker.pending.size,0);
 tracker.update(snapshot([...late,row('change',now+3,{mag:6})],now+4,6));
 assert.equal(tracker.pending.size,0);
 tracker.update(null);
 tracker.update(snapshot([...late,row('reconnect',now+5,{mag:6})],now+6,6));
 assert.equal(tracker.pending.size,0);
 tracker.update(snapshot([row('offline',now+2100000,{mag:6})],now+2100001,6));
 assert.equal(tracker.pending.size,0);
 tracker.reset();
 const bins=rows.concat(row('a',now-h),row('b',now-h),row('c',now-2*h+5));
 tracker.update(snapshot(bins));
 tracker.update(snapshot(bins,now+10));
 assert.equal(tracker.previous.increases.length,1);
 assert.equal(tracker.pending.size,0);
});
