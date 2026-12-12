import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../server/store.mjs';
import {Instruments} from '../server/instruments.mjs';
import {PhaseAnalysis} from '../server/phase.mjs';
import {surfaceVector} from '../public/section-geometry.js';
import {rayFrame,rayPosition,rayAt,presetReceiver} from '../public/ray-geometry.js';

test('section maps an inclined dateline great circle into the original Earth orientation at both ends',()=>{
 const event={lat:53,lon:161},receiver=presetReceiver(event,147);
 assert.ok(receiver.lon<0);
 const frame=rayFrame({event,receiver,distanceDegrees:147});
 for(const [point,distance] of [[event,0],[receiver,147]]){
   const [x,y]=rayPosition([0,distance*Math.PI/180,0],frame.half,6371);
   const v=surfaceVector(point);
   for(let i=0;i<3;i++)assert.ok(Math.abs(x*frame.x[i]+y*frame.y[i]-v[i])<1e-10);
 }
 assert.throws(()=>rayFrame({event,receiver:event,distanceDegrees:0}),/Ambiguous/);
});

test('ray clock follows uneven travel time samples and stays at the receiver after arrival',()=>{
 const samples=[[0,0,400],[3,.1,700],[3,.1,700],[30,.7,100],[32,.75,0]];
 assert.deepEqual(rayAt(samples,-1),samples[0]);
 assert.deepEqual(rayAt(samples,3),samples[2]);
 assert.deepEqual(rayAt(samples,31),[31,.725,50]);
 assert.deepEqual(rayAt(samples,300),samples.at(-1));
});

test('local core rays respect observation cutoff, revisions and separate travel-time branches',async()=>{
 const store=new Store(':memory:'),instruments=new Instruments(store),phases=new PhaseAnalysis(instruments);
 const asOf=Date.now(),event={id:'deep',time:asOf-50000,updated:asOf-40000,provider:'USGS',type:'earthquake',mag:5,place:'Test',depth:410,lat:0,lon:0};
 store.ingest([event],asOf-5000);
 const input={...event,eventId:event.id,asOf,mode:'strict',receiver:{lat:0,lon:147},model:'ak135'};
 await assert.rejects(phases.rays({...input,asOf:asOf-6000}),/available/);
 await assert.rejects(phases.rays({...input,depth:405}),/changed/);
 await assert.rejects(phases.rays({...input,receiver:{lat:0,lon:181}}),/valid/);
 await assert.rejects(phases.rays({...input,model:'unknown'}),/iasp91/);
 const result=await phases.rays(input);
 assert.equal(result.earthRadiusKm,6371);
 assert.equal(result.coreKm,2891.5);
 assert.ok(result.arrivals.filter(a=>a.phase==='PKP').length>1);
 assert.ok(result.arrivals.find(a=>a.phase==='PKIKP').samples.some(s=>s[2]>result.innerCoreKm));
 assert.equal(result.implementation.modelSha256.length,64);
 for(const a of result.arrivals){
   assert.equal(a.samples[0][2],410);
   const [t,angle,depth]=a.samples.at(-1);
   assert.ok(Math.abs(t-a.timeSeconds)<.01);
   assert.ok(Math.abs(angle-147*Math.PI/180)<.001);
   assert.ok(Math.abs(depth)<.01);
   assert.ok(a.samples.every((s,i)=>!i||s[0]>=a.samples[i-1][0]));
 }
 assert.equal(instruments.busy,false);
 store.db.close();
});
