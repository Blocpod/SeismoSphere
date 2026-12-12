import {hash} from './store.mjs';
import {DAY,distance} from './geo.mjs';

// Resolve a single immutable snapshot or in-memory analysis. Never rebuild
// a missing input from the current (potentially revised) catalog.
export function watchInputs(query,{store,drafts}){
 const {forecastId,analysisId,key}=query;
 if(!key||!!forecastId===!!analysisId)throw Error('Choose one watch and its original analysis.');
 let watch,events,config,mode;
 if(forecastId){
   const row=store.db.prepare('SELECT body,hash,prev_hash FROM forecasts WHERE id=?').get(forecastId);
   if(!row||hash(row.prev_hash+row.body)!==row.hash)throw Error('Cannot verify the saved watch.');
   watch=JSON.parse(row.body);
   if(watch.id!==forecastId||watch.key!==key)throw Error('Saved watch identity mismatch.');
   const snapshot=store.db.prepare('SELECT body FROM snapshots WHERE id=?').get(watch.snapshotId);
   if(!snapshot||hash(snapshot.body)!==watch.snapshotId)throw Error('Cannot verify the original catalog snapshot.');
   const data=JSON.parse(snapshot.body);
   if(data.asOf!==watch.asOf)throw Error('Snapshot cutoff mismatch.');
   ({events,mode}=data);
   config=watch.config;
 }else{
   const draft=drafts.get(analysisId);
   watch=draft?.analysis.candidates.find(f=>f.key===key);
   if(!watch||draft.analysis.asOf!==watch.asOf)throw Error('Preview expired. Select a current watch or open its frozen record.');
   ({events,config,mode}=draft);
 }
 if(watch.engine!=='DS'||!Array.isArray(watch.factors))throw Error('This comparison has no DS rule score.');
 const provider=watch.catalogProvider??config.catalogProvider??'USGS';
 const strict=['strict','prospective','strict-prospective-protocol'].includes(mode);
 return {watch,events,config,mode,provider,strict};
}

export function watchEvidence(query,{store,drafts,boundaries},inputs=watchInputs(query,{store,drafts})){
 const {forecastId,analysisId,key}=query;
 const {watch,events,config,mode,provider,strict}=inputs;
 const {asOf,center,radiusKm}=watch;
 const start=asOf-config.lookbackDays*DAY;
 if(!Number.isFinite(start)||start>asOf)throw Error('Original lookback unavailable.');
 const ids=new Set(watch.factors.flatMap(f=>f.evidence??[]));
 const matches=new Map();
 let strongest=null,localCount=0;
 for(const e of events){
   if(e.type!=='earthquake'||e.status==='deleted'||e.provider&&e.provider!==provider||
      !(e.time>=start&&e.time<=asOf)||strict&&!(Number.isFinite(e.observedAt)&&e.observedAt<=asOf))continue;
   if(ids.has(e.id))matches.set(e.id,e);
   if(distance(center,e)<=radiusKm){
     localCount++;
     if(!strongest||e.mag>strongest.mag||e.mag===strongest.mag&&e.time>strongest.time)strongest=e;
   }
 }
 const source=watch.sourceEvents?.[0];
 const separation=watch.sourceEvents?.length===2?distance(source,watch.sourceEvents[1]):null;
 function observation({id,lat,lon,mag,depth,place,time,observedAt}){
   const point={lat,lon};
   return {id,...point,mag,depth,place,time,observedAt,km:distance(center,point),
     fromFirstKm:separation==null?null:distance(source,point)};
 }
 // PB2002 samples are reference geometry. Only offer a location when the
 // installed points reproduce the archived distance at full precision.
 let boundary=null;
 if(Number.isFinite(watch.boundaryKm)){
   for(const p of boundaries){
     const km=distance(center,p);
     if(!boundary||km<boundary.km)boundary={lat:p.lat,lon:p.lon,km};
   }
   if(boundary&&Math.abs(boundary.km-watch.boundaryKm)>1e-6)boundary=null;
 }
 return {key,asOf,forecastId,analysisId,provider,mode,start,localCount,separation,boundary,
   strongest:strongest&&observation(strongest),events:[...matches.values()].map(observation)};
}
