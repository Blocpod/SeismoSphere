import test from 'node:test';
import assert from 'node:assert/strict';
import {Store,hash} from '../server/store.mjs';
import {CatalogLinks} from '../server/catalog-links.mjs';
import {DAY} from '../server/geo.mjs';

const time=Date.UTC(2020,3,12,23,59,55);
const emsc={id:'EMSC:a',provider:'EMSC',lat:0,lon:179.98,time,updated:time,mag:4.7,depth:105,type:'earthquake'};
const usgs={...emsc,id:'USGS:b',provider:'USGS',lon:-179.98,time:time+12000,mag:5.1,depth:95};
const review=({emsc,usgs,key,previous},decision='same')=>({emsc:emsc.id,usgs:usgs.id,key,previous,decision,note:'Independent review'});
function setup(t,...events){
 const store=new Store(':memory:');t.after(()=>store.close());
 const links=new CatalogLinks(store);
 store.ingest([usgs,emsc,...events],time+DAY);
 return {store,links,first:()=>links.queue().groups[0].pairs[0]};
}
test('reports across midnight and the date line remain separate until reviewed',t=>{
 const {links,first,store}=setup(t,{...usgs,id:'USGS:other',type:'explosion'},
   {...usgs,id:'USGS:far',lat:5},{...usgs,id:'USGS:late',time:time+90001});
 const page=links.queue(),p=first();
 assert.equal(page.total,1);assert.equal(page.groups[0].pairs.length,1);
 assert.equal(p.decision,'unreviewed');assert.ok(Math.abs(p.km-4.448)<.001);
 assert.equal(p.seconds,12);assert.equal(p.depthKm,-10);
 const before=store.events();
 assert.throws(()=>links.save({...review(p),note:'  '},'Reviewer'),/reason/);
 const {id}=links.save(review(p),'Reviewer');
 assert.equal(first().decision,'same');assert.equal(first().previous,id);
 assert.deepEqual(store.events(),before);
 assert.throws(()=>links.save(review(p),'Other'),/newer review/);
 assert.throws(()=>store.db.exec('DELETE FROM catalog_links'),/immutable/);
 assert.throws(()=>store.db.exec('UPDATE catalog_links SET body=null'),/immutable/);
 assert.equal(links.queue({end:page.end-31*DAY}).total,0);
 assert.throws(()=>links.queue({offset:-1}),/page/);
});
test('direct comparison preserves signed deltas, review history and provider revisions from either side',t=>{
 const {links,store}=setup(t,{...emsc,id:'EMSC:second',time:time+50000},
  {...emsc,id:'EMSC:outside',time:time+102001},{...emsc,id:'EMSC:remote',lat:2});
 const lookup=()=>links.inspect(usgs.id);
 const p=links.queue().groups.find(g=>g.emsc.id===emsc.id).pairs[0];
 assert.deepEqual(lookup().pairs.map(r=>r.emsc.id),['EMSC:a','EMSC:second']);
 assert.deepEqual(lookup().pairs[0],p);
 assert.deepEqual(links.inspect(emsc.id).pairs[0],p);
 const saved=links.save(review(lookup().pairs[0]),'Host');
 assert.equal(lookup().pairs[0].decision,'same');
 assert.equal(lookup().pairs[1].conflict,saved.id);
 assert.equal(links.inspect(emsc.id).pairs[0].previous,saved.id);
 store.ingest([{...usgs,lon:-174,updated:time+2*DAY}],time+3*DAY);
 assert.equal(lookup().pairs.length,0);
 assert.deepEqual(lookup().inactive,[{reviewId:saved.id,otherId:emsc.id}]);
 assert.throws(()=>links.inspect('USGS:missing'),/No current/);
});
test('focused retrieval covers the full dateline search, including time and magnitude limits',t=>{
 const {links,store}=setup(t);
 const {options,ready,covered}=links.inspect(usgs.id,usgs.time);
 assert.equal(ready,false);assert.equal(covered,false);
 assert.equal(options.provider,'EMSC');assert.equal(options.minMagnitude,0);
 assert.equal(options.start,usgs.time-90000);assert.equal(options.end,usgs.time+90000);
 assert.ok(options.bounds.west>options.bounds.east);
 assert.equal(links.inspect(usgs.id,options.end).ready,true);
 for(const gap of [{minMagnitude:1},{provider:'USGS'},{start:options.start+1},{bounds:{...options.bounds,north:0}}]){
  store.set('coverage',[{...options,...gap}]);
  assert.equal(links.inspect(usgs.id).covered,false);
 }
 store.set('coverage',[options]);
 assert.equal(links.inspect(usgs.id).covered,true);
 assert.equal(links.inspect(emsc.id).provider,'USGS');
});
test('an alias resolves to the latest active provider report and cannot carry a stale confirmation',t=>{
 const {links,store,first}=setup(t);
 const saved=links.save(review(first()),'Host');
 store.ingest([{...usgs,id:'USGS:alias',aliases:[usgs.id],updated:time+2*DAY}],time+3*DAY);
 const result=links.inspect(usgs.id);
 assert.equal(result.anchor.id,'USGS:alias');
 assert.equal(result.inactive[0].reviewId,saved.id);
 assert.equal(result.pairs[0].decision,'unreviewed');
 assert.equal(result.pairs[0].conflict,null);
});
test('one-to-one conflicts require an explicit new review, preserving every earlier reason',t=>{
 const {links,first}=setup(t,{...usgs,id:'USGS:alternative',time:time+18000});
 const second=()=>links.queue().groups[0].pairs[1];
 const confirmed=links.save(review(first()),'Host');
 assert.equal(second().conflict,confirmed.id);
 assert.throws(()=>links.save(review(second()),'Other'),/confirmed link/);
 links.save(review(first(),'distinct'),'Other');
 assert.equal(second().conflict,null);
 links.save(review(second()),'Host');
 const {evidence,sha256}=links.export();
 assert.equal(sha256,hash(evidence));assert.equal(evidence.records.length,3);
 assert.equal(evidence.records[1].previous,confirmed.id);
 assert.deepEqual(evidence.active.map(a=>a.decision),['distinct','same']);
});
test('cutoff revisions invalidate old review keys and never carry confirmations onto new reports',t=>{
 const {store,links,first}=setup(t);
 const old=first();links.save(review(old),'Host');
 store.ingest([{...usgs,depth:89,updated:time+DAY}],time+2*DAY);
 assert.equal(first().decision,'revised');
 assert.throws(()=>links.save(review(old),'Host'),/changed/);
 assert.equal(links.export().evidence.active[0].current,false);
 links.save(review(first(),'unresolved'),'Host');
 store.ingest([{...emsc,status:'deleted',updated:time+3*DAY}],time+4*DAY);
 assert.equal(links.queue().total,0);assert.equal(links.export().evidence.active[0].current,false);
 assert.equal(links.export().evidence.records[0].pair.usgs.depth,95);
});
test('window exports retain both sides of a cross-midnight link and keep nonmatches independent',t=>{
 const {store,links,first}=setup(t,{...emsc,id:'EMSC:other',lat:40});
 const end=links.queue().end;
 assert.equal(links.export(end).evidence.catalog.independent.length,2);
 links.save(review(first()),'Host');
 const {catalog}=links.export(end).evidence;
 assert.deepEqual(catalog.groups[0].reports.map(e=>e.id),[emsc.id,usgs.id]);
 assert.deepEqual(catalog.independent.map(e=>e.id),['EMSC:other']);
 assert.equal(links.export(end+31*DAY).evidence.catalog.groups.length,1);
 assert.throws(()=>links.export(end+1),/UTC/);
 store.ingest([{...usgs,depth:125,updated:time+2*DAY}],time+3*DAY);
 const revised=links.export(end+DAY).evidence.catalog;
 assert.equal(revised.groups.length,0);assert.equal(revised.independent.length,3);
});
