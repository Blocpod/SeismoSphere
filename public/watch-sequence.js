import {replaySources} from './forecast-sources.js';
import {scoreSteps} from './watch-reasoning.js';

// A sequence is built only from the selected record and its verified evidence.
// Preserve the saved rule order even when the inputs were ranked by magnitude.
export function watchSequence(watch,evidence){
 if(watch.id&&!evidence)throw Error('Cannot verify the saved watch and its original catalog snapshot.');
 const score=scoreSteps(watch);
 const sources=replaySources(watch);
 const valid=e=>Number.isFinite(e.time)&&e.time<=watch.asOf&&Number.isFinite(e.mag)&&
   Number.isFinite(e.depth)&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)&&Math.abs(e.lat)<=90&&Math.abs(e.lon)<=180;
 if(!score||!sources.length||sources.length!==new Set(watch.sources).size||!sources.every(valid))
   throw Error('This watch lacks a complete retained source sequence.');
 if(evidence&&(watch.key!==evidence.key||watch.asOf!==evidence.asOf||
    (watch.id?watch.id!==evidence.forecastId:watch.previewAnalysisId!==evidence.analysisId)))
   throw Error('The evidence belongs to a different watch.');
 const frames=sources.map((event,index)=>({kind:'source',index,event,time:event.time,
   title:event.place||event.id,detail:'M'+event.mag+' · '+event.depth+' km deep · '+event.id}));
 const events=new Map((evidence?.events??[]).filter(valid).map(e=>[e.id,e]));
 for(const [index,{factor,start,end}] of score.steps.entries()){
   const ids=factor.evidence??[];
   const active=sources.filter(e=>ids.includes(e.id));
   let points=[],detail=factor.detail;
   if(factor.rule==='Boundary proximity'&&evidence?.boundary)
     points=[{...evidence.boundary,sample:true}];
   if(factor.rule==='Repeated spacing')points=ids.map(id=>events.get(id)).filter(Boolean);
   if(factor.rule==='Local release contrast'&&evidence){
     detail+=' · '+evidence.localCount+' retained in radius';
     if(evidence.strongest&&valid(evidence.strongest))points=[evidence.strongest];
   }
   if(factor.rule==='Recency')active.push(sources.at(-1));
   frames.push({kind:'rule',index,title:factor.rule,detail,time:watch.asOf,points,active,
     start,end,pointsAdded:factor.points});
 }
 frames.push({kind:'target',title:watch.region,time:watch.asOf,
   detail:'M'+watch.magnitude.min+'–'+watch.magnitude.max+' · '+watch.radiusKm+' km radius · '+
     new Date(watch.validFrom).toISOString().slice(0,10)+' to '+new Date(watch.validUntil).toISOString().slice(0,10)});
 return {frames,sources,score};
}
