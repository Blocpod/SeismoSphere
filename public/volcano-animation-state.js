const weeklyLifetime=9*86400000;

export const aviationColors={GREEN:0x83d7b6,YELLOW:0xf2ce62,ORANGE:0xffa25e,RED:0xff667a,UNASSIGNED:0x98a8b2};

export function volcanoSequence(entries,cutoff){
 return entries.filter(e=>{
  if(!Number.isSafeInteger(e.at)||e.at>cutoff||!Number.isFinite(e.lat)||Math.abs(e.lat)>90||
     !Number.isFinite(e.lon)||Math.abs(e.lon)>180)return false;
  if(e.source==='NASA')return Number.isSafeInteger(e.pointTime)&&e.pointTime<=e.at;
  const published=e.source==='USGS'?e.noticeTime:e.publishedAt?Date.parse(e.publishedAt):null;
  return published==null||Number.isFinite(published)&&published<=e.at;
 }).sort((a,b)=>a.at-b.at);
}

export function activeReceipt(entry,state){
 return !state.playing&&!state.future&&!state.live&&state.mode==='strict'&&state.asOf===entry.at;
}

// Publication times are sorted oldest first in the pulse geometry.
export function weeklyPulseRange(times,now){
 let start=0;
 while(start<times.length&&times[start]<now-weeklyLifetime)start++;
 let end=start;
 while(end<times.length&&times[end]<=now)end++;
 const expiry=start<end?times[start]+weeklyLifetime+1:Infinity;
 return {start,count:end-start,nextChange:Math.min(expiry,times[end]??Infinity)};
}

export function volcanoAnimationState({enabled,eligible,live,scientific,reduced,checkedAt,publishedAt,weekly=false,nasa=false,markerCount,error,now=Date.now()}){
 let reason='Animating dated source markers';
 if(!enabled)reason='Animation switched off';
 else if(!eligible)reason='Source unavailable at this cutoff';
 else if(!live)reason='Historical view: static source markers';
 else if(scientific||reduced)reason='Static markers for scientific or reduced-motion presentation';
 else if(error||!Number.isFinite(checkedAt)||checkedAt>now||now-checkedAt>(weekly||nasa?4*3600000:30*60000))reason='Stale or failed source check: static markers';
 else if(weekly&&(!Number.isFinite(publishedAt)||now-publishedAt>weeklyLifetime||publishedAt>now))reason='Old or undated weekly publication: static markers';
 else if(markerCount===0)reason=nasa?'No displayed NASA points dated within nine days':weekly?'No displayed reports with a recent individual publication date':'No displayed elevated alerts';
 return {active:reason==='Animating dated source markers',reason,meaning:'Symbolic 3D beacons and attention pulses, not eruption rate, plume height, lava flow, or measured ground motion.'};
}
