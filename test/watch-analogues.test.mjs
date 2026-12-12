import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../server/store.mjs';
import {watchAnalogues} from '../server/watch-analogues.mjs';
import {DAY,midpoint} from '../server/geo.mjs';

const asOf=80*DAY;
const config={minMagnitude:4.5,lookbackDays:10,windowDays:7,catalogProvider:'USGS'};
const quake=(id,t,lon,mag=5,depth=20)=>({id,lat:0,lon,mag,depth,time:t*DAY,
 observedAt:asOf,provider:'USGS',type:'earthquake'});
const a=quake('A',77,15),b=quake('B',79,25,5.6,370);
const watch={asOf,key:'abc',engine:'DS',kind:'midpoint',sources:['B','A'],sourceEvents:[b,a],
 factors:[],center:midpoint(a,b),magnitude:{min:3,max:4},radiusKm:120};
const past=[quake('a',1,175),quake('b',3,-175,5.6,370),a,b];
function run(events=past,f=watch,settings=config){
 const draft={analysis:{asOf,candidates:[f]},events,config:settings,mode:'strict'};
 return watchAnalogues({analysisId:'run',key:'abc'},{drafts:new Map([['run',draft]])});
}

test('pair search preserves source age and measures the historical midpoint across the date line',()=>{
 const observation=quake('end',11,180,4);
 const {target,matches}=run([...past,observation,quake('start',4,180,3),quake('early',5,-179.9,3),
  quake('below',5,180,2),quake('outside',6,20,3),{...observation,id:'after',time:11*DAY+1},
  {...observation,id:'late',observedAt:asOf+1},{...observation,id:'unknown',observedAt:null},
  {...observation,id:'other',provider:'EMSC'},{...observation,id:'deleted',status:'deleted'},
  {...observation,id:'blast',type:'explosion'}]);
 assert.deepEqual(target.sources.map(e=>e.id),['A','B']);
 assert.equal(matches.length,1);
 const [m]=matches;
 assert.equal(Math.abs(m.center.lon),180);
 assert.equal(m.cutoff,4*DAY);
 assert.equal(m.until,11*DAY);
 assert.deepEqual(m.days.map(d=>d.count),[2,0,0,0,0,0,1]);
 assert.equal(m.days[0].example.id,'early');
 assert.equal(m.days[6].inBand,1);
});

test('rank uses both endpoints and timing, excludes overlapping windows and permits no repeated source',()=>{
 const events=[...past,quake('alternate',1,175,5.1),quake('c',21,10,5.3),quake('d',23,20,5.6,370),
  quake('wrong-depth',31,10,5,140),quake('z',33,20,5.6,370),
  quake('late-a',67,15),quake('late-b',69,25,5.6,370)];
 const ids=result=>result.matches.map(m=>m.sources.map(e=>e.id));
 const result=run(events);
 assert.equal(result.qualified,3);
 assert.deepEqual(ids(result),[['a','b'],['c','d']]);
 assert.deepEqual(ids(run([...events,quake('hit',25,15,4)].reverse())),ids(result));
 assert.equal(run([a,b]).matches.length,0);
 assert.throws(()=>run(past,{...watch,kind:'route-midpoint'}),/geodesic/);
 assert.throws(()=>run([...past.slice(0,-1),{...b,mag:6}]),/revisions/);
});

test('a fractional final day ends precisely at the configured time',()=>{
 const events=[...past,quake('within',11.5,180,4),quake('after',11.51,180,4)];
 const [m]=run(events,watch,{...config,windowDays:7.5}).matches;
 assert.equal(m.days.length,8);
 assert.equal(m.days[7].count,1);
 assert.equal(m.days[7].example.id,'within');
});

test('source B contrast shares the same window and band and keeps the nearest daily example',()=>{
 const extra=[quake('at-start',4,-175,4),quake('at-end',11,-175,4),quake('small',10,-175,2),
  quake('far',9,-175.5,3),quake('close',9,-175.1,3),quake('late',11.1,-175,3),
  {...quake('other',5,-175,3),provider:'EMSC'}];
 const [row]=run([...past,...extra]).matches;
 assert.equal(row.atLaterSource,3);
 assert.equal(row.days[4].sourceExample.id,'close');
 assert.equal(row.days[4].sourceCount,2);
 assert.equal(row.days[6].sourceExample.id,'at-end');
 assert.equal(row.days.reduce((sum,d)=>sum+d.count,0),0);
 const [overlap]=run([...past,quake('overlap',6,-177.5,4)],{...watch,radiusKm:350}).matches;
 assert.equal(overlap.days[1].inBand,1);
 assert.equal(overlap.days[1].sourceExample.id,overlap.days[1].example.id);
});

test('saved comparisons use the verified snapshot and original catalog mode',t=>{
 const store=new Store(':memory:');
 t.after(()=>store.db.close());
 const events=past.map(e=>({...e,observedAt:asOf+DAY}));
 const snapshotId=store.snapshot(events,asOf,'hindcast');
 const [issued]=store.issue([watch],{config,snapshotId,mode:'hindcast'});
 const ref={forecastId:issued.id,key:watch.key};
 assert.deepEqual(watchAnalogues(ref,{store}).matches,run().matches);
 assert.throws(()=>watchAnalogues({...ref,key:'other'},{store}),/identity/);
 const [bad]=store.issue([watch],{config,snapshotId:'missing',mode:'hindcast'});
 assert.throws(()=>watchAnalogues({...ref,forecastId:bad.id},{store}),/verify/);
});
