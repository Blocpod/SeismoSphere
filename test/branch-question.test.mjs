import test from 'node:test';
import assert from 'node:assert/strict';
import {branchQuestion,branchSummary,branchContrast} from '../server/branch-question.mjs';
import {chat} from '../server/ai.mjs';
import {comparisonRequest,sameComparison} from '../public/branch-copilot.js';

const time=Date.UTC(2026,11,11),source={id:'quake-4',time:time-3600000,observedAt:time-5000,type:'earthquake',depth:562,mag:6,place:'Fiji',provider:'USGS'};
function watch(key,modelMatch,points,id=source.id){
 return {key,engine:'DS',status:'DRAFT',asOf:time,sources:[id],modelMatch,kind:'midpoint',region:'Fiji',
   center:{lat:-22,lon:179},radiusKm:400,validFrom:time,validUntil:time+864000000,magnitude:{min:5,max:7},
   factors:[{rule:'Source activity',points:75},{rule:'Recency',points}],objections:['Uncalibrated.'],
   resolution:{outcome:'SECRET'},sourceEvents:[{raw:'UNRELATED'}]};
}
const targets=[watch('a',84,9),watch('b',82,7),watch('c',82,7),watch('d',79,4),watch('e',77,2)];
const analysis={analysisId:'snapshot',asOf:time,candidates:[watch('outside',88,13,'other'),...targets]};
const draft={analysis,mode:'strict',events:[source]};
const request={...comparisonRequest(analysis,draft.mode,source,targets),message:'Explain the leading target.',brain:'rules'};

test('all numbered targets use the original source snapshot with no later results or controls',async()=>{
 const context=branchQuestion(request,draft),e=context.branchComparison;
 assert.deepEqual(e.targets.map(t=>t.rank),[1,2,2,4,5]);
 assert.deepEqual(e.factors[0].scores,[9,7,7,4,2]);
 assert.doesNotMatch(JSON.stringify(e),/SECRET|UNRELATED|outside/);
 assert.match(branchSummary(e),/Recency \+2/);
 const answer=await chat('Show deep earthquakes',context,{aiProvider:'deterministic'});
 assert.deepEqual(answer.actions,[]);
 assert.match(answer.answer,/#3 ties #2/);
 const subset=branchQuestion({...request,branchKeys:['b','c','d']},draft).branchComparison;
 assert.deepEqual(subset.targets.map(t=>t.rank),[1,1,3]);
 assert.match(branchSummary(subset),/#1, #2 share first/);
});
test('comparison rejects expired, altered, mixed or unlinked evidence and late strict revisions',()=>{
 for(const patch of [{mode:'catalog-replay'},{asOf:time+1},{analysisId:'later'},{eventId:'other'},{brain:'custom'},
  {forecastId:'ledger'},{spatialQuestion:'watch'},{selectedKey:'a'},{learnedRunId:'other'},{scores:[1,2]},
  ...[[],null,'abc',['a'],['a','a'],['a','outside'],['b','a'],['c','b'],['a','bad']].map(branchKeys=>({branchKeys}))]){
    assert.throws(()=>branchQuestion({...request,...patch},draft));
 }
 assert.throws(()=>branchQuestion(request,null),/expired/);
 assert.throws(()=>branchQuestion(request,{...draft,events:[{...source,observedAt:time+1}]}),/cutoff/);
 for(const patch of [{engine:'Null'},{engine:'Recent-rate'},{status:'ISSUED'},{asOf:time-1}]){
   const candidates=[{...targets[0],...patch},...targets.slice(1)];
   assert.throws(()=>branchQuestion(request,{...draft,analysis:{...analysis,candidates}}),/target numbers/);
 }
});
test('client verifies the original snapshot and pin ordering before rendering a reply',()=>{
 const ref={...request,sourceId:source.id,targets:targets.map(({key},i)=>({key,number:i+1}))};
 assert.equal(sameComparison(request,ref),true);
 for(const changed of [{mode:'other'},{asOf:time-1},{analysisId:'new'},{targets:ref.targets.slice(0,3)},{targets:ref.targets.toReversed()},{sourceId:'other'}])
   assert.equal(sameComparison(request,{...ref,...changed}),false);
});
test('local model receives the compared set only, with no automatic actions or extraneous target IDs',async t=>{
 const context=branchQuestion(request,draft);
 let answer='Target #5 trails #1.';
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   const {messages}=JSON.parse(options.body);
   assert.match(messages[1].content,/"number":5/);
   assert.doesNotMatch(messages[1].content,/SECRET|UNRELATED|outside/);
   return Response.json({message:{content:JSON.stringify({answer,actions:['deep','ledger']})}});
 });
 const run=()=>chat('Show deep earthquakes',context,{aiProvider:'ollama',localModel:'test'});
 const result=await run();
 assert.deepEqual(result.actions,[]);assert.equal(result.answer,answer);
 for(answer of ['#6 wins','84% probability','A 40 percent chance','']){
   const fallback=await run();assert.equal(fallback.grounded,true);assert.match(fallback.answer,/Recency/);
 }
});

test('the score breakdown isolates one pair and handles ties, absent contributions and the score cap',()=>{
 const comparison=branchQuestion(request,draft).branchComparison;
 comparison.factors.push({rule:'Proximity',scores:[10,10,10,10,5]});
 assert.doesNotMatch(branchSummary(comparison),/Proximity/);
 assert.match(branchSummary(comparison,'Compare #1 against #5'),/Proximity \+5/);
 assert.match(branchSummary(comparison,'Compare #3 against #2'),/All recorded rule points match/);
 assert.equal(branchContrast(comparison,'Compare #3 against #1').gap,-2);
 assert.equal(branchContrast(comparison,'What about #9?').missing,true);
 comparison.factors[0].scores[0]=null;
 assert.match(branchSummary(comparison),/absent/);
 comparison.targets[0].score=100;
 assert.match(branchSummary(comparison),/Score limits/);
});
