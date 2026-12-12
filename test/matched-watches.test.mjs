import test from 'node:test';
import assert from 'node:assert/strict';
import {matchedWatches} from '../public/matched-watches.js';

function trial(mode='hindcast'){
 const base={snapshotId:'snapshot',experimentId:'run',mode,radiusKm:400,validFrom:10,validUntil:20,magnitude:{min:4,max:5}};
 return ['DS','Recent-rate','Null'].map((engine,i)=>{
  const resolution={status:['HIT','PARTIAL HIT','MISS'][i]};
  return {...base,engine,key:['k','rate-k','null-k'][i],resolution,latestResolution:resolution};
 });
}

test('matched watch totals separate history, controls, original results and later reviews',()=>{
 const rows=trial(),live=trial('prospective');
 live[0].latestResolution={status:'MISS'};
 live[1].key='custom';
 live[1].comparisonOf='k';
 const ledger=[...live,...rows].reverse();
 const before=structuredClone(ledger);
 const historical=matchedWatches(ledger,'hindcast','latest');
 assert.equal(historical.sets.length,1);
 assert.deepEqual(historical.scores.map(s=>s.rate),[1,0,0]);
 assert.equal(historical.scores[1].partial,1);
 assert.equal(matchedWatches(ledger,'prospective','latest').scores[0].hits,0);
 assert.equal(matchedWatches(ledger,'prospective','original').scores[0].hits,1);
 assert.deepEqual(ledger,before);
});

test('a missing, pending, ambiguous, duplicate or incompatible control excludes the whole matched set',()=>{
 const rows=trial();
 for(const patch of [{snapshotId:'other'},{experimentId:'other'},{comparisonOf:'wrong'},{catalogProvider:'EMSC'},
  {validFrom:9},{validUntil:21},{radiusKm:401},{magnitude:{min:3,max:5}},{latestResolution:null},
  {latestResolution:{status:'AMBIGUOUS'}},{latestResolution:{status:'UNKNOWN'}}]){
  const group=matchedWatches([rows[0],rows[1],{...rows[2],...patch}],'hindcast','latest');
  assert.equal(group.sets.length,0);
  assert.equal(group.scores[0].rate,null);
 }
 for(const sample of [rows.slice(0,2),[...rows,rows[1]]]){
  assert.equal(matchedWatches(sample,'hindcast','latest').sets.length,0);
 }
});
