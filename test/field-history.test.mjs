import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {earlierField} from '../server/field-history.mjs';
import {DAY} from '../server/geo.mjs';

const config=JSON.parse(readFileSync(new URL('../config/default.json',import.meta.url)));
const run={analysis:{analysisId:'base',asOf:100*DAY},mode:'strict',config,routes:{routes:[],createdAt:100*DAY,version:'latest'}};
const routeHistory={at:asOf=>({version:String(asOf),routes:[]})};
test('field history rebuilds observations and routes at the earlier strict cutoff and excludes later events',()=>{
 for(const hours of [24,72,168,720]){
   const asOf=run.analysis.asOf-hours*3600000;
   const store={get:()=>[],workspaceEvents:args=>{
     assert.deepEqual(args,{asOf,provider:config.catalogProvider,strict:true});
     return [asOf,asOf+1].map(time=>({type:'earthquake',id:String(time),time,lat:0,lon:0,mag:3,depth:10}));
   }};
   const frame=earlierField(run,hours,{store,routeHistory});
   assert.equal(frame.routeVersion,String(asOf));
   assert.equal(frame.recentEvents,1);
   assert.equal(frame.analysisId,'base');
   assert.equal(frame.covered,false);
 }
});
test('a missing strict catalog cannot produce a false zero, revised history retains the displayed routes',()=>{
 const store={workspaceEvents:()=>[],get:()=>[{provider:config.catalogProvider,start:0,end:100*DAY,minMagnitude:0,observedAt:100*DAY}]};
 assert.throws(()=>earlierField(run,24,{store,routeHistory}),/coverage/);
 assert.throws(()=>earlierField(run,48,{store,routeHistory}),/Choose/);
 assert.throws(()=>earlierField(null,24,{}),/expired/);
 const frame=earlierField({...run,mode:'catalog-replay'},24,{store,routeHistory});
 assert.equal(frame.routeVersion,'latest');
 assert.equal(frame.covered,true);
 assert.deepEqual(frame.candidates,[]);
});
