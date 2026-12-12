import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Store} from '../server/store.mjs';
import {Eonet,parseEonet} from '../server/eonet.mjs';
import {volcanoHistory} from '../server/volcano-history.mjs';
import {VolcanoStatus} from '../server/volcano-status.mjs';
import {WeeklyVolcanoes} from '../server/weekly-volcanoes.mjs';
import {terrainSequence,volcanoTerrainCenter} from '../public/terrain-profile.js';
import {loadVolcanoFeed} from '../public/volcano-feed.js';
import {volcanoAnimationState,weeklyPulseRange,volcanoSequence} from '../public/volcano-animation-state.js';

const day=86400000,now=Date.now();
const point=(age,x)=>({type:'Point',coordinates:[x,4],date:new Date(now-age*day).toISOString()});
const event={id:'EONET_10',title:'Test',categories:[{id:'volcanoes'}],closed:null,
 geometry:[point(-1,50),point(4,22),point(10,25)],
 sources:[{id:'info',url:'javascript:bad()'},{id:'GVP',url:'https://volcano.si.edu/volcano.cfm?vn=267020'}]};
const encode=(...events)=>Buffer.from(JSON.stringify({events}));

test('volcano replay retains distinct NASA points by receipt, releases elapsed geometry and preserves reversals',async t=>{
 const store=new Store(':memory:'),status=new VolcanoStatus(store),weekly=new WeeklyVolcanoes(store);
 t.after(()=>store.close());
 const unlinked={...event,id:'EONET_20',sources:[]};
 let at=now-6*day,raw=encode(event,unlinked);
 const feed=new Eonet(store,async()=>({raw,receipt:{sha256:createHash('sha256').update(raw).digest('hex'),bytes:raw.length,fetchedAt:at}}));
 const read=async(asOf=now,query={number:'267020'})=>(await volcanoHistory(status,weekly,{...query,asOf},feed)).entries;
 const hash=await feed.refresh();
 assert.deepEqual(await read(at-1),[]);
 assert.equal((await read(at))[0].lon,25);
 at+=day;await feed.refresh();
 at+=2*day;await feed.refresh();
 const next=await read(at);
 assert.deepEqual(next.map(e=>[e.id,e.lon]),[[hash,22],[hash,25]]);
 assert.equal(next[0].pointTime,now-4*day);
 assert.equal(next[0].sources.length,1);
 assert.equal(next[0].source,'NASA');
 raw=encode({...event,geometry:[point(4,-30)]},unlinked);
 at+=3600000;await feed.refresh({force:true});
 raw=encode(event,unlinked);
 at+=3600000;await feed.refresh({force:true});
 raw=encode(unlinked);
 at+=3600000;await feed.refresh({force:true});
 raw=encode(event,unlinked);
 at+=3600000;await feed.refresh({force:true});
 const entries=await read();
 assert.deepEqual(volcanoSequence(entries,now).map(e=>e.lon),[25,22,-30,22,22]);
 assert.deepEqual(volcanoSequence([{...entries[0],pointTime:at+1},{...entries[0],pointTime:null}],now),[]);
 assert.deepEqual((await read(now,{eventId:unlinked.id})).map(e=>e.eventId),['EONET_20','EONET_20']);
 assert.deepEqual(await read(now,{number:'111111'}),[]);
 await assert.rejects(read(now,{eventId:'wrong'}),/NASA/);
 await assert.rejects(read(now,{number:'267020',eventId:unlinked.id}),/NASA/);
 await assert.rejects(read(now+day,{eventId:unlinked.id}),/cutoff/);
});

test('new NASA receipt of unchanged bytes can release a newly elapsed point without a false source change',async()=>{
 const raw=encode(event);
 const snapshot=at=>({available:true,id:'same',checkedAt:at,...parseEonet(raw,at)});
 const layer={data:snapshot(now-5*day),queryKey:'live',key:()=>'live',pulses:{nasa:true},
  api:async()=>snapshot(now),sync(){},draw(){this.count=this.data.rows.length;}};
 assert.equal(layer.data.rows[0].lon,25);
 await loadVolcanoFeed(layer);
 assert.equal(layer.count,1);assert.equal(layer.data.rows[0].lon,22);
});

test('local terrain replay groups equal catalog times and excludes events beyond the cut',()=>{
 const points=[100,50,75,50,25].map(time=>({row:{time}}));
 const {order,frames}=terrainSequence(points,4);
 assert.deepEqual(order,[1,3,2,0]);
 assert.deepEqual(frames,[{time:50,start:0,end:2},{time:75,start:2,end:3},{time:100,start:3,end:4}]);
 assert.deepEqual(points.map(p=>p.row.time),[100,50,75,50,25]);
});

test('EONET picks the latest eligible point, rejects malformed entries and retains only safe source links',()=>{
 const {rows:[v],omitted}=parseEonet(encode(event,{...event,id:'EONET_12',geometry:[point(-1,40)]}),now);
 assert.equal(omitted,1);assert.equal(v.lon,22);assert.equal(v.date,now-4*day);
 assert.equal(v.sources.length,1);assert.equal(v.number,'267020');
 assert.throws(()=>parseEonet(encode({...event,geometry:[point(1,200)]}),now));
 assert.throws(()=>parseEonet(encode({...event,closed:'yesterday'}),now));
 assert.throws(()=>parseEonet(encode(event,event),now));
});

test('EONET records exact bytes and check times, retains the previous receipt on failure and isolates replay',async t=>{
 const store=new Store(':memory:');t.after(()=>store.close());
 const raw=encode(event),sha256=createHash('sha256').update(raw).digest('hex');
 let at=now-5*3600000,calls=0;
 const feed=new Eonet(store,async()=>{
  calls++;
  if(calls===3)throw new Error('Offline');
  return {raw,receipt:{sha256,bytes:raw.length,fetchedAt:at}};
 });
 assert.deepEqual(await Promise.all([feed.refresh(),feed.refresh()]),[sha256,sha256]);
 assert.equal(calls,1);assert.deepEqual(feed.get(sha256),raw);
 assert.equal(feed.view(at-1).available,false);
 assert.equal(feed.view(at).rows[0].lon,22);
 const first=at;at+=3*3600000;
 await feed.refresh();assert.equal(feed.view().checkedAt,at);
 assert.equal(feed.view(at-1).checkedAt,first);
 await assert.rejects(feed.refresh({force:true}),/Offline/);
 assert.equal(feed.view().feed.error,'Offline');
 assert.equal(feed.view().checkedAt,at);assert.equal(feed.view(at).feed.error,null);
 assert.equal(await feed.refresh({force:true}),null);
 assert.throws(()=>store.db.exec('DELETE FROM eonet_checks'),/immutable/);
 assert.throws(()=>store.db.exec('UPDATE eonet_sources SET raw=NULL'),/immutable/);
 assert.throws(()=>feed.view(now+day),/elapsed/);
});

test('NASA animation uses point dates independently of check time and stays static under presentation safeguards',()=>{
 const state={enabled:true,eligible:true,live:true,nasa:true,checkedAt:now,markerCount:1,now};
 assert.equal(weeklyPulseRange([now-10*day,now-4*day,now+day],now).count,1);
 assert.equal(volcanoAnimationState(state).active,true);
 for(const override of [{live:false},{reduced:true},{scientific:true},{error:'offline'},{checkedAt:now-5*3600000},{markerCount:0}])
  assert.equal(volcanoAnimationState({...state,...override}).active,false);
 const row=parseEonet(encode(event),now).rows[0],data={available:true,checkedAt:now};
 assert.equal(volcanoTerrainCenter('nasa',row,data,now-1),null);
 assert.match(volcanoTerrainCenter('nasa',row,data,now).summary,/NASA EONET/);
});
