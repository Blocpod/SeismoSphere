const weeklyLifetime=9*86400000;

// Publication times are sorted oldest first in the pulse geometry.
export function weeklyPulseRange(times,now){
 let start=0;
 while(start<times.length&&times[start]<now-weeklyLifetime)start++;
 let end=start;
 while(end<times.length&&times[end]<=now)end++;
 const expiry=start<end?times[start]+weeklyLifetime+1:Infinity;
 return {start,count:end-start,nextChange:Math.min(expiry,times[end]??Infinity)};
}

export function volcanoAnimationState({enabled,eligible,live,scientific,reduced,checkedAt,publishedAt,weekly=false,markerCount,error,now=Date.now()}){
 let reason='Animating dated source markers';
 if(!enabled)reason='Animation switched off';
 else if(!eligible)reason='Source unavailable at this cutoff';
 else if(!live)reason='Historical view: static source markers';
 else if(scientific||reduced)reason='Static markers for scientific or reduced-motion presentation';
 else if(error||!Number.isFinite(checkedAt)||now-checkedAt>(weekly?4*3600000:30*60000))reason='Stale or failed source check: static markers';
 else if(weekly&&(!Number.isFinite(publishedAt)||now-publishedAt>weeklyLifetime||publishedAt>now))reason='Old or undated weekly publication: static markers';
 else if(markerCount===0)reason=weekly?'No displayed reports with a recent individual publication date':'No displayed elevated alerts';
 return {active:reason==='Animating dated source markers',reason,meaning:'Symbolic attention pulses, not eruption rate, plume height, lava flow, or measured ground motion.'};
}
