import {hash} from './store.mjs';

// A blank ComCat ID is never an instruction to delete anything. Exact
// origin matches only nominate IDs for a separate per-event USGS request.
export function withdrawalCandidates(store,now=Date.now()){
 const atTime=store.db.prepare("SELECT body FROM observations WHERE event_time=? AND id LIKE 'USGS:%'");
 const latest=store.db.prepare('SELECT body FROM observations WHERE id=? ORDER BY observed_at DESC LIMIT 1');
 const checked=store.get('withdrawalChecks',{});
 const pending=new Map();
 for(const [key,{feature}] of Object.entries(store.get('deletionQuarantine',{}))){
   const p=feature.properties,c=feature.geometry?.coordinates;
   if(p.status!=='deleted'||!Number.isSafeInteger(p.updated)||!Number.isSafeInteger(p.time)||!Array.isArray(c))continue;
   for(const row of atTime.all(p.time)){
     const e=JSON.parse(row.body);
     if(e.provider!=='USGS'||e.status==='deleted'||e.mag!==p.mag||e.lon!==c[0]||e.lat!==c[1]||e.depth!==c[2])continue;
     if(e.id!=='USGS:'+e.sourceId||!/^[a-zA-Z0-9_-]{1,80}$/.test(e.sourceId)||!e.net)continue;
     const current=JSON.parse(latest.get(e.id).body);
     if(current.observedAt!==e.observedAt||!Number.isSafeInteger(e.updated)||e.updated>=p.updated||checked[key]?.[e.id]?.retryAt>now)continue;
     if(!pending.has(e.id)||pending.get(e.id).updated<p.updated)pending.set(e.id,{key,event:e,updated:p.updated});
   }
 }
 return [...pending.values()].sort((a,b)=>b.updated-a.updated);
}

export function confirmedWithdrawal(candidate,detail){
 const {event:e,updated}=candidate,p=detail?.properties;
 if(detail?.type!=='Feature'||p?.status!=='deleted'||(detail.id&&detail.id!==e.sourceId))return false;
 if(p.updated!=null&&p.updated!==updated)return false;
 const products=Object.values(p.products??{}).flat();
 // USGS sometimes blanks even the detail feature's top-level id and
 // timestamp. Require the provider's origin DELETE and matching last
 // product time (often phase-data a few seconds after origin).
 if(!products.length||products.some(v=>v?.status!=='DELETE'||!Number.isSafeInteger(v.updateTime)||v.updateTime>updated))return false;
 const own=products.filter(v=>v.source===e.net&&v.code===e.sourceId&&
   v.id==='urn:usgs-product:'+v.source+':'+v.type+':'+v.code+':'+v.updateTime);
 return own.some(v=>v.type==='origin'&&v.updateTime>e.updated)&&own.some(v=>v.updateTime===updated);
}

async function verify(candidate,signal){
 const url='https://earthquake.usgs.gov/fdsnws/event/1/query?'+new URLSearchParams({
   format:'geojson',includedeleted:'true',eventid:candidate.event.sourceId
 });
 const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),redirect:'error',
   headers:{'User-Agent':'SeismoSphere/0.1 (local research)'}});
 if(!response.ok)throw Error('USGS event check returned HTTP '+response.status);
 const detail=await response.json();
 return {candidate,url,detail,receivedAt:Date.now()};
}

export function recordChecks(store,results){
 const checks=store.get('withdrawalChecks',{}),receipts=store.get('withdrawalReceipts',{});
 const latest=store.db.prepare('SELECT body FROM observations WHERE id=? ORDER BY observed_at DESC LIMIT 1');
 let inserted=0;
 store.db.exec('BEGIN IMMEDIATE');
 try{
   for(const {candidate,url,detail,receivedAt} of results){
     const {event:e,key,updated}=candidate;
     const current=JSON.parse(latest.get(e.id).body);
     if(current.observedAt!==e.observedAt||receivedAt<=e.observedAt||receivedAt<updated)continue;
     const confirmed=confirmedWithdrawal(candidate,detail);
     const record={id:e.id,quarantineKey:key,observedAt:e.observedAt,receivedAt,url,updated,detailHash:hash(detail)};
     const byEvent=checks[key]??={};
     if(!confirmed){
       byEvent[e.id]={...record,status:'unconfirmed',retryAt:receivedAt+86400000};
       continue;
     }
     const receipt=hash(record);
     const count=store.ingest([{id:e.id,sourceId:e.sourceId,provider:'USGS',time:e.time,updated,
       status:'deleted',deletionSource:url,withdrawalReceipt:receipt}],receivedAt,{transaction:false});
     if(!count)continue;
     inserted+=count;
     byEvent[e.id]={...record,status:'confirmed',receipt};
     receipts[receipt]={...record,detail};
   }
   store.set('withdrawalChecks',checks);
   if(inserted)store.set('withdrawalReceipts',receipts);
   store.db.exec('COMMIT');
 }catch(error){store.db.exec('ROLLBACK');throw error;}
 return inserted;
}

export function withdrawalStatus(store){
 const sync=store.get('deletionSync',{}),confirmed=store.db.prepare(
   "SELECT count(*) AS n FROM meta,json_each(meta.value) WHERE meta.key='withdrawalReceipts'"
 ).get().n;
 return {...sync,confirmed,verification:store.get('withdrawalStatus',null)};
}

// Check one ID at a time, publishing small batches so the live feed can
// refresh independently. A failed request stops the pass, including 429s.
export async function reconcileWithdrawals(store,{signal,onCatalog,interval=1000,limit=100}){
 const candidates=withdrawalCandidates(store),startedAt=Date.now();
 let processed=0,confirmed=0,error=null;
 const save=()=>store.set('withdrawalStatus',{startedAt,processed,confirmed,queued:candidates.length-processed,error});
 if(candidates.length)save();
 for(let i=0;i<Math.min(limit,candidates.length);i+=20){
   const results=[];
   for(const candidate of candidates.slice(i,Math.min(i+20,limit))){
     if(signal.aborted)return;
     try{
       if(interval&&processed)await new Promise(resolve=>setTimeout(resolve,interval));
       signal.throwIfAborted();
       results.push(await verify(candidate,signal));
       processed++;
     }catch(err){error=err.message;break;}
   }
   if(signal.aborted)return;
   const inserted=recordChecks(store,results);
   confirmed+=inserted;
   save();
   if(inserted)onCatalog();
   if(error)break;
 }
 store.set('withdrawalStatus',{startedAt,finishedAt:Date.now(),processed,confirmed,queued:candidates.length-processed,error});
}
