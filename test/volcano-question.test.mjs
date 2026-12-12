import test from 'node:test';
import assert from 'node:assert/strict';
import {volcanoQuestion} from '../server/volcano-question.mjs';
import {requestForReceipt,sameReceipt} from '../public/volcano-question.js';
import {chat} from '../server/ai.mjs';

const at=1700000000000;
const entry={at,source:'NASA',kind:'point',lat:0,lon:179.9,name:'Date Line',id:'snapshot',eventId:'EONET_37',pointTime:at-86400000};
const request=requestForReceipt(entry,{hours:72,filter:'all',search:'',status:{config:{catalogProvider:'USGS'}}});
const quake={time:at,observedAt:at,type:'earthquake',place:'Island',depth:42,mag:5,lat:.4,lon:-179.7,id:'corner'};
function resolve(changes={}){
 return volcanoQuestion({...request,...changes},{
   provider:'USGS',
   eonet:{history:async({asOf,eventId})=>eventId===entry.eventId&&asOf>=at?[entry]:[]},
   store:{workspaceEvents:options=>{
     assert.deepEqual(options,{provider:'USGS',asOf:at,start:at-72*3600000,strict:true});
     return [quake,{...quake,mag:2,id:'closest',lat:0,lon:179.92,depth:314},
       {...quake,mag:8,observedAt:at+1},{...quake,mag:9,time:at+1},
       {...quake,lat:.5,mag:9},{...quake,type:'explosion',mag:9}];
   }}
 });
}

test('replay measures the same projected terrain square across the date line at receipt',async()=>{
 const {catalog}= (await resolve()).volcanoReplay;
 assert.equal(catalog.count,2);
 assert.equal(catalog.strongest.id,'corner');
 assert.ok(catalog.strongest.distanceKm>52);
 assert.equal(catalog.nearest.id,'closest');
 assert.equal((await resolve({filter:'deep'})).volcanoReplay.catalog.strongest.id,'closest');
 assert.equal((await resolve({filter:'significant'})).volcanoReplay.catalog.count,1);
 assert.equal((await resolve({search:'inland'})).volcanoReplay.catalog.count,0);
});

test('replay rejects altered identity, mixed evidence, later times and catalog or filter drift',async()=>{
 for(const changes of [{analysisId:'unrelated'},{mode:'live'},{asOf:at+1},{asOf:at-1},{brain:'other'},
   {provider:'EMSC'},{hours:50},{filter:'unsafe'},{volcanoReceipt:null},
   ...[{site:'EONET_38'},{id:'different'},{ground:'WARNING'}].map(x=>({volcanoReceipt:{...request.volcanoReceipt,...x}}))]){
   await assert.rejects(resolve(changes));
 }
 assert.ok(sameReceipt(request,structuredClone(request)));
 assert.ok(!sameReceipt(request,{...request,search:'changed'}));
 assert.ok(!sameReceipt(request,null));
});

test('recorded facts keep source and receipt times distinct and disable commands',async()=>{
 const facts=await chat('show deep earthquakes',await resolve(),{aiProvider:'deterministic'});
 assert.ok(facts.answer.includes(new Date(at).toISOString()));
 assert.ok(facts.answer.includes(new Date(entry.pointTime).toISOString()));
 assert.equal(facts.strongestId,'corner');
 assert.deepEqual(facts.actions,[]);
});

test('local model only receives the selected replay and cannot move the globe',async t=>{
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
   const prompt=JSON.parse(body).messages[1].content;
   assert.match(prompt,/Date Line/);
   assert.doesNotMatch(prompt,/later record/);
   return Response.json({message:{content:JSON.stringify({answer:'Limited sample.',actions:['deep']})}});
 });
 const result=await chat('What happened here?',{...await resolve(),other:'later record'},{aiProvider:'ollama',localModel:'test'});
 assert.equal(result.answer,'Limited sample.');
 assert.match(result.receiptSummary,/2 matching earthquakes/);
 assert.deepEqual(result.actions,[]);
});
