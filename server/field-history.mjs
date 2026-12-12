import {generate} from './engine.mjs';
import {DAY,boundsContain} from './geo.mjs';
import {coverageComplete} from './import-jobs.mjs';

// Rebuild the earlier field with the displayed run's settings. Never pull
// later revisions from its events array or add a forecast to the draft cache.
export function earlierField(draft,hours,{store,routeHistory,boundaries}){
 if(!draft||!['strict','catalog-replay'].includes(draft.mode))throw Error('This model run expired. Refresh Earth and compare again.');
 if(![24,72,168,720].includes(hours))throw Error('Choose 24 hours, 72 hours, 7 days or 30 days.');
 const {analysis,config,mode,routes}=draft;
 const asOf=analysis.asOf-hours*3600000,provider=config.catalogProvider,strict=mode==='strict';
 const network=strict&&asOf<routes.createdAt
   ? routeHistory.at(asOf)??{version:null,status:'No route network recorded by this cutoff',routes:[]}
   : routes;
 const events=store.workspaceEvents({provider,asOf,strict});
 const frame=generate(events,asOf,config,network,boundaries);
 const coverage=store.get('coverage',[]).filter(c=>!strict||c.observedAt<=asOf);
 const start=asOf-config.lookbackDays*DAY;
 const covered=coverageComplete(coverage,{provider,start,end:asOf,minMagnitude:config.minMagnitude});
 const lastEnd=coverage.reduce((end,c)=>c.provider===provider&&boundsContain(c.bounds)&&c.minMagnitude<=config.minMagnitude&&
   c.start<=asOf&&c.end>=start?Math.max(end,Math.min(asOf,c.end)):end,0);
 if(!frame.stats.recentEvents&&!covered)throw Error('No recent earthquakes or complete catalog coverage at that cutoff. Try a different interval.');
 return {
   analysisId:analysis.analysisId,referenceTime:analysis.asOf,asOf,hours,provider,mode,covered,lastEnd:lastEnd||null,
   routeVersion:frame.routeVersion,routeStatus:frame.routeStatus,engineVersion:frame.engineVersion,
   recentEvents:frame.stats.recentEvents,lookbackDays:config.lookbackDays,
   candidates:frame.candidates.map(({key,region,center,modelMatch,magnitude,kind,sourceEvents})=>({
     key,region,center,modelMatch,magnitude:{central:magnitude.central},kind,
     sourceEvents:sourceEvents.map(({id,place})=>({id,place}))
   }))
 };
}
