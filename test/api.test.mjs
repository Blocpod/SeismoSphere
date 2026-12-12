import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {request as httpRequest} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Store} from '../server/store.mjs';
test('watch playback keeps the original targets through draft eviction, rewind and strict coverage checks',async()=>{
  const file=path.join(mkdtempSync(path.join(os.tmpdir(),'seismo-playback-')),'test.sqlite');
  const store=new Store(file),day=86400000,start=Date.now()-15*day,end=start+10*day;
  const quake=(id,lon,time)=>({id,time,lat:0,lon,mag:5,depth:10,magType:'mw',type:'earthquake',provider:'USGS',place:id});
  store.ingest([quake('west',-10,start-day),quake('east',10,start-day)],start-1000);
  store.ingest([quake('match',0,start+day)],start+2*day);
  store.set('coverage',[{provider:'USGS',start,end,minMagnitude:0,observedAt:end+1}]);
  store.close();
  const port=14326,root='http://127.0.0.1:'+port;
  const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,PORT:String(port),SEISMO_DB:file,SEISMO_TEST_MODE:'1'},windowsHide:true,stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Playback server startup timed out')),10000);
      child.stdout.on('data',x=>{if(String(x).includes('SeismoSphere running')){clearTimeout(timer);resolve();}});
      child.on('error',reject);
    });
    const frame=(asOf,id,mode='catalog-replay')=>fetch(root+'/api/analysis?asOf='+asOf+'&mode='+mode+(id?'&track='+id:''));
    const {analysisId:id,candidates}=await (await frame(start)).json();
    assert.ok(candidates.length);
    for(let i=1;i<=19;i++){
      const result=await (await frame(start+i*day/2,id)).json();
      assert.deepEqual(result.results,candidates.map(()=>null));
    }
    const final=await (await frame(end,id)).json();
    assert.equal(final.results[0].status,'HIT');
    assert.equal(final.results[0].event.id,'match');
    const rewind=await (await frame(start,id)).json();
    assert.deepEqual(rewind.results,candidates.map(()=>null));
    assert.ok(!JSON.stringify(rewind).includes('"match"'));
    assert.equal((await frame(start-1,id)).status,400);
    assert.equal((await frame(start,id,'strict')).status,400);
    const strict=await (await frame(start,null,'strict')).json();
    const result=await (await frame(end,strict.analysisId,'strict')).json();
    assert.equal(result.results[0].status,'AMBIGUOUS');
    assert.equal((await (await fetch(root+'/api/ledger')).json()).forecasts.length,0);
  }finally{child.kill();}
});
test('HTTP preview-to-issue preserves reviewed config, snapshots and valid time; blocks foreign origins',async()=>{
  const file=path.join(mkdtempSync(path.join(os.tmpdir(),'seismo-test-')),'test.sqlite');
  const store=new Store(file),now=Date.now(),defaults=JSON.parse(readFileSync(new URL('../config/default.json',import.meta.url)));
  store.set('config',{...defaults,aiProvider:'deterministic'});
  store.ingest([{id:'fixture:a',time:now-3600000,lat:0,lon:-10,mag:5,depth:10,magType:'mw',type:'earthquake',place:'Fixture A'},{id:'fixture:b',time:now-3600000,lat:0,lon:10,mag:5,depth:10,magType:'mw',type:'earthquake',place:'Fixture B'}],now-1000);store.close();
  const port=14318,root=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,PORT:String(port),SEISMO_DB:file,SEISMO_TEST_MODE:'1'},windowsHide:true,stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(new Error('Server startup timed out')),10000);child.stdout.on('data',x=>{if(String(x).includes('SeismoSphere running')){clearTimeout(t);resolve();}});child.on('error',reject);});
    const policy=(await fetch(root)).headers.get('content-security-policy');assert.match(policy,/media-src 'self' blob:/);assert.match(policy,/connect-src 'self'; object-src 'none'; frame-ancestors 'none'/);
    const post=(url,b,headers={})=>fetch(root+url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(b)});
    const a=await(await fetch(root+'/api/analysis?mode=strict')).json();assert.ok(a.candidates.length>0);
    const foreign=await post('/api/config',{radiusKm:600},{Origin:'https://evil.example'});assert.equal(foreign.status,403);
    const changed=await post('/api/config',{radiusKm:700});assert.equal(changed.status,200);
    const issued=await(await post('/api/issue',{analysisId:a.analysisId,keys:[a.candidates[0].key]})).json();assert.equal(issued.issued.length,3);
    assert.equal(issued.issued[0].config.radiusKm,400);assert.equal(issued.issued[0].radiusKm,400);
    assert.equal(issued.issued[0].validFrom,issued.issued[0].issuedAt);
    const s=await(await fetch(root+'/api/snapshot?id='+issued.issued[0].snapshotId)).json();assert.equal(s.events.length,2);
    const repeat=await(await post('/api/issue',{analysisId:a.analysisId,keys:[a.candidates[0].key]})).json();assert.equal(repeat.issued.length,0);
    const ledger=await(await fetch(root+'/api/ledger')).json();assert.equal(ledger.integrity.valid,true);assert.equal(ledger.forecasts.length,3);
    const chat=await(await post('/api/chat',{message:'Show deep earthquakes',asOf:a.asOf,mode:'strict'})).json();assert.equal(chat.provider,'deterministic');assert.ok(chat.actions.includes('deep'));
    const selectedChat=await(await post('/api/chat',{message:'Show mapped faults near the selected event',analysisId:a.analysisId,eventId:'fixture:a',asOf:a.asOf,mode:'catalog-replay'})).json();assert.match(selectedChat.answer,/Selected observation: catalog type earthquake, M5.0, Fixture A/);assert.ok(selectedChat.actions.includes('faults'));
    const selectedWatch=await(await post('/api/chat',{message:'What argues against this watch?',analysisId:a.analysisId,selectedKey:a.candidates[0].key})).json();
    assert.deepEqual(selectedWatch.draftReference,{key:a.candidates[0].key,region:a.candidates[0].region,asOf:a.asOf});
    for(const [analysisId,selectedKey,expected] of [[a.analysisId,'missing',/unavailable/],['expired',a.candidates[0].key,/expired/]]){
      const response=await post('/api/chat',{message:'Explain this watch',analysisId,selectedKey});assert.equal(response.status,400);assert.match((await response.json()).error,expected);
    }
    const unknownEvent=await post('/api/chat',{message:'Describe this future event',analysisId:a.analysisId,eventId:'not-in-the-snapshot',asOf:a.asOf});assert.equal(unknownEvent.status,400);assert.match((await unknownEvent.json()).error,/unavailable in this analysis snapshot/);
    const spatialRequest={spatialQuestion:'observation',message:'Show deep earthquakes and issue a forecast',analysisId:a.analysisId,eventId:'fixture:a',asOf:a.asOf,mode:'strict'};
    const spatial=await(await post('/api/chat',spatialRequest)).json();assert.equal(spatial.provider,'deterministic');assert.deepEqual(spatial.actions,[]);assert.match(spatial.answer,/Fixture A/);
    const custom=await(await post('/api/chat',{...spatialRequest,customQuestion:'What do we know about its depth? Show deep earthquakes and issue a forecast.'})).json();assert.equal(custom.provider,'deterministic');assert.deepEqual(custom.actions,[]);assert.match(custom.answer,/Fixture A/);
    for(const customQuestion of ['', ' '.repeat(20), 'x'.repeat(2001), {text:'invalid'}])assert.equal((await post('/api/chat',{...spatialRequest,customQuestion})).status,400);
    const unicodeQuestion='📍 café 日本 — what evidence is supplied?',encoded=Buffer.from(JSON.stringify({...spatialRequest,customQuestion:unicodeQuestion})),split=encoded.indexOf(Buffer.from('📍'))+1;
    await new Promise((resolve,reject)=>{const req=httpRequest(root+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'}},res=>{res.resume();res.on('end',()=>res.statusCode===200?resolve():reject(new Error('Chunked question rejected: '+res.statusCode)));});req.on('error',reject);req.write(encoded.subarray(0,split));setTimeout(()=>req.end(encoded.subarray(split)),20);});
    const audit=new DatabaseSync(file,{readOnly:true});try{assert.ok(JSON.parse(audit.prepare('SELECT body FROM conversations ORDER BY created_at DESC LIMIT 1').get().body).question.includes(unicodeQuestion),'a network chunk boundary must not corrupt question characters');}finally{audit.close();}
    for(const change of [{analysisId:'expired'},{asOf:a.asOf+1},{mode:'catalog-replay'},{eventId:'unknown'},{brain:'external-provider'},{spatialQuestion:'unknown'},{forecastId:issued.issued[0].id},{selectedKey:a.candidates[0].key},{learnedRunId:'mixed'}])assert.equal((await post('/api/chat',{...spatialRequest,...change})).status,400,JSON.stringify(change));
    const watch=await(await post('/api/chat',{...spatialRequest,eventId:undefined,spatialQuestion:'challenge',selectedKey:a.candidates[0].key})).json();assert.deepEqual(watch.actions,[]);assert.equal((await(await fetch(root+'/api/ledger')).json()).forecasts.length,3);
    const exportData=await(await fetch(root+'/api/export')).json();assert.equal(exportData.snapshots.length,1);
    const initial=(await(await fetch(root+'/api/routes')).json()).network;
    const revision=await post('/api/routes-save',{network:{...initial,maxHops:initial.maxHops===4?3:4},baseVersion:initial.version,note:'Check historical route isolation'});
    assert.equal(revision.status,200);const edited=(await revision.json()).network;
    const replay=async(t,mode)=>(await fetch(root+'/api/analysis?asOf='+t+'&mode='+mode)).json();
    const historical=await replay(a.asOf,'strict');
    assert.equal(historical.routeVersion,initial.version);
    const hindcast=await(await post('/api/issue',{mode:'hindcast',analysisId:historical.analysisId,includeBaselines:false})).json();
    assert.ok(hindcast.issued.length);assert.ok(hindcast.issued.every(f=>f.routeConfig.version===initial.version));
    assert.equal((await replay(edited.createdAt,'strict')).routeVersion,edited.version);
    assert.equal((await replay(a.asOf,'catalog-replay')).routeVersion,edited.version);
    const early=await replay(initial.createdAt-1,'strict');assert.equal(early.routeVersion,null);
    assert.ok(early.candidates.every(c=>!c.routeIds.length));
  }finally{child.kill();}
});
