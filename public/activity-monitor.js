import {freshCatalog} from './live-events.js';

const HOUR=3600000;
export const activityRule='Each 2° cell must have at least 5 earthquakes and at least twice the count of the preceding equal window. Counts include the full USGS catalog before display filters. Cell boundaries can separate nearby events. A change in reporting coverage can also change the count.';
const aliases=e=>[e.id,...(e.aliases??[])];
const valid=e=>e.provider==='USGS'&&e.type==='earthquake'&&e.id&&Number.isFinite(e.time)&&
 Number.isFinite(e.mag)&&Number.isFinite(e.depth)&&Number.isFinite(e.lat)&&Math.abs(e.lat)<=90&&
 Number.isFinite(e.lon)&&Math.abs(e.lon)<=180;

export function activitySnapshot(state,hours=24,now=Date.now()){
 const feed=state.status?.feed,asOf=state.asOf;
 if(![1,6,24].includes(hours)||!state.live||state.future||state.catalogError||feed?.error||
    state.status?.config?.catalogProvider!=='USGS'||!freshCatalog(feed,now)||
    !Number.isFinite(asOf)||asOf>now||now-asOf>900000)return null;
 const middle=asOf-hours*HOUR,start=middle-hours*HOUR;
 const cells=new Map(),significant=[],ids=new Set(),observed=new Set();
 for(const row of state.events){
   // Track earlier and non-earthquake revisions too. Reclassification or
   // correction of an existing origin must never become a new arrival.
   if(row.provider==='USGS'&&row.time<=asOf&&!(row.observedAt>asOf))for(const id of aliases(row))observed.add(id);
   if(!valid(row)||row.observedAt>asOf||row.time<=start||row.time>asOf||aliases(row).some(id=>ids.has(id)))continue;
   for(const id of aliases(row))ids.add(id);
   if(row.mag>=4.5&&row.time>middle)significant.push(row);
   // Same half-open geographic cells as the analysis engine. The two
   // time windows meet at the cutoff of the earlier one, with no overlap.
   const south=2*Math.floor(row.lat/2),west=2*Math.floor(row.lon/2);
   const key=south+':'+west;
   if(!cells.has(key))cells.set(key,{key,south,west,events:[],early:0,late:0});
   const cell=cells.get(key);
   cell.events.push(row);
   if(row.time>middle)cell.late++;else cell.early++;
 }
 const increases=[];
 for(const cell of cells.values()){
   if(cell.late<5||cell.late<cell.early*2)continue;
   cell.events.sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id));
   const recent=cell.events.slice(cell.early);
   cell.latest=recent.at(-1);
   cell.peak=recent.reduce((a,b)=>a.mag>b.mag?a:b);
   cell.center={lat:0,lon:0};
   cell.histogram=Array(24).fill(0);
   for(const row of cell.events){
     cell.center.lat+=row.lat/cell.events.length;
     cell.center.lon+=row.lon/cell.events.length;
     cell.histogram[Math.ceil(24*(row.time-start)/(asOf-start))-1]++;
   }
   increases.push(cell);
 }
 increases.sort((a,b)=>(b.late-b.early)-(a.late-a.early)||b.latest.time-a.latest.time);
 significant.sort((a,b)=>b.time-a.time||b.mag-a.mag);
 return {asOf,start,middle,hours,observed,increases,significant,
   feed:{generated:feed.generated,fetchedAt:feed.fetchedAt},mode:state.mode};
}

export function activityReplay(snapshot,cell){
 const {asOf,start,middle,hours,feed,mode}=snapshot;
 const {south,west,center,events,early,late,histogram}=cell;
 return {schema:'seismosphere.activity.v1',provider:'USGS',asOf,start,middle,hours,feed,mode,
   center,events,maxMagnitude:Math.max(...events.map(e=>e.mag)),
   activity:{south,west,cellDegrees:2,early,late,histogram,minimum:5,multiplier:2},
   method:activityRule+' Windows exclude the start and include the end. Each bar spans '+hours*5+' minutes. Counts describe observations only.'};
}

// New IDs must also have occurred during uninterrupted live monitoring.
// A revision, expiring comparison event or window change cannot ring the bell.
export class ActivityMonitor{
 reset(){this.previous=null;this.pending=new Map();this.seen=new Set();}
 constructor(){this.reset();}
 read(){this.pending.clear();}
 update(snapshot){
   if(!snapshot){this.reset();return;}
   const {asOf,increases,significant,observed,hours}=snapshot;
   const prior=this.previous;
   if(!prior||prior.hours!==hours||asOf<prior.asOf||asOf-prior.asOf>900000||
      snapshot.feed.fetchedAt<prior.feed.fetchedAt||snapshot.feed.generated<prior.feed.generated){
     this.reset();this.started=asOf;
   }
   const fresh=row=>row.time>this.started&&row.time>asOf-900000&&!aliases(row).some(id=>this.seen.has(id));
   const current=new Map();
   const add=(key,rows)=>{
     const pending=this.pending.get(key);
     const trigger=rows.find(fresh)??rows.find(row=>row.id===pending);
     if(trigger)current.set(key,trigger.id);
   };
   for(const row of significant)add(row.id,[row]);
   const previousCells=new Set(this.previous?.increases.map(c=>c.key));
   for(const cell of increases){
     const old=previousCells.has(cell.key);
     add(cell.key,cell.events.slice(cell.early).filter(row=>!old||row.id===this.pending.get(cell.key)));
   }
   for(const id of observed)this.seen.add(id);
   this.pending=current;this.previous=snapshot;
 }
}
