import {setImmediate} from 'node:timers/promises';

// Collapse adjacent identical checks only. A return to a previous record
// after a different one is a real observation and must remain replayable.
function checks(db,asOf){
  return db.prepare(`SELECT at,record_id FROM (
    SELECT at,record_id,lag(record_id) OVER (ORDER BY at) AS previous
    FROM volcano_status_checks WHERE at<=?
  ) WHERE previous IS NULL OR record_id<>previous ORDER BY at`).all(asOf);
}

export async function volcanoHistory(status,weekly,{code,number,eventId,asOf},eonet){
  if(!Number.isSafeInteger(asOf)||asOf<0||asOf>Date.now())throw new Error('Choose an elapsed observation cutoff');
  if(eventId!=null&&(!eonet||code!=null||number!=null||!/^EONET_\d+$/.test(eventId)))
    throw new Error('Select a single NASA event ID');
  if(eventId)return {asOf,eventId,entries:(await eonet.history({eventId,asOf})).reverse()};
  if(!code&&!number||code!=null&&!/^[a-z0-9]{2,16}$/i.test(code)||number!=null&&!/^\d{6}$/.test(number))
    throw new Error('Select a USGS volcano code or a six-digit GVP number');
  const entries=[],db=status.store.db;
  let previous=null;
  for(const {at,record_id:id} of checks(db,asOf)){
    await setImmediate();
    const record=status.get(id);
    if(record.id!==id||record.createdAt>at)throw new Error('Inconsistent USGS check');
    const matches=record.volcanoes.filter(v=>(!code||v.code===code)&&(!number||v.number===number));
    if(matches.length!==1){previous=null;continue;}
    const v=matches[0];
    if(previous?.code!==v.code||previous.number!==v.number)previous=null;
    const changed=previous&&(v.alertLevel!==previous.alertLevel||v.aviationColor!==previous.aviationColor);
    const notice=previous&&(v.noticeId!==previous.noticeId||v.synopsis!==previous.synopsis||v.noticeUrl!==previous.noticeUrl);
    if(!previous||changed||notice){
      entries.push({source:'USGS',kind:!previous?'baseline':changed?'change':'notice',at,id,
        code:v.code,number:v.number,name:v.name,lat:v.lat,lon:v.lon,ground:v.alertLevel,aviation:v.aviationColor,
        previous:changed?{ground:previous.alertLevel,aviation:previous.aviationColor}:null,
        noticeTime:v.noticeTime,noticeUrl:v.noticeUrl,text:v.synopsis});
    }
    previous=v;
  }
  if(number){
    if(eonet)entries.push(...await eonet.history({number,asOf}));
    let previousReport=null;
    let record;
    for(const {at,record_id:id} of db.prepare('SELECT at,record_id FROM weekly_volcano_checks WHERE at<=? ORDER BY at').iterate(asOf)){
      if(record?.id!==id)record=weekly.get(id);
      const p=record.publication;
      if(record.createdAt>at)throw new Error('Inconsistent weekly check');
      const v=p.reports.find(r=>r.number===number);
      if(!v){previousReport=null;continue;}
      if(p.publishedAt&&Date.parse(p.publishedAt)>at||v.publishedAt&&Date.parse(v.publishedAt)>at)continue;
      const fingerprint=JSON.stringify(v);
      if(fingerprint===previousReport)continue;
      previousReport=fingerprint;
      entries.push({source:'GVP',kind:'report',at,id,number,name:v.name,lat:v.lat,lon:v.lon,
        period:v.period,category:v.category,publishedAt:v.publishedAt,text:v.text,url:v.url});
    }
  }
  entries.sort((a,b)=>b.at-a.at);
  return {asOf,code,number,entries};
}
