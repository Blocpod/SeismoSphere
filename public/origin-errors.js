const numeric=value=>{
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value!=='string'||!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))return null;
 const n=Number(value);
 return Number.isFinite(n)?n:null;
};

// USGS PDL copies the three QuakeML semi-axis lengths in metres, but
// converts horizontal-error and vertical-error to kilometres.
function ellipsoid(p){
 const [major,minor,intermediate,azimuth,plunge,rotation]=
  ['major','minor','intermediate','azimuth','plunge','rotation'].map(k=>numeric(p['error-ellipse-'+k]));
 if(!(minor>0&&minor<=intermediate&&intermediate<=major)||
    ![azimuth,plunge,rotation].every(Number.isFinite)||
    Math.abs(azimuth)>360||Math.abs(plunge)>90||Math.abs(rotation)>360)return null;
 return {major:major/1000,minor:minor/1000,intermediate:intermediate/1000,azimuth,plunge,rotation};
}

export function originErrors(record,event,{cutoff,mode}){
 if(!['live','strict','catalog-replay'].includes(mode)||!Number.isFinite(cutoff)||
    event?.provider!=='USGS'||!Number.isFinite(event.time)||event.time>cutoff||
    !Number.isSafeInteger(record?.createdAt)||!Number.isSafeInteger(event.updated)||
    !['id','time','lat','lon','depth','updated'].every(k=>record.event?.[k]===event[k]))
  throw new Error('The USGS detail and this catalog revision do not match. Refresh the catalog and reopen the event.');
 if(mode==='strict'&&(!Number.isFinite(event.observedAt)||event.observedAt>cutoff||record.createdAt>cutoff||event.updated>cutoff))
  throw new Error('This source was unavailable at the strict replay cutoff.');
 const detail=JSON.parse(record.raw),properties=detail.properties;
 const [lon,lat,depth]=detail.geometry?.coordinates??[];
 if('USGS:'+detail.id!==event.id||properties?.updated!==event.updated||properties.time!==event.time||
    lat!==event.lat||lon!==event.lon||depth!==event.depth)
  throw new Error('USGS returned a different origin revision. Refresh the catalog before inspecting its errors.');
 const origins=properties.products?.origin;
 const origin=Array.isArray(origins)&&origins.find(row=>{
  const p=row?.properties;
  return row?.type==='origin'&&row.status==='UPDATE'&&typeof row.id==='string'&&p&&
   Number.isSafeInteger(row.updateTime)&&row.updateTime<=record.createdAt&&
   (mode==='live'||row.updateTime<=cutoff)&&typeof p.eventtime==='string'&&Date.parse(p.eventtime)===event.time&&
   numeric(p.latitude)===lat&&numeric(p.longitude)===lon&&numeric(p.depth)===depth;
 });
 if(!origin)throw new Error('No matching USGS origin product is available at this cutoff.');
 const p=origin.properties,h=numeric(p['horizontal-error']),v=numeric(p['vertical-error']);
 return {product:origin.id,updated:origin.updateTime,received:record.createdAt,recordId:record.id,
  horizontal:h!==null&&h>=0?h:null,vertical:v!==null&&v>=0?v:null,ellipsoid:ellipsoid(p)};
}

// QuakeML BED 1.2 §3.3.9. Intrinsic Z,Y,X rotations in north/east/down.
// Columns X,Y,Z are major, minor and intermediate. Convert to east/up/south.
export function originAxes({azimuth,plunge,rotation,major,minor,intermediate}){
 const [a,p,r]=[azimuth,plunge,rotation].map(x=>x*Math.PI/180);
 const {sin:s,cos:c}=Math;
 const axis=(north,east,down,length)=>[east*length,-down*length,-north*length];
 return [
  axis(c(a)*c(p),s(a)*c(p),-s(p),major),
  axis(c(a)*s(p)*s(r)-s(a)*c(r),s(a)*s(p)*s(r)+c(a)*c(r),c(p)*s(r),minor),
  axis(c(a)*s(p)*c(r)+s(a)*s(r),s(a)*s(p)*c(r)-c(a)*s(r),c(p)*c(r),intermediate)
 ];
}

export async function loadOriginErrors(api,event,context){
 const {mode,cutoff,viewer}=context;
 if(!['strict','catalog-replay','live'].includes(mode)||!Number.isFinite(cutoff)||
    !Number.isFinite(event.time)||event.time>cutoff||event.provider!=='USGS')
  throw new Error('Select a USGS event at an observation cutoff.');
 if(viewer){
  const {records}=await api('mechanisms');
  for(const row of records){
   if(row.event_id!==event.id||mode==='strict'&&row.created_at>cutoff)continue;
   const {record,integrity}=await api('mechanism-export?id='+encodeURIComponent(row.id));
   if(!integrity?.recordValid||!integrity.sourceValid)throw new Error('Saved USGS data failed verification.');
   if(record.event.updated===event.updated)return originErrors(record,event,context);
  }
  throw new Error('No matching recent receipt. Load this origin on the host first.');
 }
 const input={eventId:event.id,asOf:cutoff,mode:mode==='live'?'catalog-replay':mode};
 const record=await api('mechanism-query',input);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(record.raw));
 const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 if(hash!==record.receipt?.sha256)throw new Error('USGS source data failed verification.');
 return originErrors(record,event,context);
}
