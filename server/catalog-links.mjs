import {hash} from './store.mjs';
import {DAY,distance,circleBounds} from './geo.mjs';
import {coverageComplete} from './import-jobs.mjs';

// Candidate generation is deliberately separate from provider alias resolution.
const policy={version:1,seconds:90,km:120,anchor:'EMSC',comparison:'USGS',
  catalog:'Latest archived earthquake revisions. Independent of the Earth replay clock.',
  interpretation:'Proximity suggests pairs for human review only. Reviews never alter observations or forecast inputs.'};
const ids=e=>new Set([e.id,...e.aliases??[]]);
const shares=(a,b)=>{const aliases=ids(a);return [...ids(b)].some(id=>aliases.has(id));};
const eligible=e=>['USGS','EMSC'].includes(e.provider)&&e.type==='earthquake'&&e.id.startsWith(e.provider+':')&&
  [e.time,e.depth,e.mag,e.observedAt,e.lat,e.lon].every(Number.isFinite);
function candidate(emsc,usgs){
 const seconds=(usgs.time-emsc.time)/1000;
 if(Math.abs(seconds)>policy.seconds)return null;
 const km=distance(emsc,usgs);
 if(km>policy.km)return null;
 return {key:hash({emsc,usgs,policy}),emsc,usgs,km,seconds,depthKm:usgs.depth-emsc.depth,magnitude:usgs.mag-emsc.mag};
}
function nearby(anchor,others,current,index){
 // Both lookups use ascending origin time. Always store EMSC first so a
 // review, including its hash and signed differences, works in either view.
 const window=policy.seconds*1000;
 let low=0,high=others.length;
 while(low<high){
   const mid=Math.floor((low+high)/2);
   if(others[mid].time<anchor.time-window)low=mid+1;else high=mid;
 }
 const pairs=[];
 for(let i=low;i<others.length&&others[i].time<=anchor.time+window;i++){
   const pair=anchor.provider==='EMSC'?candidate(anchor,others[i]):candidate(others[i],anchor);
   if(pair)pairs.push(status(pair,current,index));
 }
 return pairs.sort((a,b)=>Math.abs(a.seconds)-Math.abs(b.seconds)||a.km-b.km||
    a.usgs.id.localeCompare(b.usgs.id)||a.emsc.id.localeCompare(b.emsc.id));
}
function latest(history){
 const pairs=new Map();
 for(const item of history){
   const {emsc,usgs}=item.pair;
   pairs.set(JSON.stringify([emsc.id,usgs.id]),item);
 }
 return [...pairs.values()];
}
function status(pair,current,index){
 const previous=current.find(item=>item.pair.emsc.id===pair.emsc.id&&item.pair.usgs.id===pair.usgs.id);
 const conflict=current.find(item=>{
   if(item===previous||item.decision!=='same')return false;
   const a=index.get(item.pair.emsc.id),b=index.get(item.pair.usgs.id);
   return a&&b&&(shares(a,pair.emsc)||shares(b,pair.usgs))&&candidate(a,b)?.key===item.pair.key;
 });
 return {...pair,decision:previous?.pair.key===pair.key?previous.decision:previous?'revised':'unreviewed',
   previous:previous?.id??null,conflict:conflict?.id??null};
}
export class CatalogLinks {
 constructor(store){
   this.store=store;
   store.db.exec(`CREATE TABLE IF NOT EXISTS catalog_links(seq INTEGER PRIMARY KEY,id TEXT UNIQUE,body TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS immutable_link_update BEFORE UPDATE ON catalog_links BEGIN SELECT RAISE(ABORT,'Review history is immutable'); END;
    CREATE TRIGGER IF NOT EXISTS immutable_link_delete BEFORE DELETE ON catalog_links BEGIN SELECT RAISE(ABORT,'Review history is immutable'); END;`);
 }
 catalog(){
   const {revision}=this.store.db.prepare('SELECT max(rowid) revision FROM observations').get();
   if(this.cache?.revision!==revision){
     const rows=this.store.events({asOf:Infinity,start:-Infinity}).filter(eligible);
     const emsc=rows.filter(e=>e.provider==='EMSC'),usgs=rows.filter(e=>e.provider==='USGS').reverse();
     const aliases=new Map();
     for(const e of rows)for(const id of e.aliases??[])if(id.startsWith(e.provider+':'))aliases.set(id,e);
     this.cache={revision,emsc,emscAscending:emsc.slice().reverse(),usgs,index:new Map(rows.map(e=>[e.id,e])),aliases};
   }
   return this.cache;
 }
 history(){
   return this.store.db.prepare('SELECT id,body FROM catalog_links ORDER BY seq').all().map(({id,body})=>{
     const row=JSON.parse(body);
     if(hash(row)!==id)throw new Error('Catalog review checksum mismatch');
     return {...row,id};
   });
 }
 inspect(id,now=Date.now()){
   const {index,aliases,usgs,emscAscending}=this.catalog();
   const anchor=index.get(id)??aliases.get(id);
   if(!anchor)throw new Error('No current earthquake report for this ID. The provider may have withdrawn or reclassified it.');
   const provider=anchor.provider==='EMSC'?'USGS':'EMSC';
   const current=latest(this.history());
   const pairs=nearby(anchor,provider==='EMSC'?emscAscending:usgs,current,index);
   const options={provider,start:anchor.time-policy.seconds*1000,end:anchor.time+policy.seconds*1000,
     minMagnitude:0,bounds:circleBounds(anchor.lat,anchor.lon,policy.km)};
   const covered=coverageComplete(this.store.get('coverage',[]),options);
   const ready=options.end<=now&&options.start>=Date.UTC(1900,0,1);
   const inactive=current.filter(r=>r.decision==='same'&&shares(anchor,r.pair[anchor.provider.toLowerCase()])&&
     !pairs.some(p=>p.key===r.pair.key)).map(r=>({reviewId:r.id,otherId:r.pair[provider.toLowerCase()].id}));
   return {anchor,provider,pairs,options,covered,ready,inactive,policy};
 }
 queue({end=null,offset=0}={}){
   const {emsc,usgs,index}=this.catalog();
   const until=end??(Math.floor((emsc[0]?.time??Date.now())/DAY)+1)*DAY;
   if(!Number.isSafeInteger(until)||until%DAY!==0||until<Date.UTC(1900,0,1)||until>Date.now()+DAY||
      !Number.isSafeInteger(offset)||offset<0)throw new Error('Choose a valid UTC end date and page');
   const start=until-31*DAY;
   const anchors=emsc.filter(e=>e.time>=start&&e.time<until);
   const current=latest(this.history());
   const groups=anchors.slice(offset,offset+50).map(e=>({emsc:e,pairs:nearby(e,usgs,current,index)}));
   return {policy,start,end:until,offset,total:anchors.length,groups,reviewCount:current.length};
 }
 save(input,actor){
   const {emsc,usgs,key,previous,decision,note}=input;
   if(!['same','distinct','unresolved'].includes(decision)||typeof note!=='string'||!note.trim()||note.length>600)
     throw new Error('Select a decision and give a reason of 1–600 characters');
   const db=this.store.db;
   db.exec('BEGIN IMMEDIATE');
   try{
     const {index}=this.catalog(),a=index.get(emsc),b=index.get(usgs);
     const pair=a?.provider==='EMSC'&&b?.provider==='USGS'&&candidate(a,b);
     if(!pair||pair.key!==key)throw new Error('Catalog pair changed. Reload the review queue.');
     const history=this.history(),state=status(pair,latest(history),index);
     if(state.previous!==previous)throw new Error('This pair has a newer review. Reload the review queue.');
     if(decision==='same'&&state.conflict)throw new Error('A report already has a confirmed link. Resolve the earlier link first.');
     const record={pair,decision,note:note.trim(),actor,createdAt:Date.now(),previous,policy};
     const id=hash(record);
     db.prepare('INSERT INTO catalog_links(id,body) VALUES(?,?)').run(id,JSON.stringify(record));
     db.exec('COMMIT');
     return {id};
   }catch(error){db.exec('ROLLBACK');throw error;}
 }
 export(end=null){
   const {index,usgs,emsc}=this.catalog(),records=this.history();
   const active=latest(records).map(row=>{
     const a=index.get(row.pair.emsc.id),b=index.get(row.pair.usgs.id);
     const current=a&&b&&candidate(a,b);
     return {id:row.id,decision:row.decision,emsc:row.pair.emsc.id,usgs:row.pair.usgs.id,
       current:current?.key===row.pair.key};
   });
   const evidence={schema:'seismosphere.catalog-links.v1',policy,records,active};
   if(end!==null){
     if(!Number.isSafeInteger(end)||end%DAY!==0||end<Date.UTC(1900,0,1)||end>Date.now()+DAY)
       throw new Error('Choose a valid UTC end date');
     const start=end-31*DAY,inWindow=e=>e.time>=start&&e.time<end;
     const linked=new Set(),groups=[];
     for(const review of active){
       if(!review.current||review.decision!=='same')continue;
       const reports=[index.get(review.emsc),index.get(review.usgs)];
       if(!reports.some(inWindow))continue;
       if(reports.some(e=>linked.has(e.id)))throw new Error('Conflicting identity reviews');
       for(const e of reports)linked.add(e.id);
       groups.push({reviewId:review.id,reports});
     }
     const independent=[...emsc,...usgs].filter(e=>inWindow(e)&&!linked.has(e.id));
     evidence.catalog={start,end,groups,independent,
       scope:'Latest archived earthquake reports within the UTC window. Both reports are included if either member of a current confirmed pair falls inside. Unlinked reports may still describe the same earthquake.'};
   }
   return {evidence,sha256:hash(evidence),hashMethod:'SHA-256 of compact JSON with recursively sorted object keys'};
 }
}
