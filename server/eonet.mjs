import {createHash} from 'node:crypto';
import {setImmediate} from 'node:timers/promises';
import {retrieveSource} from './instruments.mjs';

export const EONET_URL='https://eonet.gsfc.nasa.gov/api/v3/events?category=volcanoes&status=open';
const interval=2*3600000;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export function parseEonet(bytes,cutoff){
 const {events}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 if(!Array.isArray(events)||events.length>10000)throw new Error('Invalid NASA event list');
 const ids=new Set(),rows=[];
 for(const event of events){
  if(!/^EONET_\d+$/.test(event.id)||ids.has(event.id)||event.closed!==null||
     !event.categories?.some(c=>c.id==='volcanoes')||typeof event.title!=='string'||!event.title.trim()||
     !Array.isArray(event.geometry)||!event.geometry.length||!Array.isArray(event.sources))
   throw new Error('Unexpected NASA volcano event');
  ids.add(event.id);
  let point=null;
  for(const g of event.geometry){
   const date=Date.parse(g.date);
   if(typeof g.date!=='string'||!Number.isFinite(date)||!Array.isArray(g.coordinates))
    throw new Error('Invalid NASA geometry');
   if(g.type!=='Point'||date>cutoff)continue;
   const [lon,lat]=g.coordinates;
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)
    throw new Error('Invalid NASA coordinates');
   if(!point||date>point.date)point={date,lat,lon};
  }
  if(!point)continue;
  const sources=[],numbers=new Set();
  for(const source of event.sources){
   if(typeof source.id!=='string'||!URL.canParse(source.url))continue;
   const u=new URL(source.url);
   if(u.protocol!=='https:'||u.username||u.password)continue;
   sources.push({id:source.id,url:u.href});
   const number=u.searchParams.get('vn');
   if(u.hostname==='volcano.si.edu'&&u.pathname==='/volcano.cfm'&&/^\d{6}$/.test(number))numbers.add(number);
  }
  rows.push({...point,id:event.id,name:event.title,sources,number:numbers.size===1?[...numbers][0]:null});
 }
 return {rows:rows.sort((a,b)=>b.date-a.date),omitted:events.length-rows.length};
}

export class Eonet{
 constructor(store,retrieve=retrieveSource){
  this.store=store;this.retrieve=retrieve;
  store.db.exec(`CREATE TABLE IF NOT EXISTS eonet_sources(id TEXT PRIMARY KEY,raw BLOB NOT NULL);
   CREATE TABLE IF NOT EXISTS eonet_checks(at INTEGER PRIMARY KEY,id TEXT REFERENCES eonet_sources(id),error TEXT);
   CREATE INDEX IF NOT EXISTS eonet_by_id ON eonet_checks(id,at);`);
  for(const table of ['eonet_sources','eonet_checks'])for(const action of ['UPDATE','DELETE'])
   store.db.exec(`CREATE TRIGGER IF NOT EXISTS frozen_${table}_${action} BEFORE ${action} ON ${table} BEGIN SELECT RAISE(ABORT,'NASA records are immutable'); END;`);
 }
 get(id){
  const record=this.store.db.prepare('SELECT raw FROM eonet_sources WHERE id=?').get(id);
  if(!record||sha(record.raw)!==id)throw new Error('Missing or damaged NASA record');
  return Buffer.from(record.raw);
 }
 async history({number,eventId,asOf}){
  const entries=[];
  const checks=this.store.db.prepare('SELECT at,id FROM eonet_checks WHERE at<=? AND id IS NOT NULL ORDER BY at').all(asOf);
  let previous=new Map(),lastId,raw;
  for(const {at,id} of checks){
   await setImmediate();
   if(lastId!==id){raw=this.get(id);lastId=id;}
   // Even a byte-identical response can make a later dated point eligible.
   const current=new Map();
   for(const v of parseEonet(raw,at).rows){
    if(number?v.number!==number:v.id!==eventId)continue;
    const fingerprint=JSON.stringify(v);
    current.set(v.id,fingerprint);
    if(previous.get(v.id)===fingerprint)continue;
    entries.push({source:'NASA',kind:'point',at,id,eventId:v.id,number:v.number,
     name:v.name,lat:v.lat,lon:v.lon,pointTime:v.date,sources:v.sources});
   }
   // A missing event breaks continuity. Absence from the open list does
   // not establish when, or whether, an eruption ended.
   previous=current;
  }
  return entries;
 }
 view(asOf=Date.now()){
  if(!Number.isSafeInteger(asOf)||asOf<=0||asOf>Date.now()+1000)throw new Error('Choose an elapsed NASA cutoff');
  const db=this.store.db;
  const last=db.prepare('SELECT at,error FROM eonet_checks WHERE at<=? ORDER BY at DESC LIMIT 1').get(asOf);
  const check=db.prepare('SELECT at,id FROM eonet_checks WHERE at<=? AND id IS NOT NULL ORDER BY at DESC LIMIT 1').get(asOf);
  const feed={attemptedAt:last?.at,error:last?.error},busy=!!this.pending;
  if(!check)return {available:false,asOf,feed,busy,reason:'No NASA volcano snapshot was received by this time.'};
  const raw=this.get(check.id);
  return {available:true,id:check.id,asOf,checkedAt:check.at,feed,busy,
   receipt:{url:EONET_URL,sha256:check.id,bytes:raw.length,fetchedAt:check.at},
   ...parseEonet(raw,check.at)};
 }
 async refresh({force=false}={}){
  if(this.pending)return this.pending;
  const db=this.store.db,last=db.prepare('SELECT MAX(at) AS at FROM eonet_checks').get().at;
  if(last&&Date.now()-last<(force?30000:interval))return null;
  this.controller=new AbortController();
  this.pending=this.fetchSnapshot(this.controller.signal).finally(()=>{this.pending=null;});
  return this.pending;
 }
 async fetchSnapshot(signal){
  const db=this.store.db;
  try{
   const {raw,receipt}=await this.retrieve(EONET_URL,'NASA EONET',{binary:true,signal});
   const id=sha(raw);
   if(id!==receipt.sha256||raw.length!==receipt.bytes)throw new Error('NASA source integrity check failed');
   parseEonet(raw,receipt.fetchedAt);
   db.exec('BEGIN');
   try{
    db.prepare('INSERT OR IGNORE INTO eonet_sources VALUES(?,?)').run(id,raw);
    db.prepare('INSERT INTO eonet_checks VALUES(?,?,NULL)').run(receipt.fetchedAt,id);
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   return id;
  }catch(e){
   if(!signal.aborted)db.prepare('INSERT INTO eonet_checks VALUES(?,NULL,?)').run(Date.now(),e.message.slice(0,230));
   throw e;
  }
 }
 async shutdown(){this.controller?.abort();await this.pending?.catch(()=>{});}
}
