import {volcanoTerrainCenter} from './terrain-profile.js';
import {aviationColors,volcanoAnimationState} from './volcano-animation-state.js';

export const volcanoSources={status:'USGS',weekly:'Smithsonian / USGS',nasa:'NASA EONET',reference:'GVP catalog'};
export function volcanoKey(kind,row){
 const n=String(row.number??'');
 return /^[1-9]\d{5}$/.test(n)?'GVP:'+n:kind+':'+row.id;
}
export function elevated(v){
 return ['ADVISORY','WATCH','WARNING'].includes(v.alertLevel)||['YELLOW','ORANGE','RED'].includes(v.aviationColor);
}
export function volcanoReports(earth,state,now=Date.now(),anchor){
 const groups=new Map(),sources=[];
 const cutoff=state.live?now:state.asOf;
 if(!state.future)for(const [kind,layer] of [['status',earth.volcanoActivity],['weekly',earth.weeklyVolcanoes],['nasa',earth.nasaVolcanoes],['reference',earth.volcanoes]]){
   const reference=kind==='reference',weekly=kind==='weekly',nasa=kind==='nasa';
   if(!layer||reference&&!anchor)continue;
   const data=layer.data;
   const eligible=!!(reference?data&&Date.parse(data.provenance?.retrievedAt)<=cutoff:layer.eligible());
   const checked=data?.checkedAt,failed=layer.lastError||data?.feed?.error;
   const stale=eligible&&cutoff-checked>(weekly||nasa?240:30)*60000;
   const issue=Date.parse(data?.publication?.publishedAt);
   const older=weekly&&eligible&&cutoff-issue>9*86400000;
   if(!reference)sources.push({kind,layer,checked:eligible?checked:null,reason:
     !eligible?'Unavailable':!layer.group.visible?'Layer off':failed?'Check failed':stale?'Stale check':older?'Older issue':weekly&&!Number.isFinite(issue)?'Undated issue':null});
   if(!eligible||!layer.group.visible)continue;
   for(const row of layer.displayed){
     const key=volcanoKey(kind,row);
     if(reference&&key!==anchor)continue;
     const center=volcanoTerrainCenter(kind,row,data,cutoff,failed);
     if(!center)continue;
     const date=weekly?Date.parse(row.publishedAt):nasa?row.date:reference?Date.parse(data.provenance.retrievedAt):checked;
     const recent=Number.isFinite(date)&&date<=cutoff&&cutoff-date<=9*86400000;
     const incomplete=weekly&&(!Number.isFinite(issue)||!Number.isFinite(date));
     const marked=kind==='status'?elevated(row):!reference&&recent&&!older&&!incomplete;
     const pulse=!reference&&volcanoAnimationState({
       enabled:layer.pulses.enabled,eligible,live:state.live,scientific:earth.scientific,reduced:earth.reduced,
       checkedAt:checked,weekly,nasa,publishedAt:issue,markerCount:marked?1:0,error:failed,now
     }).active;
     const color=weekly?0x66dcd0:nasa?0xc49aff:reference?0xffbd75:aviationColors[row.aviationColor]??0x98a8b2;
     const label=weekly?row.category||'Weekly report':nasa?'Open event location':reference?'Reference location':
       'Ground '+row.alertLevel+' · Aviation '+row.aviationColor;
     const warning=reference?'Static reference':failed?'Check failed':stale?'Stale check':incomplete?'Incomplete dates':weekly&&(!recent||older)?'Older report':nasa&&!recent?'Older point':null;
     if(!groups.has(key))groups.set(key,{key,items:[]});
     groups.get(key).items.push({row,kind,layer,center,date,color,label,warning,pulse,checked,marked});
   }
 }
 const sites=[...groups.values()];
 for(const site of sites){
   site.items.sort((a,b)=>Number(!!a.warning)-Number(!!b.warning)||Number(b.marked)-Number(a.marked)||
     Number(b.kind==='status')-Number(a.kind==='status')||(b.date||0)-(a.date||0));
   site.primary=site.items[0];
 }
 sites.sort((a,b)=>Number(!!a.primary.warning)-Number(!!b.primary.warning)||
   Number(b.primary.marked)-Number(a.primary.marked)||(b.primary.date||0)-(a.primary.date||0)||
   a.primary.row.name.localeCompare(b.primary.row.name));
 return {sites,sources,cutoff};
}
