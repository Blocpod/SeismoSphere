import test from 'node:test';
import assert from 'node:assert/strict';
import {Store,hash} from '../server/store.mjs';
import {withdrawalCandidates,confirmedWithdrawal,recordChecks,reconcileWithdrawals,withdrawalStatus} from '../server/withdrawals.mjs';

const event={id:'USGS:txA',sourceId:'txA',net:'tx',provider:'USGS',time:100,updated:120,lat:30,lon:-103,depth:3,mag:2,type:'earthquake',status:'automatic'};
const feature={id:'',geometry:{coordinates:[-103,30,3]},properties:{status:'deleted',time:100,mag:2,updated:350}};
const key=hash(feature);
const product=(type,updateTime)=>({id:'urn:usgs-product:tx:'+type+':txA:'+updateTime,type,status:'DELETE',source:'tx',code:'txA',updateTime});
const detail={type:'Feature',id:'',properties:{status:'deleted',updated:null,products:{origin:[product('origin',320)],'phase-data':[product('phase-data',350)]}}};
function setup(t){
 const store=new Store(':memory:');t.after(()=>store.close());
 store.ingest([event,{...event,id:'EMSC:txA',provider:'EMSC'}],200);
 store.set('deletionQuarantine',{[key]:{feature,receivedAt:380}});
 return store;
}
test('USGS origin product and matching last DELETE are required even at an exact space-time match',t=>{
 const store=setup(t),candidates=withdrawalCandidates(store);
 assert.equal(candidates.length,1);const c=candidates[0];
 assert.equal(confirmedWithdrawal(c,detail),true);
 for(const modify of [
   d=>d.id='other',d=>d.properties.status='reviewed',d=>d.properties.updated=351,
   d=>delete d.properties.products.origin,d=>d.properties.products.origin[0].code='txB',
   d=>d.properties.products.origin[0].id='other',d=>d.properties.products.origin[0].source='zz',
   d=>d.properties.products.origin[0].status='UPDATE',d=>delete d.properties.products['phase-data'],
   d=>d.properties.products.origin[0]=product('origin',90),
   d=>d.properties.products.origin.push(product('origin',360))
 ]){
   const changed=structuredClone(detail);modify(changed);
   assert.equal(confirmedWithdrawal(c,changed),false);
 }
 assert.equal(store.events().length,2);
});
test('verified withdrawals update model and globe inputs while retaining strict replay, receipt and restoration',t=>{
 const store=setup(t),candidate=withdrawalCandidates(store)[0];
 const workspace=asOf=>store.workspaceEvents({provider:'USGS',asOf,strict:true});
 assert.equal(workspace(500).length,1);
 const check={candidate,url:'https://earthquake.usgs.gov/test',detail,receivedAt:410};
 assert.equal(recordChecks(store,[check]),1);
 assert.equal(workspace(409).length,1);
 assert.equal(workspace(410).length,0);
 assert.equal(store.events({provider:'EMSC'}).length,1);
 assert.equal(store.ingest([{...event,updated:350}],420),0);
 const id=store.revisions().find(r=>r.id===event.id).withdrawalReceipt;
 const {detail:saved,...record}=store.get('withdrawalReceipts')[id];
 assert.equal(hash(record),id);
 assert.equal(record.detailHash,hash(saved));
 assert.equal(record.quarantineKey,key);
 assert.equal(withdrawalStatus(store).confirmed,1);
 assert.deepEqual(store.get('deletionQuarantine')[key].feature,feature);
 assert.equal(recordChecks(store,[check]),0);
 assert.equal(store.ingest([{...event,updated:360}],430),1);
 assert.equal(workspace(430).length,1);
 assert.equal(withdrawalCandidates(store).length,0);
});
test('revision changes during verification invalidate the pending result and transaction rollback preserves the event',t=>{
 const store=setup(t),candidate=withdrawalCandidates(store)[0];
 const result={candidate,detail,url:'source',receivedAt:410};
 store.db.exec("CREATE TRIGGER reject_receipt BEFORE INSERT ON meta WHEN NEW.key='withdrawalReceipts' BEGIN SELECT RAISE(ABORT,'receipt failure'); END;");
 assert.throws(()=>recordChecks(store,[result]),/receipt failure/);
 assert.equal(store.events().length,2);assert.equal(store.get('withdrawalChecks'),null);
 store.ingest([{...event,updated:330,depth:4}],400);
 assert.equal(recordChecks(store,[result]),0);
 assert.deepEqual(withdrawalCandidates(store),[]);
});
test('ambiguous candidates are queried separately and failed requests cannot retract a report',async t=>{
 const store=setup(t);store.ingest([{...event,id:'USGS:txB',sourceId:'txB'}],215);
 let broadcasts=0;
 const options={signal:new AbortController().signal,onCatalog:()=>broadcasts++,interval:0};
 t.mock.method(globalThis,'fetch',async url=>{
   const id=new URL(url).searchParams.get('eventid');
   return id==='txA'?Response.json(detail):new Response(null,{status:429});
 });
 await reconcileWithdrawals(store,options);
 assert.equal(broadcasts,1);
 assert.equal(store.events({provider:'USGS'})[0].id,'USGS:txB');
 assert.match(withdrawalStatus(store).verification.error,/429/);
 assert.equal(withdrawalStatus(store).verification.queued,1);
 globalThis.fetch.mock.mockImplementation(async()=>Response.json(detail));
 await reconcileWithdrawals(store,options);
 assert.equal(store.events({provider:'USGS'})[0].id,'USGS:txB');
 assert.equal(withdrawalCandidates(store).length,0);
 assert.equal(withdrawalCandidates(store,Date.now()+86400001).length,1);
});
