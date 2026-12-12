import test from 'node:test';
import assert from 'node:assert/strict';
import {sequences,sequenceFrame,retrievalFloor} from '../public/sequences.js';
const day=86400000;
test('all six regional sequences begin seven UTC days before their named date and include no outcome',()=>{
 assert.equal(sequences.length,6);
 for(const s of sequences){
   assert.equal(s.start+7*day,Date.parse(s.date));
   assert.equal(s.start%day,0);
   assert.deepEqual(Object.keys(s),['name','region','date','lat','lon','start']);
 }
});
test('historical peak and daily counts exclude later events, earlier context, distant rows and withheld observations',()=>{
 const s=sequences[0],t=s.start;
 const q={lat:s.lat,lon:s.lon,time:t+day,type:'earthquake',mag:4,observedAt:t+day};
 const later={...q,mag:8,time:t+day+1,observedAt:t+4*day};
 const events=[q,later,{...q,time:t,mag:6},{...q,lon:60},{...q,type:'explosion'}];
 const first=sequenceFrame(s,events,t+day,false);
 assert.equal(first.total,1);assert.equal(first.peak,q);
 assert.equal(sequenceFrame(s,events,t+2*day,true).peak,q);
 const revised=sequenceFrame(s,events,t+2*day,false);
 assert.equal(revised.peak,later);assert.deepEqual(revised.bars,[1,1,0,0,0,0,0,0,0,0]);
 assert.equal(sequenceFrame(s,events,t+4*day,true).total,2);
 assert.equal(sequenceFrame(s,events,t,false).peak,null);
});
test('a regional receipt or a later import cannot establish strict global replay coverage',()=>{
 const s=sequences[0],record={start:s.start-11*day,end:s.start+10*day,provider:'USGS',observedAt:s.start+100,minMagnitude:5};
 const coverage=[record,{...record,bounds:{},minMagnitude:2},{...record,end:s.start+day,minMagnitude:3}];
 assert.equal(retrievalFloor(coverage,'USGS',s,10,true),null);
 assert.equal(retrievalFloor(coverage,'USGS',s,10,false),5);
 assert.equal(retrievalFloor(coverage,'EMSC',s,10,false),null);
 assert.equal(retrievalFloor(coverage,'USGS',s,15,false),null);
});
