import {DAY,distance,midpoint} from './geo.mjs';
import {watchInputs} from './watch-evidence.mjs';

const limits={mag:.75,depth:100,gapDays:2,separation:.3,pairs:50};
const chronological=(a,b)=>a.time-b.time||a.id.localeCompare(b.id);
function point({id,lat,lon,mag,depth,place,time}){
 return {id,lat,lon,mag,depth,place,time};
}
function pair(a,b,center,km,cutoff){
 return {sources:[point(a),point(b)],center,km,gapDays:(b.time-a.time)/DAY,cutoff};
}
function firstAfter(events,time){
 let lo=0,hi=events.length;
 while(lo<hi){
   const mid=(lo+hi)>>>1;
   if(events[mid].time<=time)lo=mid+1;
   else hi=mid;
 }
 return lo;
}
function endpoint(e,ref){
 const mag=Math.abs(e.mag-ref.mag)/limits.mag,depth=Math.abs(e.depth-ref.depth)/limits.depth;
 return mag<=1&&depth<=1?mag+depth:Infinity;
}

// Reconstruct the same age at issue for each historical pair. The two
// endpoints are ordered by time, independent of their model score order.
export function watchAnalogues(query,context){
 return comparePairs(watchInputs(query,context));
}
export function comparePairs({watch,events,config,mode,provider,strict}){
 const {asOf,key,radiusKm,magnitude,center}=watch;
 const {lookbackDays,windowDays,minMagnitude}=config;
 if(watch.kind!=='midpoint'||watch.sourceEvents?.length!==2||watch.sources?.length!==2||
   ![lookbackDays,windowDays,minMagnitude,magnitude?.min,magnitude?.max,radiusKm].every(Number.isFinite)
   ||windowDays<7||windowDays>10)
   throw Error('Choose a two-source geodesic midpoint watch with its original settings.');
 const catalog=events.filter(e=>e.type==='earthquake'&&e.status!=='deleted'&&(!e.provider||e.provider===provider)
   &&[e.lat,e.lon,e.mag,e.time].every(Number.isFinite)&&e.time<=asOf
   &&(!strict||Number.isFinite(e.observedAt)&&e.observedAt<=asOf)).sort(chronological);
 const [first,last]=[...watch.sourceEvents].sort(chronological);
 if(first.id===last.id||![first,last].every(ref=>watch.sources.includes(ref.id)&&Number.isFinite(ref.depth)
   &&catalog.some(e=>['id','time','lat','lon','depth','mag'].every(k=>e[k]===ref[k]))))
   throw Error('The original catalog does not contain both source revisions.');
 const target=pair(first,last,center,distance(first,last),asOf);
 const age=asOf-last.time,window=windowDays*DAY;
 const eligible=catalog.filter(e=>e.mag>=minMagnitude&&Number.isFinite(e.depth)&&e.time+age+window<first.time);
 const possible=[];
 let examined=0;
 let left=0;
 const starts=eligible.map(e=>endpoint(e,first));
 for(let j=1;j<eligible.length;j++){
   const b=eligible[j],cutoff=b.time+age;
   const lower=Math.max(b.time-7*DAY,cutoff-lookbackDays*DAY);
   while(left<j&&eligible[left].time<lower)left++;
   examined+=j-left;
   const second=endpoint(b,last);
   if(!Number.isFinite(second))continue;
   for(let i=j-1;i>=left;i--){
     const a=eligible[i],start=starts[i];
     const gap=Math.abs((b.time-a.time)/DAY-target.gapDays)/limits.gapDays;
     if(!Number.isFinite(start)||gap>1||a.id===b.id)continue;
     const km=distance(a,b),span=Math.abs(km-target.km)/(target.km*limits.separation);
     if(km<500||km>3500||span>1)continue;
     possible.push({a,b,km,cutoff,difference:(start+second+gap+span)/6});
   }
 }
 // Select before looking at outcomes. Never use a source in two displayed pairs.
 possible.sort((a,b)=>a.difference-b.difference||chronological(a.b,b.b)||chronological(a.a,b.a));
 const used=new Set(),matches=[];
 for(const {a,b,km,cutoff,difference} of possible){
   if(used.has(a.id)||used.has(b.id))continue;
   used.add(a.id);used.add(b.id);
   matches.push({...pair(a,b,midpoint(a,b),km,cutoff),difference,until:cutoff+window});
   if(matches.length===limits.pairs)break;
 }
 for(const row of matches){
   row.atLaterSource=0;
   row.days=Array.from({length:Math.ceil(windowDays)},()=>({count:0,inBand:0,example:null,sourceCount:0,sourceExample:null}));
   for(let i=firstAfter(catalog,row.cutoff);i<catalog.length&&catalog[i].time<=row.until;i++){
     const e=catalog[i],km=distance(row.center,e);
     const inBand=e.mag>=magnitude.min&&e.mag<=magnitude.max;
     const day=row.days[Math.ceil((e.time-row.cutoff)/DAY)-1];
     const fromSource=inBand?distance(row.sources[1],e):Infinity;
     if(fromSource<=radiusKm){
       row.atLaterSource++;day.sourceCount++;
       if(!day.sourceExample||fromSource<day.sourceExample.km)day.sourceExample={...point(e),km:fromSource};
     }
     if(km>radiusKm)continue;
     day.count++;
     if(inBand)day.inBand++;
     // One marker per day, prioritizing in-band events and then distance.
     if(!day.example||inBand&&!day.example.inBand||inBand===day.example.inBand&&km<day.example.km)
       day.example={...point(e),km,inBand};
   }
 }
 return {key,asOf,provider,mode,radiusKm,windowDays,minMagnitude,limits,
   magnitude:{min:magnitude.min,max:magnitude.max},target,examined,qualified:possible.length,
   earliest:catalog[0]?.time,matches};
}
