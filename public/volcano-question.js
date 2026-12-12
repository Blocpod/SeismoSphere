export function receiptIdentity(entry){
 const {source,id}=entry;
 return {source,id,site:source==='NASA'?entry.eventId:source==='USGS'?entry.code:entry.number};
}

export function requestForReceipt(entry,state){
 const {hours,filter,search}=state;
 return {volcanoReceipt:receiptIdentity(entry),asOf:entry.at,mode:'strict',provider:state.status.config.catalogProvider,hours,filter,search};
}

export function sameReceipt(a,b){
 return !!a&&!!b&&['asOf','mode','provider','hours','filter','search'].every(key=>a[key]===b[key])&&
   ['source','id','site'].every(key=>a.volcanoReceipt[key]===b.volcanoReceipt?.[key]);
}

export function matchesEventFilter(e,{filter,search}){
 return (!search||`${e.place} ${e.id}`.toLowerCase().includes(search))&&
   (filter!=='deep'||e.depth>300)&&(filter!=='significant'||e.mag>=4.5);
}
