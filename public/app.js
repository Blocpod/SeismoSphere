import {timelineBase,timeFrame,setupTimeNavigation} from './time-navigation.js';
import {setupTimelinePeaks} from './timeline-peaks.js';
import {setupSequences} from './sequences.js';
import {watchWindows,windowBands,setupWatchTimeline} from './watch-timeline.js';
import {outcomeMetricsHtml,retainedInspector} from './outcome-metrics.js';
import {renderMatchedWatches,comparisonInspector} from './matched-watches.js';
import {setupAnalogueReplay,replaySearchStillCurrent} from './analogue-replay.js';
import {setupModelComparison} from './model-comparison.js';
import {setupWatchMaps} from './watch-map.js';
import {forecastSources,forecastRoutes,replaySources,watchLayout,watchDiagram} from './forecast-sources.js';
import {measureWatch,coveringWatches} from './watch-geometry.js';
import {watchReasoning,scoreSteps} from './watch-reasoning.js';
import {openWatchHistory} from './watch-history.js';
import {openWatchFilm} from './watch-film.js';
import {openChallenge} from './watch-challenge.js';
import {branchCopilot,comparisonRequest,sameComparison} from './branch-copilot.js';
import {compareBranches,branchSources} from './branch-map.js';
import {showDeepContext,sourceWatches,refreshedTarget} from './deep-context.js';
import {showCrustContext} from './crust-context.js';
import {depthRuler,inspectionRuler} from './depth-ruler.js';
import {setupSourcePulse} from './source-pulse.js';
import {setupDepthShell} from './depth-shell.js';
import {setupEventSection} from './event-section.js';
import {freshCatalog,setupLiveEvents} from './live-events.js';
import {setupCatalogDetails} from './catalog-details.js';
import {RadialSpacing} from './radial-spacing.js';
import {discoverRadialSpacing} from './radial-geometry.js';
import {setupCalibration} from './calibration.js';
import {setupExperimentHistory} from './experiment-history.js';
import {setupRoutes} from './routes.js';
import {setupCorridors} from './corridors.js';
import {workspaceCommand,rankedEarthquake,filterWatches,futureWatches,watchFilterText} from './workspace-commands.js';
import {setupProspective} from './prospective.js';
import {setupVoiceInput} from './voice-input.js';
import {setupResolutionHistory} from './resolution-history.js';
import {NasaVolcanoes} from './nasa-volcanoes.js';
import {WeeklyVolcanoes} from './weekly-volcanoes.js';
import {VolcanoActivity} from './volcano-activity.js';
import {setupVolcanoDirectory} from './volcano-directory.js';
import {setupVolcanoHistory} from './volcano-history.js';
import {matchesEventFilter,sameReceipt} from './volcano-question.js';
import {Lithosphere} from './lithosphere.js';
import {SlabSurfaces} from './slab-surfaces.js';
import {FocusAnnotation} from './focus-annotation.js';
import {Earth,homeView} from './globe.js';
import {eventColor} from './event-colors.js';
import {eventsInView} from './surface-markers.js';
import {setupStatisticalLab} from './research.js';
import {Geology} from './geology.js';
import {setupPhoneAccess} from './phone-access.js';
import {setupFigure} from './figure.js';
import {setupRecording} from './recording.js';
import {setupFlight} from './flight.js';
import {Faults} from './faults.js';
import {SpatialLayer,setupSpatialLab} from './spatial-lab.js';
import {setupImports} from './imports.js';
import {setupWithdrawalReview} from './withdrawal-review.js';
import {setupCatalogLinks} from './catalog-links.js';
import {setupLearnedLab} from './learned-lab.js';
import {setupCompletenessLab} from './completeness-lab.js';
import {Instruments} from './instruments.js';
import {Mechanisms} from './mechanisms.js';
import {Volcanoes} from './volcanoes.js';
import {Cratons} from './cratons.js';
import {Geodesy} from './gnss.js';
import {Relief} from './relief.js';
import {setupActivityPanel} from './activity-panel.js';
import {setupSwarmBrowser} from './swarm-browser.js';
import {openTerrain} from './terrain-inspector.js';
import {setupDepthPreview} from './depth-preview.js';
import {setupFieldExplorer} from './field-explorer.js';
import {setupWorkbench} from './workbench.js';
import {setupQuakeTour} from './quake-tour.js';
import {setupSpatialView} from './spatial-view.js';
import {setupSonification} from './sonification.js';
import {setupRandomizationLab} from './randomization-lab.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DAY=86400000;
let state={events:[],issuedWatches:[],analysis:null,status:null,watchFilter:null,filter:'all',hours:72,search:'',selectedEvent:null,selectedForecast:null,asOf:Date.now(),live:true,mode:'strict',future:false,playing:false};
const previewIds=new Map();
const frozenPreviews=new Map();
const modelComparison=setupModelComparison({api,getState:()=>state});
let sound;
let deviceRole='owner';
let earth;try{earth=new Earth($('#globe'),selectEvent,selectForecast);}catch(e){$('#globe-error').hidden=false;$('#globe-error').textContent='3D rendering could not start. Enable WebGL in your browser. Event lists and research tools remain available.';console.error(e);}
async function api(url,body){
  if(body!==undefined&&deviceRole==='viewer'&&!['midpoint','analogues','logout'].includes(url))throw new Error('This device has view-only access. Change its permission from the host PC.');
  const isolatedEvidence=['watchChallenge','volcanoReceipt','branchKeys','countPlanId','detectionReviewId','spatialQuestion','stressRecordId','calibrationId','protocolId','resolutionReviewId','weeklyVolcanoId','volcanoStatusId','crustPoint','slabPoint','reliefPoint','randomizationRunId','diagnosticRunId','instrumentRecordId','mechanismRecordId','volcanoId','cratonId','gnssRecordId','statisticalRunId','learnedRunId'].some(k=>body?.[k]);
  if(url==='chat'&&!isolatedEvidence&&earth?.geodesy?.group.visible&&earth.geodesy.selected&&!body?.analysisId&&!body?.forecastId&&/\b(?:gnss|gps|velocity|velocities|this station|selected station)\b/i.test(body?.message??''))body={...body,gnssRecordId:earth.geodesy.record.id,gnssStationId:earth.geodesy.selected.station.id,asOf:state.live?Date.now():state.asOf,mode:state.mode};
  if(url==='chat'&&!isolatedEvidence&&!body?.gnssRecordId)body={...body,analysisId:state.selectedForecast?.previewAnalysisId??previewIds.get(state.selectedForecast?.key)??state.analysis?.analysisId,forecastId:state.selectedForecast?.id??null,eventId:state.selectedEvent?.id??null,...(earth?.spatialLayer?.active?(earth.spatialLayer.report.family==='learned'?{learnedRunId:earth.spatialLayer.report.id,learnedModel:earth.spatialLayer.report.inference?.model??'graph'}:{statisticalRunId:earth.spatialLayer.report.id,horizonDays:earth.spatialLayer.days}):{})};
  const options=body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
  if(url==='refresh')options.signal=AbortSignal.timeout(110000);
  else if(url==='status'||url.startsWith('events?')||url.startsWith('analysis?'))options.signal=AbortSignal.timeout(60000);
  const r=await fetch('/api/'+url,options),j=await r.json();
  if(!r.ok){if(r.status===401&&location.protocol==='https:')location.replace('/pair.html?expired=1');throw new Error(j.error??`HTTP ${r.status}`);}
  return j;
}
let toastTimer;function toast(message,error=false){clearTimeout(toastTimer);const el=$('#toast');el.textContent=message;el.className=error?'error':'';el.hidden=false;toastTimer=setTimeout(()=>el.hidden=true,6500);}
setupFigure({earth,getState:()=>state,toast});
const watchMaps=setupWatchMaps(earth,$('#forecast-list'));
const swarmBrowser=setupSwarmBrowser({earth,api,region:point=>watchMaps.region(point)?.name,toast});
const scientificButton=document.createElement('button');scientificButton.id='scientific-toggle';scientificButton.innerHTML='<svg class="orbit-icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-scientific"/></svg> <span>Scientific</span>';scientificButton.setAttribute('aria-label','Scientific rendering without cinematic effects');$('.globe-toolbar').prepend(scientificButton);
function scientificView(value){
 earth?.setScientific(value);
 earth?.depthPreview?.(visibleEvents(),state);
 scientificButton.classList.toggle('active',!!value);
 scientificButton.setAttribute('aria-pressed',String(!!value));
 document.documentElement.dataset.renderStyle=value?'scientific':'cinematic';
}
try{scientificView(localStorage.getItem('seismosphere-render-style')==='scientific');}catch{scientificView(false);}
scientificButton.disabled=!earth;scientificButton.onclick=()=>{scientificView(!earth.scientific);try{localStorage.setItem('seismosphere-render-style',earth.scientific?'scientific':'cinematic');}catch{}toast(earth.scientific?'Scientific view · unlit Earth, crisp markers, manual camera motion.':'Cinematic view restored.');};
function date(t,short=false){return new Date(t).toLocaleString('en-US',{timeZone:'UTC',month:'short',day:'2-digit',...(short?{}:{hour:'2-digit',minute:'2-digit',hour12:false})})+(short?'':' UTC');}
function age(t){const h=Math.max(0,(state.asOf-t)/3600000);return h<1?`${Math.floor(h*60)}m ago`:h<24?`${Math.floor(h)}h ago`:`${Math.floor(h/24)}d ago`;}
function visibleEvents(){if(state.future)return [];return state.events.filter(e=>e.time<=state.asOf&&e.time>=state.asOf-state.hours*3600000&&matchesEventFilter(e,state));}
function renderActivity(){const events=state.events.filter(e=>e.time<=state.asOf&&e.time>state.asOf-DAY),bins=Array(24).fill(0);events.forEach(e=>bins[Math.min(23,Math.floor((e.time-state.asOf+DAY)/3600000))]++);const max=Math.max(1,...bins);$('#activity-summary').innerHTML=`<div><strong>${events.length.toLocaleString()}</strong><small>CATALOG · LAST 24H</small></div><svg viewBox="0 0 144 40" role="img" aria-label="Hourly catalog event counts over the last 24 hours">${bins.map((n,i)=>`<rect x="${i*6}" y="${40-n/max*37}" width="3" height="${Math.max(1,n/max*37)}" rx="1" fill="${i>20?'#91ddc9':'#477b8d'}"/>`).join('')}</svg>`;}
function renderRadialDiscovery(events){const report=discoverRadialSpacing(events,{asOf:state.asOf,triggerDepth:state.analysis?.config.triggerDepth??state.status?.config.triggerDepth??300}),host=$('#radial-discovery');host.innerHTML=`<p class="muted">${esc(report.method)} ${esc(report.limitations)}</p><p>${report.testedSources} sources searched · ${report.results.length} geometric matches.</p>`+report.results.map((r,i)=>`<button class="secondary full" data-radial-result="${i}">${esc(r.source.place??r.source.id)} · ${r.spacingKm} km · ${r.occupiedRings} occupied rings · ${r.matchedEvents} events</button>`).join('');host.querySelectorAll('[data-radial-result]').forEach(button=>button.onclick=()=>{const r=report.results[Number(button.dataset.radialResult)];if(!earth)return;$('#research-dialog').close();selectEvent(r.source);earth.setXray(false);earth.radialSpacing.open(r.source,{...r,discovery:structuredClone(report)});});}
function renderSwarmSummary(){swarmBrowser(state.future?null:state.analysis);const rows=state.analysis?.swarms??[],n=v=>Number.isFinite(v)?v.toFixed(2):'unavailable';$('#swarm-summary').innerHTML=rows.length?rows.map((s,index)=>`<details class="evidence"><summary>${s.count} events · M${n(s.maxMagnitude)} max · ${s.center.lat.toFixed(2)}°, ${s.center.lon.toFixed(2)}°</summary>${!state.future&&earth?.relief?'<button class="secondary" data-swarm="'+index+'">Explore cluster in 3D ↗</button>':''}<p>Diameter: ${n(s.diameterKm)} km · approximate summed moment: ${Number.isFinite(s.moment)?s.moment.toExponential(3):'unavailable'} N m (Mw-equivalent assumption).<br>Centroid migration: ${n(s.migration?.distanceKm)} km · bearing ${n(s.migration?.bearingDegrees)}° clockwise from north.<br>Mean depth change: ${n(s.migration?.depthChangeKm)} km (positive = deeper).<br>Rate: ${n(s.rate?.earlyPerDay)} → ${n(s.rate?.latePerDay)} events/day · change ${n(s.rate?.changePerDay)} events/day.</p><p>${esc(s.migration?.method??'Migration unavailable for this saved result.')} ${esc(s.rate?.method??'Rate unavailable for this saved result.')}</p>${s.rate?`<p>Window: ${esc(new Date(s.rate.start).toISOString())} → ${esc(new Date(s.rate.end).toISOString())}</p>`:''}${s.assessment?`<h4>Target and route assessment</h4>${s.assessment.targets.length?s.assessment.targets.map(t=>`<p><strong>${esc(t.id)}</strong> · ${t.eventIds.length} overlapping events<br>${esc(t.assessment)}<br>Largest individual M${n(t.maxMagnitude)} · summed-moment equivalent M${n(t.equivalentMagnitude)} · frozen range M${n(t.frozenMagnitude.min)}–${n(t.frozenMagnitude.max)}.<br>Envelope-matching event IDs: ${t.matchingEventIds.length?t.matchingEventIds.map(esc).join(', '):'none'}.</p>`).join(''):'<p>No retained swarm members overlap an eligible frozen watch.</p>'}${s.assessment.movement.length?s.assessment.movement.map(m=>`<p>${esc(m.assessment)} Route ${esc(m.routeId)} · ${esc(m.provenance?.status??'illustrative')}.</p>`).join(''):'<p>No change between captured route waypoints in the two centroid windows.</p>'}${s.assessment.routeChanges?`<h4>Downstream target changes</h4><p>${s.assessment.routeChanges.added.length} newly reachable immediate endpoints · ${s.assessment.routeChanges.removed.length} no longer reachable · ${s.assessment.routeChanges.branches.length} shared-anchor branches.</p>${s.assessment.routeChanges.current.map(e=>`<p>Endpoint ${e.center.lat.toFixed(2)}°, ${e.center.lon.toFixed(2)}° · ${e.routeIds.map(esc).join(', ')} · ${esc(e.routeProvenance?.map(p=>p.status??'illustrative').join(', ')??'illustrative')}</p>`).join('')}${s.assessment.routeChanges.removed.map(e=>`<p>No longer reachable from the later centroid: ${e.center.lat.toFixed(2)}°, ${e.center.lon.toFixed(2)}° · ${e.routeIds.map(esc).join(', ')}.</p>`).join('')}<p class="muted">${esc(s.assessment.routeChanges.method)}</p>`:''}<p class="muted">${esc(s.assessment.limitations)}</p>`:''}<details><summary>${s.eventIds.length} source event IDs</summary><p>${s.eventIds.map(esc).join(', ')}</p></details></details>`).join(''):'<p class="muted">No qualifying descriptive bins in this analysis.</p>';}
const pageSize=100;
let eventPage=0,eventRows=[],listEvents=[],lastFilters='',inView=false,viewTimer;
const viewButton=document.createElement('button'),sortControl=$('#event-sort');
const viewHint='Limit the list to event centers in the current globe view. The map keeps all matching events.';
try{
  const order=localStorage.getItem('seismosphere-event-order');
  if([...sortControl.options].some(o=>o.value===order))sortControl.value=order;
}catch{}
viewButton.id='events-in-view';
viewButton.textContent='In view';
viewButton.setAttribute('aria-pressed','false');
viewButton.title=viewHint;
viewButton.setAttribute('aria-label','In view · limit the event list to the current globe view');
viewButton.disabled=true;
$('#event-filters').append(viewButton);
viewButton.onclick=()=>{
  inView=!inView;
  viewButton.setAttribute('aria-pressed',String(inView));
  viewButton.classList.toggle('active',inView);
  updateEventList(false,true);
};
function updateEventList(reveal=false,reset=false,fromCamera=false){
  const markers=earth?.surfaceMarkers;
  const ready=!!markers?.visiblePoints&&markers.layout===earth.points&&!state.future;
  viewButton.disabled=!ready&&!inView;
  const local=inView&&ready;
  viewButton.textContent=inView&&!ready?'Paused':'In view';
  viewButton.title=inView&&!ready?'Showing all matches until the surface markers return. Click to turn off In view.':viewHint;
  const events=local?eventsInView(markers.visiblePoints,markers.layout.userData.events,earth.labelBounds):listEvents;
  const filters=JSON.stringify([state.hours,state.search,state.filter,state.live,state.future,state.mode,local]);
  if(fromCamera&&filters===lastFilters&&events.length===eventRows.length){
    const previous=new Set(eventRows);
    if(events.every(e=>previous.has(e)))return;
  }
  const count=$('#event-count');
  count.textContent=events.length.toLocaleString();
  count.title=local?'In view out of '+listEvents.length.toLocaleString()+' matching catalog events':'Matching catalog events';
  earth?.depthPreview?.(events,state);
  eventRows=events.slice();
  sortEventRows();
  const index=reveal?eventRows.findIndex(e=>e.id===state.selectedEvent?.id):-1;
  const page=index>=0?Math.floor(index/pageSize):reset||filters!==lastFilters?0:eventPage;
  const focus=$('#event-rows .event-row:focus')?.dataset.event;
  renderEventPage(page,reset||filters!==lastFilters||page!==eventPage);
  if(local&&!events.length&&listEvents.length){
    $('#event-rows .empty').textContent='No matching markers in view. Rotate Earth or turn off In view.';
  }
  if(focus)($('#event-rows [data-event="'+CSS.escape(focus)+'"]')??viewButton).focus({preventScroll:true});
  lastFilters=filters;
  if(index>=0)revealEventRow();
}
function renderEventPage(page,resetScroll=true){
  const host=$('#event-list'),range=$('#event-page'),total=eventRows.length;
  const pageCount=Math.ceil(total/pageSize);
  eventPage=Math.max(0,Math.min(page,pageCount-1));
  $('.event-navigation').hidden=!total;
  if(range.dataset.total!==String(total)){
    range.dataset.total=total;
    range.innerHTML=Array.from({length:pageCount},(_,i)=>
      `<option value="${i}">${i*pageSize+1}–${Math.min(total,(i+1)*pageSize)}</option>`).join('');
  }
  range.value=eventPage;
  range.disabled=pageCount<=1;
  $('#event-prev').disabled=eventPage===0;
  $('#event-next').disabled=eventPage+1>=pageCount;
  const start=eventPage*pageSize;
  $('#event-rows').innerHTML=total?eventRows.slice(start,start+pageSize).map(e=>{
    const time=new Date(e.time).toISOString();
    return `<button class="event-row ${state.selectedEvent?.id===e.id?'selected':''}" aria-current="${state.selectedEvent?.id===e.id}" title="${esc(e.id)} · ${time}" data-event="${esc(e.id)}"><span style="--event-depth:${eventColor(e,'depth')};--event-ink:${eventColor(e,'magnitude')}" class="magnitude ${e.depth>300?'deep':e.depth>=70?'intermediate':''}"><i aria-hidden="true"></i>M${e.mag.toFixed(1)}</span><span class="event-info"><strong>${esc(e.place)}</strong><small><time datetime="${time}">${time.slice(11,16)} UTC</time> · ${Math.round(e.depth)} km ${e.depth>300?'· DEEP':''}${e.type&&e.type!=='earthquake'?' · '+esc(e.type):''}<span>${esc(age(e.time))}</span></small></span></button>`;
  }).join(''):state.future?'<div class="empty">Future view shows model watches. Move the timeline back to see observations.</div>':'<div class="empty">No events match this view.<br>Try a longer time window or another filter.</div>';
  if(resetScroll)host.scrollTop=0;
}
function revealEventRow(){
  const row=$('#event-rows .selected'),host=$('#event-list');
  if(!row||!host.clientHeight)return;
  const bounds=row.getBoundingClientRect(),panel=host.getBoundingClientRect();
  if(bounds.top<panel.top+$('.event-navigation').offsetHeight||bounds.bottom>panel.bottom)
    host.scrollTop+=bounds.top-panel.top-(host.clientHeight-bounds.height-$('.event-navigation').offsetHeight)/2;
}
function sortEventRows(){
  const field=sortControl.value;
  const score=field==='priority'?e=>e.mag+(e.depth>300?1.5:0)-(state.asOf-e.time)/DAY*.12:e=>e[field];
  eventRows.sort((a,b)=>score(b)-score(a)||b.time-a.time||a.id.localeCompare(b.id));
}
function renderEvents(reveal=false){
  const reset=$('#event-filter-reset');
  reset.hidden=!state.search&&state.filter==='all';
  reset.textContent=`Filtered events · ${[state.search&&`“${state.search}”`,state.filter==='deep'?'depth >300 km':state.filter==='significant'?'M4.5+':''].filter(Boolean).join(' · ')} · Clear filters ×`;
  renderSwarmSummary();
  const events=visibleEvents();
  earth?.quakeTour?.reconcile(events);
  renderRadialDiscovery(events);
  $('#observation-source').textContent=(state.status?.config.catalogProvider??'Catalog')+' observations';
  listEvents=events;
  if(earth)earth.viewFilters={hours:state.hours,search:state.search,filter:state.filter,mode:state.live?'live':state.mode};
  earth?.setEvents(events,state.asOf,state.playbackCutoff===state.asOf?state.mode:null,state.playing?state.frameMs:2000);
  earth?.checkVolcanoReply?.();
  if(inView)earth.surfaceMarkers.update();
  updateEventList(reveal);
  state.playbackCutoff=null;
  if(!reveal&&$('#event-section')&&state.selectedEvent){
    if(!events.some(e=>e.id===state.selectedEvent.id)){
      clearSelection({preserveMidpoint:$('#selection').hidden});
    }else if(!$('#selection').hidden){
      $('#event-section').drawSection?.();
      updatePointChoices();
    }
  }
}
sortControl.onchange=()=>{
  try{localStorage.setItem('seismosphere-event-order',sortControl.value);}catch{}
  sortEventRows();renderEventPage(0);
};
$('#event-page').onchange=e=>renderEventPage(Number(e.target.value));
$('#event-prev').onclick=()=>renderEventPage(eventPage-1);
$('#event-next').onclick=()=>renderEventPage(eventPage+1);
function visibleWatches(){
 const candidates=state.track?.candidates??state.analysis?.candidates??[];
 const active=state.future?futureWatches(candidates,state.issuedWatches,state.displayTime,state.asOf,state.status.config.catalogProvider):candidates;
 const rows=filterWatches(active,state.watchFilter);
 if(state.track||state.future||!frozenPreviews.size)return rows;
 return rows.map(f=>frozenPreviews.get(state.analysis.analysisId)?.get(f.key)??f);
}
// Compare the same physical location after switching targets. Rebuild the
// choices against the visible catalog so a refresh cannot issue a stale draft.
function updateCoverage(){
 const box=$('#watch-coverage');
 if(!box)return;
 const point=box.point??state.selectedEvent;
 const selected=state.selectedForecast;
 const rows=point&&earth?.forecastGroup.visible?coveringWatches(earth.forecasts,point):[];
 const current=rows.findIndex(({watch})=>selected&&(selected.id?watch.id===selected.id:watch.key===selected.key&&watch.asOf===selected.asOf));
 box.hidden=rows.length<=(current<0?0:1);
 if(box.hidden)return;
 const select=box.querySelector('select');
 const where=selected?'this point':'this epicenter';
 box.querySelector('span').textContent=rows.length+' '+(rows.length===1?'watch covers ':'watches cover ')+where;
 const lat=Math.abs(point.lat).toFixed(2)+'°'+(point.lat<0?'S':'N');
 const lon=Math.abs(point.lon).toFixed(2)+'°'+(point.lon<0?'W':'E');
 box.querySelector('small').textContent=lat+' · '+lon+' · spatial overlap only';
 const options=rows.map(({watch,km},i)=>{
   const name=earth.watchRegion?.(watch)??watch.region;
   const range='M'+watch.magnitude.min.toFixed(1)+'–'+watch.magnitude.max.toFixed(1);
   return new Option((i+1)+'. '+km.toFixed(1)+' km · '+name+' · '+range+' · '+(watch.id?'frozen':watch.tracked?'tracking':'draft'),String(i));
 });
 select.replaceChildren(...(current<0?[new Option('Choose a watch…','')]:[]),...options);
 select.value=current<0?'':String(current);
 select.onchange=()=>{
   if(select.value===''||!box.isConnected)return;
   const row=rows[Number(select.value)];
   if(!row||!earth.forecasts.includes(row.watch))return;
   selectForecast(row.watch,{compareAt:point});
   const next=$('#watch-coverage');
   if(!next.hidden)next.querySelector('select').focus({preventScroll:true});
 };
}
const coverageBox=`<label id="watch-coverage" hidden><span></span><select aria-label="Compare watches by distance to center"></select><small></small></label>`;
function updateSourcePaths(){
 const root=$('#source-paths'),event=state.selectedEvent;
 if(!root||!event||!earth)return;
 updateCoverage();
 const linked=sourceWatches(earth.forecasts??[],event);
 const all=sourceWatches(state.track?.candidates??state.analysis?.candidates??[],event);
 root.hidden=!linked.length;
 const compare=root.querySelector('[data-compare]');
 compare.hidden=linked.length<2||!!state.track;
 compare.textContent='Compare '+linked.length+' targets on Earth';
 function openComparison(previous,startTour=false){
   const revealSurface=startTour&&earth.deepFocus?.revealSurface;
   const request=linked.length>1?comparisonRequest(state.analysis,state.mode,event,linked):null;
   const copilot=!request||deviceRole==='viewer'?null:previous?.copilot??branchCopilot(api,request,state.status.config.aiProvider);
   copilot?.sync(request);
   if(earth.geology?.section||earth.geology?.curvedPath)earth.setXray(false);
   if(!earth.pathGroup.visible)$('#paths-toggle').click();
   if(!earth.forecastGroup.visible)$('#watches-toggle').click();
   earth.seekDepth(event.depth);
   if(earth.sourceTarget||event.depth<=300&&earth.pathGroup.children.some(line=>line.userData.sourceHighlight))renderForecasts();
   if(event.depth<=300)earth.highlightSourceForecasts(linked,event,null,true);
   compareBranches(earth,event,linked,{
     request,copilot,previous,startTour,revealSurface,
     inspect:watch=>selectForecast(watch,{framePath:true}),
     back:()=>{
       if(earth.xray)earth.focusDepth(event);else earth.focus(event,2.25);
       (compare.hidden?root.querySelector('select'):compare).focus();
     }
   });
 };
 compare.onclick=()=>openComparison();
 compare.startTour=()=>openComparison(null,true);
 compare.resume=openComparison;
 const trace=$('#event-cascade');
 trace.hidden=linked.length>0;
 if(!linked.length){
   trace.textContent=all.length?'Inspect filtered watch':'Trace model paths';
   trace.onclick=()=>{
     if(!state.analysis)return toast(loading?'Model watches are still loading.':'Refresh to load model watches.');
     if(all.length)selectForecast(all[0]);
     else toast('This event has no candidate under the current corridor and trigger rules.');
   };
   return;
 }
 const picker=root.querySelector('select'),status=root.querySelector('p');
 root.querySelector('label').textContent='Linked model targets · '+linked.length+(linked.length<all.length?' of '+all.length:'');
 picker.replaceChildren(new Option('Compare all visible paths',''));
 for(const [i,f] of linked.entries())picker.add(new Option((i+1)+'. '+f.region+' · '+f.modelMatch+'/100',String(i)));
 const selected=linked.indexOf(earth.sourceTarget);
 picker.value=selected===-1?'':String(selected);
 const target=selected===-1?linked[0]:linked[selected];
 const range='M'+target.magnitude.min.toFixed(1)+'–'+target.magnitude.max.toFixed(1);
 const midpoint=['midpoint','path-midpoint'].includes(target.kind);
 const motion=midpoint?'Midpoint':target.kind.replaceAll('-',' ');
 const provenance=target.routeId?' · '+(target.routeProvenance?.[0]?.status??'unverified route'):'';
 status.textContent=(selected===-1?'Top match · ':'')+range+' · '+motion+provenance+' · '+date(target.validFrom,true)+'–'+date(target.validUntil,true)+' UTC';
 if(!earth.pathGroup.visible||!earth.forecastGroup.visible)status.textContent+=' · Some layers hidden';
 function preview(watch){
   if(watch){
     if(!earth.pathGroup.visible)$('#paths-toggle').click();
     if(!earth.forecastGroup.visible)$('#watches-toggle').click();
   }
   if(watch&&(earth.geology?.section||earth.geology?.curvedPath))earth.setXray(false);
   const replay=watch&&earth.sourceTarget===watch;
   earth.routeHighlightStart=performance.now();
   renderForecasts(watch);
   if(watch&&!replay)earth.focusSourcePath(event,watch);
   else if(!watch&&earth.xray&&!earth.geology.section&&!earth.geology.curvedPath)earth.focusDepth(event);
 }
 picker.onchange=()=>preview(picker.value===''?null:linked[Number(picker.value)]);
 const play=root.querySelector('[data-trace]');
 play.textContent=selected===-1?'Trace top path':earth.reduced||earth.scientific?'Show path':'Replay path';
 play.onclick=()=>preview(target);
 root.querySelector('[data-target]').onclick=()=>selectForecast(target);
 root.querySelector('[data-target]').textContent=selected===-1?'Inspect top target':'Inspect target';
}
function trackLabel(f){
 const status=f.replayResult?.status;
 return status?'<b class="outcome" data-status="'+esc(status)+'">'+esc(status)+'</b>':'tracking';
}
function trackDetail(f){
 const result=f.replayResult,match=result?.event;
 return `<p>Historical test · ${trackLabel(f)}<br>Starting cutoff ${date(f.validFrom)}<br>${
   match?`M${match.mag.toFixed(1)} · ${esc(match.place)} · ${date(match.time)} · ${Math.round(result.spatialErrorKm)} km from target center`:
   esc(result?.reason??'Results appear when the watch closes.')
 }<br>Excluded from prospective scores.</p>${match?'<button class="secondary full" id="track-match">Inspect matching earthquake</button>':''}`;
}
function renderTrack(watches){
 const button=$('#track-watches'),track=state.track;
 const end=state.analysis.candidates[0]?.validUntil;
 button.hidden=!track&&(state.live||state.future||!end||end>Date.now()||!watches.length);
 $('#issue-all').hidden=!!track;
 if(!track){
   button.textContent='Play & test watches';
   return;
 }
 const elapsed=Math.round((state.analysis.asOf-track.asOf)/3600000);
 const hits=watches.filter(f=>f.replayResult?.status==='HIT').length;
 const scored=watches.filter(f=>f.replayResult&&f.replayResult.status!=='AMBIGUOUS').length;
 button.textContent=(state.analysis.asOf>=track.end?
   (scored?hits+' hits / '+scored+' scored':'Incomplete coverage'):
   elapsed+' / '+track.hours+' h')+' · Exit test';
}
function updateBranchSources(watches){
 const sources=$('#branch-sources');
 if(earth&&sources){
   const groups=state.future||state.track?[]:branchSources(watches,state.events,state.asOf);
   sources.hidden=!groups.length;
   sources.replaceChildren(new Option('Compare paths by source…',''));
   for(const {event,count} of groups){
     const older=event.time<state.asOf-state.hours*3600000;
     sources.add(new Option(count+' targets · M'+event.mag.toFixed(1)+' · '+event.place+' · '+Math.round(event.depth)+' km'+(older?' · expand to 30d':''),event.id));
   }
   sources.onchange=()=>{
     const event=groups.find(g=>g.event.id===sources.value)?.event;
     if(!event)return;
     if(event.time<state.asOf-state.hours*3600000){
       state.hours=720;$('#event-window').value='720';
     }
     if(!visibleEvents().some(e=>e.id===event.id)){
       state.filter='all';state.search='';$('#event-search').value='';filterUI();
       toast('Cleared event filters to show the selected source.');
     }
     selectEvent(event);
     $('#source-paths [data-compare]')?.click();
   };
 }
}
function renderForecasts(sourceTarget=null){
 const previousMap=earth?.branchView;
 let resume=false;
 if(previousMap&&state.live&&state.selectedEvent===previousMap.event&&!$('#selection').hidden){
   const current=sourceWatches(visibleWatches(),state.selectedEvent);
   resume=!!earth.depthFrame?.comparison&&current.length===previousMap.watches.length&&
     previousMap.watches.every(f=>refreshedTarget(current,state.selectedEvent,f));
   if(!resume)toast('Linked watches changed. Review the updated source paths.');
 }
 previousMap?.close(resume);
 $('#match-shortcut').classList.toggle('outside-live',!state.live);
 const a=state.analysis;if(!a)return;const watches=visibleWatches();renderTrack(watches);$('#watch-filter-status').textContent=watchFilterText(state.watchFilter);$('#watch-filter-reset').hidden=!state.watchFilter;const selector=$('#watch-magnitude');selector.querySelector('[data-custom]')?.remove();const value=state.watchFilter?.magnitude;selector.value=value!==undefined&&!state.watchFilter.inclusive&&[5,6,7].includes(value)?String(value):'';if(state.watchFilter&&selector.value===''){const option=new Option(watchFilterText(state.watchFilter),'custom');option.dataset.custom='true';option.disabled=true;selector.add(option);selector.value='custom';}$('#forecast-count').textContent=watches.length;$('#forecast-list').innerHTML=watches.length?watches.map((f,i)=>`<button class="forecast-row ${(state.selectedForecast?.id??state.selectedForecast?.key)===(f.id??f.key)?'selected':''}" data-forecast="${esc(f.id??f.key)}"><canvas width="144" height="144" aria-hidden="true"></canvas><div class="row-title"><strong>${esc(f.region)}</strong><span class="match" aria-label="Model match ${f.modelMatch} out of 100">${f.modelMatch}<small>/100</small></span></div><div class="row-detail"><span>M${f.magnitude.min.toFixed(1)}–${f.magnitude.max.toFixed(1)}</span><span title="${new Date(f.validFrom).toISOString()} – ${new Date(f.validUntil).toISOString()}">${date(f.validFrom,true)} – ${date(f.validUntil,true)}</span></div><div class="score-bar"><i style="width:${f.modelMatch}%"></i></div><div class="kind">${f.radiusKm} km · ${esc(f.kind.replaceAll('-',' '))} · ${f.tracked?trackLabel(f):f.id?'frozen':'draft'}</div></button>`).join(''):state.future?'<div class="empty">No matching watches cover this time.</div>':'<div class="empty">No watches match this view. Reset the filter to see all generated drafts.</div>';$('#issue-all').disabled=deviceRole==="viewer"||state.issuing||!watches.length||state.future;$('#issue-all').innerHTML=state.watchFilter?'Freeze visible watches + controls <span>↗</span>':'Freeze watches + controls <span>↗</span>';const displayTime=state.future?state.displayTime:state.asOf;
 watchMaps.bind(watches);
 if(watches.length&&watches.every(f=>f.id)){
   $('#issue-all').disabled=true;
   $('#issue-all').textContent='Visible watches frozen';
 }
 updateBranchSources(watches);
 liveEvents.repaint();
 drawTimeline();
 const fieldDrafts=state.track?filterWatches(a.candidates,state.watchFilter):state.future?filterWatches(a.candidates.filter(f=>f.validFrom<=displayTime&&displayTime<f.validUntil),state.watchFilter):watches;
 const selected=state.selectedForecast,prior=earth?.watchInspection;
 earth?.setForecasts(watches,displayTime,fieldDrafts,state.future);
 earth?.corridors?.load(state.track?state.track.routeVersion:a.routeVersion,state.status?.routes);
 if(selected&&earth){
   earth.highlightForecast(selected,true,state.future?[]:replaySources(selected));
   if(prior?.forecast===selected&&prior.tracing)earth.watchInspection.tracing=true;
   if(!state.future&&prior?.forecast===selected&&prior.source)earth.showWatchSource(prior.source);
   if(prior?.forecast===selected&&prior.probe)earth.showWatchProbe(prior.probe);
   earth.watchInspection.inspect=()=>{
     if(state.selectedForecast!==selected)return;
     if(earth.mobile)$('[data-mobile="earth"]').click();
     if(!$('#watch-target')){selectForecast(selected,{replayed:!!selected.replayed});return;}
     $('#selection').hidden=false;
     $('.close-selection').focus({preventScroll:true});
   };
   const notice=$('#watch-snapshot');
   if(notice)notice.hidden=selected.asOf===state.asOf;
   updateCoverage();
 }else{
   earth?.highlightSourceForecasts(watches,state.selectedEvent,sourceTarget);
   updateSourcePaths();
   // Keep a comparison open through a live refresh only when all sources
   // and target geometries still agree. Use the freshly scored records.
   if(resume)$('#source-paths [data-compare]')?.resume(previousMap);
 }
 const routeNote=$('#watch-route-cutoff');
 if(state.track){
   routeNote.hidden=false;
   routeNote.textContent='Targets from '+date(state.track.asOf)+' · unsaved replay';
   return;
 }
 routeNote.hidden=state.live||state.future||state.mode!=='strict';
 if(!routeNote.hidden)routeNote.textContent=a.routeVersion?'Route revision at cutoff · '+a.routeVersion.slice(0,12):'No routes had been saved by this cutoff.';
}
function updateTime(){resolutionHistory?.sync();if(!state.live)$('.event-panel h2').firstChild.textContent=state.future?'Observations ':'Historical events ';document.body.classList.toggle('replaying',!state.live);const display=state.future?state.displayTime:state.asOf;earth?.setSunlight(display);$('#timeline-slider').value=Math.round((display-timelineBase(state))/3600000);$('#timeline-slider').setAttribute('aria-label',state.timelineAnchor?'Timeline hours relative to replay cutoff':'Timeline hours relative to now');$('#timeline-slider').setAttribute('aria-valuetext',new Date(display).toISOString());$('#timeline-time').textContent=timelineDate(display);$('#timeline-time').title=new Date(display).toISOString();if(!state.live)$('#timeline-mode').textContent=state.future?'FUTURE · HYPOTHESES ONLY':state.mode==='strict'?'STRICT OBSERVATION REPLAY':'REVISED-CATALOG REPLAY';$('#scene-subtitle').textContent=state.live?'Global seismic activity, in depth.':state.future?'Future view contains model hypotheses only.':`Earth as of ${date(state.asOf)}`;$('[data-hours="0"]').textContent=state.timelineAnchor?'CUTOFF':'NOW';drawTimeline();}
function timelineDate(time){
 return state.timelineAnchor?new Date(time).toISOString().slice(0,16).replace('T',' '):date(time);
}
function timelineActivity(events,asOf,anchor,size){
 const start=anchor-30*DAY,span=40*DAY,bins=new Uint32Array(size),peaks=new Float64Array(size).fill(-Infinity);
 const strongest=[],deepest=[];
 let max=1,count=0;
 for(const event of events){
   if(event.type!=='earthquake'||event.time<start||event.time>asOf||event.time>start+span)continue;
   const i=Math.max(0,Math.ceil((event.time-start)/span*bins.length)-1);
   max=Math.max(max,++bins[i]);count++;
   if(event.mag>peaks[i]||event.mag===peaks[i]&&event.time>strongest[i]?.time){
     peaks[i]=event.mag;strongest[i]=event;
   }
   if(event.depth>300&&(!deepest[i]||event.depth>deepest[i].depth||event.depth===deepest[i].depth&&event.time>deepest[i].time))deepest[i]=event;
 }
 const from=Math.max(0,(asOf-30*DAY-start)/span*size);
 const to=Math.max(0,Math.min(size,(asOf-start)/span*size));
 return {bins,peaks,max,count,from,to,strongest,deepest};
}
let timelineCache;
function drawTimeline(){
 const chart=$('#timeline-activity'),slider=$('#timeline-slider');
 const anchor=timelineBase(state);
 const size=chart.clientWidth<300?40:chart.clientWidth<600?120:240;
 // Selection and display-time changes leave the observation histogram intact.
 const key=[state.events,state.asOf,anchor,size,state.analysis,state.issuedWatches,state.ledgerLoaded,
   state.watchFilter,state.track,state.status?.config.catalogProvider,state.live,state.future];
 if(timelineCache&&key.every((value,i)=>value===timelineCache.key[i])){
   if(state.future&&timelineCache.time!==state.displayTime){
     timelineCache.time=state.displayTime;
     updateWindows(timelineCache.schedule);
   }
   return;
 }
 const activity=timelineActivity(state.events,state.asOf,anchor,size);
 const {bins,max,count,from,to}=activity;
 const schedule=watchWindows(state,anchor);
 timelineCache={key,time:state.displayTime,schedule};
 updateWindows(schedule);
 timeControls.chart({...activity,anchor,schedule});
 timelinePeaks.update(activity,anchor);
 const bars=Array.from(bins,(n,i)=>n?`M${i+.5},20v-${(18*Math.sqrt(n/max)).toFixed(1)}`:'').join('');
 chart.setAttribute('viewBox','0 0 '+size+' 20');
 chart.innerHTML=`<path stroke="#4398be" opacity=".24" stroke-width="18" d="M${from},11H${to}"/>
   <defs><linearGradient id="quake-bars" x1="0" x2="0" y1="0" y2="1">
     <stop stop-color="#b6faff"/><stop offset=".45" stop-color="#55c9f7"/><stop offset="1" stop-color="#2275aa"/>
   </linearGradient></defs>
   <path stroke="url(#quake-bars)" stroke-width=".67" d="${bars}"/>
   ${schedule?windowBands(schedule,size):''}
   <path stroke="#fff" opacity=".7" stroke-width=".35" d="M${size*.75},0V20"/>`;
 const description=count.toLocaleString()+' earthquakes in the loaded part of the timeline. Each bar covers '+960/size+' hours. Height uses square root scaling.'+
   (schedule?' Future bands show filtered active hypotheses on a separate linear count scale. Amber for frozen watches and violet for drafts.':'');
 chart.setAttribute('aria-label',description);
 slider.setAttribute('aria-description',description);
 $('.timeline-caption span:first-child').textContent='EARTHQUAKES · '+960/size+'H BINS · √COUNT';
 const legend=$('.timeline-caption span:last-child');
 if(schedule)legend.innerHTML='<b data-frozen>● FROZEN</b> &nbsp; <b data-drafts>● DRAFTS</b>';
 else legend.textContent=state.timelineAnchor?'AFTER CUTOFF →':'HYPOTHESES ONLY →';
}
let renderFeedDetails;
function inspectCatalogEvent(row){
 if(!visibleEvents().some(e=>e.id===row.id)){
   if(row.time<state.asOf-state.hours*3600000){
     state.hours=720;$('#event-window').value='720';
   }
   state.search='';state.filter='all';$('#event-search').value='';filterUI();
   toast('Cleared event filters to show the selected earthquake.');
 }
 selectEvent(row);
}
const activityPanel=setupActivityPanel({earth,state,region:p=>watchMaps.region(p)?.name,selectEvent:inspectCatalogEvent});
function renderCatalogBadge(failed=!!state.catalogError){
 const feed=state.status?.feed??{},imported=state.status?.config.catalogProvider==='EMSC';
 const cached=Number.isFinite(feed.fetchedAt);
 const badge=$('#feed-status');
 let label;
 if(state.future)label='MODEL VIEW';
 else if(!state.live)label='REPLAY';
 else if(imported)label='IMPORTED · EMSC';
 else if(catalogSyncing)label=cached?'SYNCING · CACHED':'SYNCING CATALOG';
 else if(failed||feed.status==='stale')label=cached?'CACHED · SYNC FAILED':'SYNC FAILED';
 else if(freshCatalog(feed))label='LIVE DATA';
 else label=cached?'CACHED · USGS':feed.status==='stale'?'SYNC FAILED':'CONNECTING';
 badge.className='status '+(label==='LIVE DATA'?'':'stale');
 if(badge.textContent?.trim()!==label)badge.innerHTML=`<i></i> ${label}`;
 badge.title=imported?'Imported EMSC catalog':cached?`Last successful USGS sync: ${new Date(feed.fetchedAt).toISOString()}`:'No successful USGS sync recorded';
 if(state.live){
  const live=label==='LIVE DATA';
  const title=$('.event-panel h2'),mode=$('#timeline-mode');
  if(title)title.firstChild.textContent=live?'Live events ':imported?'Imported events ':cached?'Saved events ':'Events ';
  if(mode)mode.textContent=live?'LIVE CATALOG':imported?'IMPORTED':cached?'SAVED CATALOG':'CONNECTING';
 }
 activityPanel(label);
 renderFeedDetails?.(label);
}
function updateStatus(s){
 state.status=s;
 renderCatalogBadge();
 const feed=s.feed,imported=s.config.catalogProvider==='EMSC';
 $('#updated-time').textContent=!state.live?'Cutoff '+date(state.asOf):imported?'Historical catalog':Number.isFinite(feed.fetchedAt)?date(feed.fetchedAt):'Awaiting first sync';
 $('#catalog-health').textContent=`${s.config.catalogProvider} · ${s.catalogCount.toLocaleString()} associated events · ${s.integrity.valid?'ledger verified':'integrity error'}`;$('#brain-label').textContent=s.config.aiProvider==='ollama'?'LOCAL AI':s.config.aiProvider==='codex'?'ASTRA':'RULE ENGINE';if($('#research-dialog').open)inventory();}
let loadPending=null;
function catalogViewKey(){
 return JSON.stringify([state.live,state.mode,state.live?null:state.asOf,state.track?.analysisId]);
}
function load({previewOnly=false,afterPending=false}={}){
 if(loadPending){
  if(afterPending)reloadQueued=true;
  return loadPending;
 }
 // If navigation overtakes a catalog request, fetch the latest view before resolving.
 loadPending=(async()=>{
  let result;
  do {
   reloadQueued=false;
   result=await loadWorkspace(catalogViewKey(),previewOnly);
   previewOnly=false;
  }while(result===null||reloadQueued);
  return result;
 })().finally(()=>{loadPending=null;});
 return loadPending;
}
function inspectSource(event,tour){
 if(!earth)return inspectCatalogEvent(event);
 if(earth.geology?.section||earth.geology?.curvedPath||earth.depthFrame?.overlap){
   earth.surfaceMarkers?.inspector.close();
   earth.setXray(false);
 }
 if(event.depth<=300&&!earth.xray)earth.setXray(true);
 inspectCatalogEvent(event);
 if(event.depth<=300)earth.focusDepth(event);
 if(!tour)return;
 const count=sourceWatches(visibleWatches(),event).length;
 if(count&&!state.track)$('#source-paths [data-compare]')?.startTour();
 else if(count)$('#source-paths [data-trace]')?.click();
}
const liveEvents=setupLiveEvents({
 getState:()=>state,
 selectEvent:inspectSource,
 targets:event=>earth?sourceWatches(visibleWatches(),event).length:0,
 onArrivals:events=>earth?.pulseArrivals(events)
});
let loading=false,reloadQueued=false;
async function loadWorkspace(key,previewOnly=false){
 if(!state.live)activityPanel('REPLAY');
 loading=true;
 let preview=false;
 try{
  const cutoff=state.live?Date.now():state.asOf;
  const qs=`asOf=${cutoff}&mode=${state.mode}`;
  const observations=Promise.all([api('events?'+qs),api('status')]).then(([catalog,status])=>{
   // Bind freshness to the events response even if a refresh landed between GETs.
   if(catalog.feed)status.feed=catalog.feed;
   if(catalog.catalogProvider&&catalog.catalogProvider!==status.config.catalogProvider)
    throw Error('Catalog provider changed during refresh. Reload the workspace.');
   return [catalog,status];
  });
  // On first launch, draw observations before the slower watch calculation.
  // Subsequent loads replace existing watches and their catalog together.
  if(state.live&&!state.analysis){
   const [catalog,status]=await observations;
   if(catalogViewKey()!==key)return null;
   state.asOf=cutoff;
   state.events=catalog.events;
   updateStatus(status);
   renderEvents();renderActivity();updateTime();
   preview=true;
   if(previewOnly)return true;
  }
  const [[catalog,status],analysis]=await Promise.all([observations,api('analysis?'+qs+(state.track?'&track='+state.track.analysisId:''))]);
  if(catalogViewKey()!==key)return null;
  state.asOf=analysis.asOf;
  state.events=catalog.events;
  state.analysis=analysis;
  if(state.live&&(state.catalogFailureAt==null||status.feed?.fetchedAt>state.catalogFailureAt)){
   state.catalogError=null;
   state.catalogFailureAt=null;
  }
  if(!preview)updateStatus(status);
  else renderCatalogBadge();
  if(state.track)state.track.candidates.forEach((f,i)=>{f.replayResult=analysis.results[i];});
  for(const forecast of analysis.candidates)previewIds.set(forecast.key,analysis.analysisId);
  while(previewIds.size>256)previewIds.delete(previewIds.keys().next().value);
  if(preview){
   renderSwarmSummary();
  }else{
   renderEvents();renderActivity();updateTime();
  }
  if(state.selectedEvent&&state.live&&$('#event-section')&&!$('#selection').hidden)refreshEventInspection();
  renderForecasts(earth?.sourceTarget?refreshedTarget(visibleWatches(),state.selectedEvent,earth.sourceTarget):null);
  earth?.instruments?.update();earth?.mechanisms?.update();earth?.volcanoes?.update();
  earth?.cratons?.update();earth?.geodesy?.update();liveEvents.update();
  sequences.update();
  if(!frameCover.hidden){
    const reveal=()=>{
      if(catalogViewKey()!==key||state.analysis!==analysis)return;
      frameCover.hidden=true;
      $('#workspace').removeAttribute('data-rewinding');
    };
    if(earth){earth.onReplayDraw=reveal;earth.needsFrame=true;}
    else reveal();
  }
  return true;
 }catch(error){
  if(catalogViewKey()!==key)return null;
  if(!frameCover.hidden)frameCover.textContent='Replay unavailable. Select another time or Go live.';
  if(state.live){
   state.catalogError=error.message;
   renderCatalogBadge();
  }
  if(state.playing)setTimelinePlaying(false);
  if(preview)$('#forecast-list').textContent='Model watches unavailable. Refresh to retry.';
  toast(error.message,true);
  return false;
 }finally{loading=false;}
}
function showSelection(html){const panel=$('#selection'),origin=document.activeElement,originSelector=state.selectedEvent?`[data-event="${CSS.escape(state.selectedEvent.id)}"]`:state.selectedForecast?`[data-forecast="${CSS.escape(state.selectedForecast.id??state.selectedForecast.key??'')}"]`:null;panel.innerHTML=`<div class="selection-header"><span>EARTH INSPECTION</span><button class="close-selection icon-btn" aria-label="Close selection">×</button></div>${html}`;panel.hidden=false;panel.scrollTop=0;panel.setAttribute('aria-label','Selected earthquake or model watch');
const replay=panel.querySelector('[data-replay-result]');
if(!state.live&&panel.querySelector('.catalog-event,.watch-inspection')){
 const live=document.createElement('button');
 live.className='selection-live secondary';live.textContent='Go live';
 live.onclick=()=>$('#go-live').click();
 panel.querySelector('.close-selection').before(live);
}
if(replay&&(earth.reduced||earth.scientific))replay.textContent='Refocus result';
const close=()=>{earth?.branchView?.close();panel.hidden=true;const target=origin?.isConnected&&origin!==document.body?origin:originSelector?document.querySelector(originSelector):null;(target?.getClientRects().length?target:earth?.renderer.domElement)?.focus();};panel.querySelector('.close-selection').onclick=close;panel.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}};}
let midpointA=null;
$('#selection').addEventListener('click',async e=>{
  if(e.target.closest('[data-replay-result]')){earth.replayAssessment();return;}
  if(e.target.id!=='midpoint-select')return;
  if(!midpointA){midpointA=state.selectedEvent;toast('First endpoint saved. Select another event, then choose Calculate midpoint.');$('#selection').hidden=true;return;}
  try{const r=await api('midpoint',{a:midpointA.id,b:state.selectedEvent.id,asOf:state.asOf,mode:state.mode});earth?.showMidpoint(r.a,r.b,r.midpoint);showSelection(`<span class="eyebrow">GEODESIC GEOMETRY · NOT A FORECAST</span><h2>Between two observations</h2><div class="numbers"><div><strong>${r.midpoint.lat.toFixed(2)}°</strong><small>LATITUDE</small></div><div><strong>${r.midpoint.lon.toFixed(2)}°</strong><small>LONGITUDE</small></div><div><strong>${Math.round(r.distanceKm)}</strong><small>ENDPOINT DISTANCE · KM</small></div></div><p class="muted">A: M${r.a.mag.toFixed(1)} · ${esc(r.a.place)}<br>B: M${r.b.mag.toFixed(1)} · ${esc(r.b.place)}</p><h3>Equal geodesic distance</h3><p class="muted">${Math.round(r.distanceKm/2)} km from each endpoint.<br><br>${esc(r.method)}</p>`);midpointA=null;}catch(err){toast(err.message,true);}
});
const selectionObserver=new MutationObserver(()=>{if(state.selectedEvent&&!$('#midpoint-select')&&$('#event-cascade')){$('#selection').insertAdjacentHTML('beforeend',`<button id="midpoint-select" class="secondary full" style="margin-top:9px">${midpointA?'Calculate midpoint with first endpoint':'Use as first midpoint endpoint'}</button>`);}});selectionObserver.observe($('#selection'),{childList:true});
function updateDepthReadout(){
 const note=$('#event-projection');
 if(!earth||!note)return;
 const section=earth.geology?.section||earth.geology?.curvedPath;
 const replay=$('#replay-depth');
 if(replay){
   replay.hidden=!!section||!earth.xray;
   replay.textContent=earth.reduced||earth.scientific?'Refocus':'Replay depth';
   const scrub=$('#probe-depth');
   scrub.parentElement.hidden=replay.hidden||earth.selected?.depth*earth.depthScale>6371.0088*.96;
   earth.onDepthProgress(earth.deepFocus?.progress??earth.probeFraction??1);
 }
 const clamped=earth.selected?.depth*earth.depthScale>6371.0088*.96;
 note.textContent=section?'Section projection · true depth':earth.xray?
  'X-ray · '+(earth.depthScale===1?'true depth':earth.depthScale+'× exaggerated depth')+(clamped?' · position clamped near core':''):'Surface projection · epicenter';
 $('#inspect-depth').setAttribute('aria-pressed',String(earth.xray&&!section));
 $('#inspect-depth').textContent=earth.xray&&!section?'Surface view':'Inspect depth';
 $('#inspect-scale').value=String(earth.depthScale);
 $('#inspect-scale').disabled=!!section;
 const shell=$('#inspect-shell'),band=earth.depthShell?.evidence;
 if(shell){
   shell.disabled=!!section;
   if(band)note.textContent+=' · Depth band '+band.center+' ± '+band.halfWidth+' km';
 }
}
if(earth){
 earth.onDepthChange=updateDepthReadout;
 earth.onDepthProgress=value=>{
   const scrub=$('#probe-depth');
   if(!scrub)return;
   $('#depth-track').style.setProperty('--progress',value);
   scrub.value=value*Number(scrub.max);
   $('#event-section')?.showProbe?.(scrub.parentElement.hidden?null:scrub.valueAsNumber);
   const text=scrub.valueAsNumber.toFixed(1)+' km';
   scrub.setAttribute('aria-valuetext',text);
   scrub.parentElement.querySelector('strong').textContent=text+(earth.depthScale>1?' · '+earth.depthScale+'× view':' · 1×');
 };
}
function refreshEventInspection(){
 const event=state.events.find(row=>row.id===state.selectedEvent.id);
 if(!event){clearSelection();return;}
 const changed=['lat','lon','depth','mag','type','time','place','status','magType','observedAt'].some(key=>event[key]!==state.selectedEvent[key]);
 if(changed){selectEvent(event,state.pointIds);return;}
 $('#selection .deep-context')?.remove();
 if(event.depth>300)void showDeepContext(event,{earth,getState:()=>state,selectForecast,autoSlabs:!earth.geology.features||!!earth.geology.loading});
}
function updatePointChoices(){
 const picker=$('#point-choices');
 if(!picker||!state.selectedEvent)return;
 const rows=new Map(listEvents.map(row=>[row.id,row]));
 // Keep the original screen pick order but always resolve against current
 // revisions and remove anything that has since left the visible catalog.
 const choices=state.pointIds.map(id=>rows.get(id)).filter(Boolean);
 const index=choices.findIndex(row=>row.id===state.selectedEvent.id);
 if(choices.length<2||index<0){picker.remove();return;}
 const select=picker.querySelector('select');
 picker.querySelector('span').textContent=`Near original pick · ${index+1} of ${choices.length}`;
 select.replaceChildren(...choices.map((row,i)=>{
   const utc=new Date(row.time).toISOString().slice(5,19).replace('T',' ');
   const type=row.type==='earthquake'?'':(row.type??'Unknown')+' · ';
   return new Option(`${i+1}. ${type}M${row.mag.toFixed(1)} · ${row.depth.toFixed(1)} km · ${utc} UTC · ${row.place} · ${row.id}`,row.id);
 }));
 select.value=state.selectedEvent.id;
 select.onchange=()=>{
   const row=listEvents.find(r=>r.id===select.value);
   if(!row)return;
   selectEvent(row,state.pointIds);
   $('#point-choices select')?.focus({preventScroll:true});
 };
}
function selectEvent(e,pointIds=[]){
 earth?.quakeTour?.stop();
 earth?.branchView?.close();
 earth?.sourcePulse?.close();
 if(earth)earth.volcanoFocus=null;
 state.pointIds=pointIds;
 if(earth?.mobile)$('[data-mobile="earth"]').click();
 setTimelinePlaying(false);state.selectedEvent=e;state.selectedForecast=null;earth?.selectEvent(e,{keepZoom:pointIds.length>1||inView&&eventRows.includes(e)});$('#xray-toggle').classList.toggle('active',earth?.xray);$('#xray-toggle').setAttribute('aria-pressed',String(earth?.xray));sound?.selected(e);renderEvents(true);renderForecasts();showSelection(`<div class="catalog-event"><span class="eyebrow">${esc((e.type??'unknown event').toUpperCase())} · ${esc(e.provider)}</span>
 <h2>${esc(e.place)}</h2>
 <div class="event-measures"><b>M${e.mag.toFixed(1)} <small>${esc(e.magType.toUpperCase())}</small></b><b>${e.depth.toFixed(1)} km</b><span>${e.depth>300?'Deep':e.depth>=70?'Intermediate':'Shallow'}</span></div>
 <p class="event-origin">${date(e.time)} · ${e.lat.toFixed(3)}°, ${e.lon.toFixed(3)}°</p>
 ${earth?inspectionRuler(e.depth):''}
 ${earth&&e.type==='earthquake'&&e.depth>=0&&e.depth<=800&&!state.future&&deviceRole!=='viewer'?'<button class="secondary full" id="event-rays">Trace seismic rays in 3D ↗</button>':''}
 ${earth?.geology?`<section id="event-section">
  <div class="section-heading"><h3>Cross-section</h3><button data-bearing="90" aria-label="West to east">W–E</button><button data-bearing="0" aria-label="South to north">S–N</button></div>
  <button type="button" class="section-turn secondary full" aria-expanded="false" aria-controls="section-orientation">Rotate profile on Earth</button>
  <div id="section-orientation" hidden>
    <small>Tap Earth to aim from the epicenter</small>
    <label>Direction<input type="range" min="0" max="359" value="90" aria-label="Profile bearing clockwise from north"><output>90°</output></label>
    <label>Width ±<input type="range" min="10" max="500" value="100" step="10" aria-label="Profile half-width in kilometers"><output>100 km</output></label>
    <div><span>Start</span><span>End</span><button type="button">Fit area</button></div>
  </div>
  <div class="section-plot"></div>
  <div class="section-scale"><button type="button" data-depth-range hidden>Full depth</button><span></span></div>
  <details class="section-sources"><summary>Profile data &amp; scale</summary><p class="section-description"></p></details>
  <select aria-label="Other events in this cross-section"></select>
  <button class="open-cutaway secondary full">Open 3D cutaway ↗</button>
 ${earth.slabSurfaces&&e.type==='earthquake'?'<div id="event-slab"><select aria-label="Slab2 regional model" hidden></select><button class="secondary full">Compare with Slab2 ↗</button><p class="watch-note" role="status" hidden></p></div>':''}
 </section>`:''}
 ${earth?.lithosphere&&e.type==='earthquake'&&e.depth>=0?'<button class="secondary full" id="event-mantle">Fly to hypocenter · 1× ↗</button>':''}
 ${e.type==='earthquake'&&['EMSC','USGS'].includes(e.provider)?'<button class="secondary full" id="event-reports">Compare with '+(e.provider==='EMSC'?'USGS':'EMSC')+' ↗</button>':''}
 ${coverageBox}
 ${earth?'<section id="source-paths" hidden><button type="button" class="secondary full" data-compare hidden></button><label for="source-target"></label><select id="source-target"></select><p role="status"></p><div><button class="secondary" data-trace>Trace top path</button><button class="secondary" data-target>Inspect target</button></div></section>':''}
 ${pointIds.length>1?'<label id="point-choices"><span></span><select></select></label>':''}
 ${earth?.geology?` <div class="event-view"><button id="inspect-depth" class="secondary"></button><select id="inspect-scale" aria-label="Globe depth scale">${$('#depth-scale').innerHTML}</select></div>
 <p id="event-projection" role="status"></p>
 <button id="inspect-shell" class="secondary full">Explore this depth on Earth</button>
 ${earth.relief?'<button id="terrain-block" class="secondary full">Explore 3D terrain ↗</button><button id="inspect-terrain" class="secondary full">Zoom to epicenter terrain</button><p id="terrain-reading" role="status" class="watch-note" hidden></p>':''}
 <button class="secondary full" id="end-inspection">Clear selection</button>`:depthRuler(e.depth)}
 <p class="muted">Catalog ID · ${esc(e.sourceId)} · ${esc(e.status)}<br>Observed here · ${date(e.observedAt)}</p></div>
 <div class="selection-actions">${earth?'<button id="event-replay" class="secondary">Replay at event time</button>':''}${earth&&Number.isFinite(e.observedAt)?'<button id="event-observed-replay" class="secondary">Replay when observed here</button>':''}<button id="event-cascade" class="secondary">Trace model paths</button><button id="event-radial" class="secondary">Inspect radial spacing</button>${e.url&&/^https:\/\/earthquake\.usgs\.gov\//.test(e.url)?`<a class="secondary" href="${esc(e.url)}" target="_blank" rel="noreferrer">USGS event ↗</a>`:''}</div>`);$('#event-radial').onclick=()=>earth?.radialSpacing?.open(e);if(earth)updateSourcePaths();else $('#event-cascade').onclick=()=>{const watch=sourceWatches(visibleWatches(),e)[0];if(watch)selectForecast(watch);else toast('No linked watch in this view.');};const replay=$('#event-replay'),observedReplay=$('#event-observed-replay');
 updatePointChoices();
 const rays=$('#event-rays');
 if(rays)rays.onclick=async()=>{
   const context={event:e,api,earth,asOf:state.live?Date.now():state.asOf,mode:state.mode};
   try{const {openRays}=await import('./rays.js');if(rays.isConnected)openRays(context);}
   catch(error){toast(error.message,true);}
 };
 const reports=$('#event-reports');
 if(reports)reports.onclick=()=>catalogLinks.inspect(e);
 const slab=$('#event-slab');
 if(slab)earth.slabSurfaces.linkEvent(slab,e);
 const fly=$('#event-mantle');
 if(fly)fly.onclick=async()=>{
   fly.disabled=true;
   try{await earth.lithosphere.enterMantle(null,e.id);}
   catch(error){toast(error.message,true);}
   finally{fly.disabled=false;}
 };
 const terrain=$('#inspect-terrain');
 if(terrain)$('#terrain-block').onclick=()=>openTerrain(earth,e,visibleEvents(),state.asOf,
  {api,viewer:deviceRole==='viewer',mode:state.future?'future':state.live?'live':state.mode});
 if(terrain)terrain.onclick=async()=>{
   terrain.disabled=true;
   const note=$('#terrain-reading');
   note.hidden=false;
   note.textContent='Loading local terrain…';
   try{await earth.relief.inspectEvent(e);}
   catch(error){note.textContent=error.message;}
   finally{terrain.disabled=false;}
 };
 if($('#inspect-depth')){
   const replayDepth=$('#replay-depth');
   const probe=$('#probe-depth');
   if(probe){
     const layers=$('#probe-layers'),root=$('#probe-reference');
     layers.hidden=!earth.lithosphere;
     layers.onclick=async()=>{
       layers.disabled=true;layers.textContent='Loading LITHO1.0…';
       try{await earth.lithosphere.probeBoundaries(e,root);layers.hidden=true;}
       catch(error){layers.disabled=false;layers.textContent='Retry mantle boundaries';toast(error.message,true);}
     };
     probe.oninput=()=>earth.seekDepth(probe.valueAsNumber);
     probe.onkeydown=ev=>{
       const dir={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[ev.key];
       if(!dir)return;
       ev.preventDefault();earth.seekDepth(probe.valueAsNumber+dir*(ev.shiftKey?10:1));
     };
   }
   if(replayDepth)replayDepth.onclick=()=>{
     earth.selectEvent(e);
     renderForecasts();
     updateDepthReadout();
   };
   $('#inspect-shell').onclick=()=>{
     if(earth.mobile)$('#selection').hidden=true;
     earth.depthShell.open(e);
   };
   $('#end-inspection').onclick=()=>{clearSelection();earth.renderer.domElement.focus({preventScroll:true});};
   $('#inspect-depth').onclick=()=>{
     const inspect=!earth.xray||earth.geology.section||!!earth.geology.curvedPath;
     if(earth.geology.curvedPath)earth.geology.clearCurvedSection(true);
     earth.setXray(inspect);
     if(!earth.selectionGroup.children.some(c=>c.userData.eventSurface)&&inspect)earth.selectEvent(e);
     if(inspect)earth.focusDepth(e);else earth.focus(e,2.25);
   };
   $('#inspect-scale').onchange=ev=>{
     $('#depth-scale').value=ev.target.value;
     earth.setDepth(Number(ev.target.value));
     if(!earth.xray)$('#inspect-depth').click();
   };
   updateDepthReadout();
   setupEventSection(e,earth,selectEvent);
 }
 if(replay)replay.onclick=()=>replayCatalogEvent(e,'catalog-replay');
 if(observedReplay)observedReplay.onclick=()=>replayCatalogEvent(e,'strict');
 if(state.analysis){
   void showDeepContext(e,{earth,getState:()=>state,selectForecast});
   if(earth?.geology?.loading)$('#event-section')?.drawSection?.();
 }
 showCrustContext(e,{api,getState:()=>state});
}
async function replayCatalogEvent(event,mode,inspect=selectEvent){
 const cutoff=mode==='strict'?event.observedAt:event.time;
 try{
  await showModelEarth(cutoff,mode,()=>{
   const revision=state.events.find(row=>row.id===event.id||row.aliases?.includes(event.id));
   if(revision)inspect(revision);
   else toast('This event is absent from the catalog at the selected cutoff.');
  });
 }catch(error){toast(error.message,true);}
}
function selectForecast(f,{replayed=false,framePath=false,pick=null,compareAt=null}={}){
 if(!f)return;
 earth?.sourcePulse?.close();
 setTimelinePlaying(false);
 const {resolution,latestResolution,reviewId,reviewCount,lastReviewedAt,...prediction}=f;
 f={...prediction,...(replayed?{replayed:true}:{}),...(!f.id?{previewAnalysisId:f.previewAnalysisId??previewIds.get(f.key)}:{}),...(f.id&&f.hash?{status:'ISSUED'}:{})};
 if(earth?.mobile)$('[data-mobile="earth"]').click();
 state.selectedForecast=f;
 clearEventSelection();
 if(earth?.geology?.section||earth?.geology?.curvedPath||earth?.xray)earth.setXray(false);
 renderForecasts();
 const frozen=f.status==='ISSUED',layout=watchLayout(f),sources=layout.sources,region=watchMaps.region(f.center);
 replayed=replayed||!!f.replayed;
 const coordinates=p=>Math.abs(p.lat).toFixed(2)+'° '+(p.lat<0?'S':'N')+' · '+Math.abs(p.lon).toFixed(2)+'° '+(p.lon<0?'W':'E');
 const match=f.modelMatch??'—',hasScore=!!scoreSteps(f);
 const sourceButtons=sources.map(({event,point},i)=>`<button data-watch-source="${i}" aria-pressed="false"><b>${i+1}</b><span>M${esc(event.mag)} · ${esc(event.place??event.id)}<small>${Math.round(event.depth)} km deep${point?' · '+Math.round(point.km)+' km from target':''}</small></span></button>`).join('');
 const path=layout.traces.length>0;
 const mayIssue=!frozen&&!replayed&&!state.track&&deviceRole!=='viewer'&&!state.future&&!!f.previewAnalysisId;
 showSelection(`<div class="watch-inspection">
  <span class="eyebrow">${esc(f.engine??'DS')} · ${frozen?'FROZEN WATCH':'DRAFT HYPOTHESIS'}</span>
  <h2>${esc(f.region)}</h2>
  ${frozen?'<p class="watch-note">'+esc(f.id)+' · '+esc(f.mode)+'<br>Frozen '+esc(new Date(f.issuedAt).toISOString())+'</p>':''}
  ${region?'<p class="watch-note">'+esc(region.name)+' · Flinn–Engdahl '+region.number+'<br>Approximate region of the target center</p>':''}
  <div class="watch-range"><b>M${f.magnitude.min.toFixed(1)}–${f.magnitude.max.toFixed(1)}</b><span>${f.radiusKm} km radius</span></div>
  ${coverageBox}
  <p class="watch-window">${coordinates(f.center)}<br>${new Date(f.validFrom).toISOString().slice(0,16).replace('T',' ')} – ${new Date(f.validUntil).toISOString().slice(0,16).replace('T',' ')} UTC</p>
  ${hasScore?'<div id="watch-reasoning"></div>':f.modelMatch==null?'<p class="watch-note">Matched control · no model score</p>':`<div class="watch-score"><span>Model match</span><b>${match}/100</b></div>
  <p class="watch-note">Rule score, not an earthquake probability.</p>`}
  <div class="watch-actions watch-navigation">
   ${earth&&hasScore&&sources.length&&!state.future?'<button class="primary" id="watch-film-open">Play explanation in 3D</button>':''}
   ${earth?'<button class="secondary" id="watch-target">View target</button>':''}
   ${earth&&path?'<button class="secondary" id="watch-trace">Trace path</button>':''}
   ${earth&&path?'<button class="secondary" id="watch-flight">Fly path</button>':''}
   ${hasScore&&f.kind==='midpoint'&&(f.id||f.previewAnalysisId)&&!state.future?'<button class="secondary" id="watch-history">Compare history</button>':''}
   ${hasScore&&(f.id||f.previewAnalysisId)&&!state.future?'<button class="secondary" id="watch-review">Case for &amp; against</button>':''}
  </div>
  <p id="watch-snapshot" class="watch-note" ${f.asOf===state.asOf?'hidden':''}>Background catalog has a different cutoff. The selected watch retains its original inputs.</p>
  ${watchDiagram(f,layout)}
  <details class="evidence"><summary>Check a location against this radius</summary>
    <form id="watch-probe">
      <label>Latitude<input name="lat" type="number" min="-90" max="90" step="any" required value="${f.center.lat.toFixed(6)}"></label>
      <label>Longitude<input name="lon" type="number" min="-180" max="180" step="any" required value="${f.center.lon.toFixed(6)}"></label>
      <button class="primary" type="submit">Measure</button>
      ${earth?'<button type="button" class="secondary" id="watch-camera">Use globe center</button>':''}
      <output class="watch-note" aria-live="polite"></output>
    </form>
  </details>
  ${earth&&sourceButtons&&!state.future?`<h3>Locate retained sources</h3><p class="watch-note">Cyan rings mark original epicenters on Earth.</p><div class="watch-stops">${sourceButtons}</div><p id="watch-reading" class="watch-note" role="status"></p>`:''}
  ${earth&&replaySources(f).length?'<button id="watch-replay" class="secondary full">Replay source sequence</button>':''}
  ${deviceRole!=='viewer'?'<div class="watch-actions"><button id="watch-explain" class="secondary">Explain watch</button><button id="watch-challenge" class="secondary">Challenge it</button></div>':''}
  <h3>Magnitude estimate · M${f.magnitude.central.toFixed(1)}</h3>
  <p class="muted">${esc(f.magnitude.explanation)}</p>
  <p class="watch-note">Analysis cutoff · ${esc(new Date(f.asOf).toISOString())}</p>
  ${f.tracked?trackDetail(f):''}
  ${f.magnitude.analogueEvidence?'<details class="evidence"><summary>Inspect magnitude analogue evidence</summary><pre style="white-space:pre-wrap">'+esc(JSON.stringify(f.magnitude.analogueEvidence,null,2))+'</pre></details>':''}
  ${!hasScore&&f.factors.length?'<h3>Chain of evidence</h3>':''}
  ${hasScore?'':f.factors.map(x=>`<details class="evidence"><summary>${esc(x.rule)} <b>${x.points>=0?'+':''}${x.points}</b></summary><p>${esc(x.detail)}${x.evidence?.length?'<br>Evidence: '+x.evidence.map(esc).join(', '):''}</p></details>`).join('')}
  ${forecastSources(f)}${forecastRoutes(f)}
  <h3>Strongest case against</h3><div class="against">${f.objections.map(esc).join('<br><br>')}</div>
  <button id="issue-selected" class="primary full" ${!mayIssue||state.issuing?'disabled':''}>${frozen?'Frozen · '+esc(f.id):replayed||state.track?'Retained draft · replay':'Freeze this watch + controls'}</button>
  <button id="clear-watch" class="secondary full">Clear selection</button>
 </div>`);
 if(mayIssue)$('#issue-selected').onclick=()=>issue([f.key],f.previewAnalysisId);
 $('#clear-watch').onclick=()=>{clearSelection();earth?.renderer.domElement.focus({preventScroll:true});};
 const form=$('#watch-probe'),probeReading=form.querySelector('output');
 const coverage=$('#watch-coverage');
 const anchor=compareAt??pick??f.center;
 coverage.point={lat:anchor.lat,lon:anchor.lon};
 updateCoverage();
 const diagram=$('.watch-diagram svg'),pin=diagram?.querySelector('.measure-pin');
 const mapReading=$('.watch-diagram output'),mapHint=mapReading?.textContent;
 watchMaps.inspect(diagram,f.center,layout.extent,p=>{
   form.elements.lat.value=p.lat.toFixed(7);
   form.elements.lon.value=p.lon.toFixed(7);
   measureLocation(p,true);
 });
 form.onsubmit=event=>{
   event.preventDefault();
   const input=name=>form.elements[name].value===form.elements[name].defaultValue?f.center[name]:form.elements[name].valueAsNumber;
   measureLocation({lat:input('lat'),lon:input('lon')},false);
 };
 function measureLocation(point,fromMap,scroll=true){
   coverage.point=point;
   updateCoverage();
   const {km,marginKm,bearing}=measureWatch(f,point);
   if(pin){
    const r=km*67/layout.extent,a=bearing*Math.PI/180;
    const x=150+r*Math.sin(a),y=83-r*Math.cos(a);
    const inside=x>=0&&x<=300&&y>=0&&y<=166;
    pin.setAttribute('visibility',inside?'visible':'hidden');
    pin.setAttribute('transform','translate('+x+' '+y+')');
   }
   const margin=marginKm===0?'on boundary':Math.abs(marginKm).toFixed(2)+' km '+(marginKm>0?'inside':'outside');
   probeReading.textContent=coordinates(point)+' · '+km.toFixed(2)+' km from center · '+margin+(bearing==null?'':' · '+(bearing.toFixed(1)%360).toFixed(1)+'° from north');
   if(mapReading)mapReading.textContent=km.toFixed(2)+' km from center · '+margin;
   if(scroll)(fromMap?mapReading:probeReading).scrollIntoView({block:'nearest'});
   if(!earth)return;
   if(!earth.forecastGroup.visible)$('#watches-toggle').click();
   if(earth.geology?.section||earth.geology?.curvedPath||earth.xray)earth.setXray(false);
   $$('.watch-stops button').forEach(b=>b.setAttribute('aria-pressed','false'));
   $$('.watch-diagram [data-source]').forEach(el=>el.classList.remove('active'));
   if($('#watch-reading'))$('#watch-reading').textContent='';
   earth.showWatchProbe({...point,km,marginKm,bearing});
   earth.focusProbe();
 }
 if(earth){
  $('#watch-camera').onclick=()=>{
    const p=earth.camera.position.clone().normalize();
    form.elements.lat.value=(Math.asin(p.y)*180/Math.PI).toFixed(6);
    form.elements.lon.value=(Math.atan2(-p.z,p.x)*180/Math.PI).toFixed(6);
    form.requestSubmit();
  };
  const focus=(index,trace=false)=>{
    coverage.point=f.center;
    updateCoverage();
    probeReading.textContent='';
    if(mapReading)mapReading.textContent=mapHint;
    pin?.setAttribute('visibility','hidden');
    const source=sources[index]?.event;
    const reading=$('#watch-reading');
    const rules=source?f.factors.filter(rule=>rule.evidence?.includes(source.id)).map(rule=>rule.rule):[];
    if(reading)reading.textContent=source?coordinates(source)+' · '+date(source.time)+(rules.length?' · '+rules.join(' · '):''):'';
    $$('.watch-stops button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    $$('.watch-diagram [data-source]').forEach(el=>el.classList.toggle('active',Number(el.dataset.source)===index));
    if(earth.geology?.section||earth.geology?.curvedPath)earth.setXray(false);
    if(!earth.forecastGroup.visible)$('#watches-toggle').click();
    $('#watch-target').textContent='View target';
    if(trace){
      if(!earth.pathGroup.visible)$('#paths-toggle').click();
      earth.traceWatch(f);
    }else earth.focusWatch(f,source);
  };
  $('#watch-target').onclick=()=>focus(-1);
  if($('#watch-trace'))$('#watch-trace').onclick=()=>focus(-1,true);
  if($('#watch-flight'))$('#watch-flight').onclick=()=>$('#flight-open').click();
  $$('.watch-stops button').forEach((b,i)=>b.onclick=()=>focus(i));
  if(!state.future)$$('.watch-diagram [data-source]').forEach(el=>el.onclick=()=>{
    const i=Number(el.dataset.source);
    focus(i);
    $$('.watch-stops button')[i]?.scrollIntoView({block:'nearest'});
  });
  if(compareAt||pick&&!framePath&&!coverage.hidden){
    form.elements.lat.value=coverage.point.lat.toFixed(7);
    form.elements.lon.value=coverage.point.lon.toFixed(7);
    measureLocation(coverage.point,false,false);
  }else if(framePath&&path){
    focus(-1,true);
    if(pick){coverage.point=pick;updateCoverage();}
  }else earth.focusWatch(f);
  if(!earth.forecastGroup.visible)$('#watch-target').textContent='Show target';
 }
 $('.close-selection').focus({preventScroll:true});
 if($('#track-match'))$('#track-match').onclick=()=>selectEvent(f.replayResult.event);
 const explain=message=>{
  if(earth?.mobile)$('[data-mobile="copilot"]').click();
  $('#selection').hidden=true;
  ask(message);
 };
 if($('#watch-explain'))$('#watch-explain').onclick=()=>explain('Explain this selected watch using its retained source observations and contributing rules.');
 if($('#watch-challenge'))$('#watch-challenge').onclick=()=>explain('What argues against this selected watch? Explain its retained objections and evidence limitations.');
 const replay=$('#watch-replay');if(replay)replay.onclick=()=>replayWatchSource(f,replaySources(f),0);
 const history=$('#watch-history');
 if(history)history.onclick=()=>openWatchHistory(f,earth,api,{region:watchMaps.region});
 const film=$('#watch-film-open');
 const review=$('#watch-review');
 const current=()=>state.selectedForecast===f&&!state.future;
 if(review)review.onclick=()=>openChallenge(f,{api,viewer:deviceRole==='viewer',current,
   freeze:mayIssue&&!state.issuing?()=>$('#issue-selected')?.click():null,live:state.live,
   history:history?()=>history.click():null,film:film?()=>film.click():null});
 if(film)film.onclick=()=>openWatchFilm(f,earth,{api,toast,
   explain:$('#watch-explain')?()=>$('#watch-explain').click():null,
   inspect:()=>{
     if(earth.mobile)$('[data-mobile="earth"]').click();
     $('#selection').hidden=false;$('#watch-reasoning')?.begin?.();
   },
   history:history?()=>history.click():null,
   challenge:review?()=>review.click():null,current
 });
 const reasoning=$('#watch-reasoning');
 if(reasoning)reasoning.begin=watchReasoning(reasoning,f,{
   api,sources:sources.map(s=>s.event),
   target:earth?()=>$('#watch-target').click():null,
   trace:earth&&path?()=>$('#watch-trace').click():null,
   replay:replay?()=>replay.click():null,
   locate:earth&&!state.future?point=>{
     if(state.selectedForecast!==f)return;
     const i=sources.findIndex(s=>s.event===point);
     if(i>=0){$('.watch-stops [data-watch-source="'+i+'"]')?.click();return;}
     form.elements.lat.value=point.lat.toFixed(7);
     form.elements.lon.value=point.lon.toFixed(7);
     measureLocation({lat:point.lat,lon:point.lon,evidence:point.sample?'PB2002 SAMPLE':'RETAINED M'+point.mag,record:point.id},false,false);
   }:null
 });
}
async function replayWatchSource(watch,sources,index,playing=false){
 const source=sources[index];
 try{
  await showModelEarth(source?.time??watch.asOf,'catalog-replay',()=>{
   if(!source){earth.setXray(false);selectForecast(watch,{replayed:true});return;}
   const revision=state.events.find(event=>event.id===source.id||event.aliases?.includes(source.id));
   if(revision){state.selectedEvent=revision;earth.setXray(revision.depth>300);earth.selectEvent(revision);}
   else earth.focus(source,2.6);
   const rules=watch.factors.filter(f=>f.evidence?.includes(source.id));
   showSelection(`<div class="watch-inspection"><span class="eyebrow">WATCH REPLAY · SOURCE ${index+1} OF ${sources.length}</span><h2>${esc(source.place??source.id)}</h2><p>${esc(watch.region)}<br>${esc(new Date(source.time).toISOString())}</p><p>Retained input ${esc(source.id)} · M${esc(source.mag)} · ${esc(source.depth)} km deep.</p><p class="muted">${revision?'The selected marker uses the revised catalog at this origin time.':'This source is absent from the revised catalog at this time. The camera points to its retained coordinates.'}</p>${rules.length?`<h3>Rules at the later forecast cutoff</h3>${rules.map(rule=>`<p>${esc(rule.rule)} · ${esc(rule.detail)}</p>`).join('')}`:''}<div class="selection-actions"><button class="secondary" id="watch-replay-prev" ${index===0?'disabled':''}>Previous source</button><button class="secondary" id="watch-replay-play" aria-pressed="${playing}">${playing?'Pause':'Play sequence'}</button><button class="primary" id="watch-replay-next">${index+1<sources.length?'Next source':'Inspect target at forecast cutoff'}</button></div></div>`);
   const play=$('#watch-replay-play'),next=$('#watch-replay-next'),panel=$('#selection');
   let timer;
   function pause(){clearTimeout(timer);playing=false;play.textContent='Play sequence';play.setAttribute('aria-pressed','false');}
   function schedule(){timer=setTimeout(()=>{
    if(!play.isConnected||panel.hidden||document.hidden||document.querySelector('dialog[open]')||state.selectedForecast||state.live||state.asOf!==source.time){pause();return;}
    replayWatchSource(watch,sources,index+1,true);
   },3200);}
   play.onclick=()=>{if(playing){pause();return;}playing=true;play.textContent='Pause';play.setAttribute('aria-pressed','true');schedule();};
   $('#watch-replay-prev').onclick=()=>{pause();replayWatchSource(watch,sources,index-1);};
   next.onclick=()=>{pause();replayWatchSource(watch,sources,index+1);};
   if(playing)schedule();
  });
 }catch(error){toast(error.message,true);}
}
async function issue(keys=null,analysisId=state.analysis?.analysisId){
 if(state.issuing||state.future||state.track||deviceRole==='viewer'||keys?.length===0)return;
 const mode=state.live?'prospective':'hindcast',selected=state.selectedForecast;
 const selectedButton=$('#issue-selected');
 const included=selected&&!selected.id&&selected.previewAnalysisId===analysisId&&(!keys||keys.includes(selected.key));
 const match=f=>included&&f.mode===mode&&f.engine==='DS'&&f.key===selected.key&&f.asOf===selected.asOf;
 const remember=records=>{
   const frozen=frozenPreviews.get(analysisId)??new Map();
   for(const f of records)if(f.engine==='DS'&&f.mode===mode)frozen.set(f.key,f);
   frozenPreviews.set(analysisId,frozen);
   while(frozenPreviews.size>16)frozenPreviews.delete(frozenPreviews.keys().next().value);
 };
 const restore=f=>{
   if(f&&state.selectedForecast===selected&&!state.future&&!state.track&&selectedButton?.isConnected)selectForecast(f);
 };
 state.issuing=true;
 if(included&&selectedButton)selectedButton.disabled=true;
 $('#issue-all').disabled=true;
 try{
   const {issued}=await api('issue',{keys,analysisId,mode,includeBaselines:true});
   remember(issued);
   const record=issued.find(match);
   restore(record);
   toast(issued.length?`Frozen ${issued.length} records, including matched controls.`:'Already frozen. No duplicate records added.');
   try{
     const records=await loadLedger();
     if(included&&!record){
       const prior=records.find(match);
       if(prior){remember([prior]);restore(prior);}
     }
   }catch(error){toast('Ledger saved. Could not reload the list. '+error.message,true);}
 }catch(error){toast(error.message,true);}
 finally{
   state.issuing=false;
   const active=$('#issue-selected');
   if(active?.onclick)active.disabled=false;
   renderForecasts();
 }
}
const experimentHistory=setupExperimentHistory({api,getState:()=>state,showEvent:async(review,engine,event)=>{
 await showModelEarth(event.time,'catalog-replay',()=>{
  earth.setXray(true);earth.selectEvent(event);
  earth.selectionGroup.userData.reviewEvent={reviewId:review.id,reportHash:review.reportHash,createdAt:review.createdAt,engine,event,policy:"Selected event is the retained review revision. Background events and model watches use the current revised catalog at this event time and may differ."};
  showSelection(`<span class="eyebrow">SAVED REVIEW EVENT · ${esc(engine)} UNCOVERED</span><h2>${esc(event.place??event.id)}</h2><div class="numbers"><div><strong>M${event.mag}</strong><small>SAVED MAGNITUDE</small></div><div><strong>${event.depth}<small>km</small></strong><small>SAVED HYPOCENTRAL DEPTH</small></div></div><p class="muted">${esc(new Date(event.time).toISOString())}<br>${event.lat.toFixed(3)}°, ${event.lon.toFixed(3)}°<br>${esc(event.id)}</p><p class="muted">White selection uses the event retained in review ${esc(review.id.slice(0,12))}, saved ${esc(new Date(review.createdAt).toISOString())}. Background events and model watches use the current revised catalog at this event time and may differ. Uncovered means no full-envelope match for ${esc(engine)} in this review, not an undetected earthquake.</p><button id="return-detection-review" class="secondary">Return to saved review</button>`);
  $('#return-detection-review').onclick=()=>$('#research-dialog').showModal();
 });
}});
function openDialog(id){$(id).showModal();if(id==='#research-dialog'){inventory();experimentHistory.reload();}}
let ledgerBasis='latest',resolutionHistory=null;
const ledgerResult=f=>{const r=ledgerBasis==='latest'?f.latestResolution:f.resolution;return `<span class="result-badge">${esc(r?.status??(f.validUntil<Date.now()?'AWAITING COVERAGE':'PENDING'))}</span>${r?.spatialErrorKm!==undefined?`<small>${r.spatialErrorKm.toFixed(0)} km error</small>`:''}${f.resolution?`<small>Original: ${esc(f.resolution.status)} · ${f.reviewCount??0} review(s)</small><button class="secondary" data-resolution-history="${esc(f.id)}">Result history</button>`:''}`;};
let ledgerRequest=0;
async function loadLedger(){
 const request=++ledgerRequest,j=await api('ledger?basis='+ledgerBasis);
 if(request!==ledgerRequest)return j.forecasts;
 renderMatchedWatches(j,{esc,open:openResults,inspect:inspectMatched});
 state.issuedWatches=j.forecasts.filter(f=>f.mode==='prospective'&&f.engine==='DS').map(({resolution,latestResolution,reviewId,reviewCount,lastReviewedAt,...prediction})=>prediction);
 state.ledgerLoaded=true;
 if(state.future)renderForecasts();
 else if(state.analysis)drawTimeline();
 $('#ledger-count').textContent=j.forecasts.length;$('#ledger-body').innerHTML=`<label class="ledger-basis">Assessment basis<select id="ledger-basis"><option value="latest" ${ledgerBasis==='latest'?'selected':''}>Latest retained assessment</option><option value="original" ${ledgerBasis==='original'?'selected':''}>Original frozen result</option></select></label><div class="metrics">${j.leaderboard.map(m=>`<div class="metric"><span>${esc(m.engine)} · PROSPECTIVE</span><strong>${m.precision===null?'—':(100*m.precision).toFixed(1)+'%'}</strong><span>${m.hits} hits / ${m.resolved} resolved · ${m.issued} issued</span></div>`).join('')}</div><div class="ledger-actions"><span class="integrity">${j.integrity.valid?'✓':'✕'} ${j.integrity.count} forecast records · local chain ${j.integrity.valid?'verified':'failed'} · ${j.reviewIntegrity.count} reviews ${j.reviewIntegrity.valid?'verified':'FAILED'}</span><div><button id="resolve-ledger" class="secondary">Evaluate / review expired</button> <a href="/api/export" class="secondary" download>Export evidence ↓</a></div></div>${j.forecasts.length?`<div class="table-scroll"><table><thead><tr><th>WATCH / ENGINE</th><th>GEOMETRY</th><th>MAGNITUDE</th><th>WINDOW</th><th>RESULT</th></tr></thead><tbody>${j.forecasts.map(f=>`<tr><td><button class="ledger-detail" data-ledger-id="${esc(f.id)}">${esc(f.region)}</button><small>${esc(f.id)} · ${esc(f.engine)} · ${esc(f.mode)}</small></td><td>${f.center.lat.toFixed(1)}°, ${f.center.lon.toFixed(1)}°<small>${f.radiusKm} km radius</small></td><td>M${f.magnitude.min.toFixed(1)}–${f.magnitude.max.toFixed(1)}</td><td>${date(f.validFrom,true)}–${date(f.validUntil,true)}<small>Issued ${date(f.issuedAt)}</small></td><td>${ledgerResult(f)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="ledger-empty">No forecasts issued yet.<br>Inspect a model watch, then freeze its evidence to begin a prospective experiment.</div>'}<p class="ledger-disclaimer">${j.reviewError?'Review update failed: '+esc(j.reviewError)+'. ':''}Model match is not probability. Hit rate is forecast precision, not population recall. Partial hit: within the frozen space/time region and within 0.5 magnitude of the envelope. Missing outcome coverage remains pending. Local hash chains detect record changes; they do not provide an independent timestamp authority. Historical hindcasts are excluded from the prospective leaderboard. Latest assessments count each forecast once; original results and experiment summaries remain preserved.</p>`;$('#ledger-basis').onchange=e=>{ledgerBasis=e.target.value;loadLedger();};$('#resolve-ledger').onclick=async()=>{try{const r=await api('resolve',{});toast(`${r.resolved} first results · ${r.reviewed} reviews · ${r.changed} changed assessments · ${r.awaitingCoverage} await coverage.`);loadLedger();}catch(e){toast(e.message,true);}};
 return j.forecasts;
}
function inventory(){
  const s=state.status,d=s?.deletionSync;
  const rows=[
    ['Research catalog',s?`${s.config.catalogProvider} · ${s.catalogCount.toLocaleString()} associated events`:'Loading catalog status…'],
    ['Identity policy','Provider aliases only · one provider per model run'],
    ['USGS retractions',d?.checkedAt?`${date(d.checkedAt)} · ${d.unidentifiedRecords??0} unidentified records retained · ${d.confirmed??0} event withdrawals verified by ID${d.verification?.error?' · Verification delayed':d.verification?.queued?' · '+d.verification.queued+' queued':''}${d.status==='stale'?' · Sync overdue':''}`:(d?.error??'Awaiting synchronization')],
    ['Plate boundaries','PB2002 · Peter Bird / fraxen dataset'],
    ['Dutchsinse-style rules','Deterministic research implementation · uncalibrated'],
    ['Directional corridors','Illustrative research graph · not canonical'],
    ['Forecast controls','Uniform-area null + recent-activity baseline'],
    ['Statistical models','Temporal + Gaussian spatial ETAS · frozen-parameter holdouts'],
    ['Neural models','Local sequence embeddings + trained cell-graph laboratory'],
    ['Subducting slabs','USGS Slab2 · 909 depth contours · 27 named regions'],
    ['Geological cutaway','Wedge or hemisphere · configurable section corridor · schematic reference layers · true event depth'],
    ['Mapped faults','GEM source traces · pinned reference · CC BY-SA 4.0','faults-open'],
    ['Seismic instruments','EarthScope archived waveforms, SeedLink acquisition and StationXML response correction','instruments-open'],
    ['Craton reference','Hasterok mapped Archean basement and reworking · static surface geometry','cratons-open'],
    ['GNSS velocities','NGL MIDAS solutions · IGS20 / NA / PA / EU reference frames · retained source receipts','gnss-open'],
    ['Slab surfaces','USGS Slab2 regional grids · depth and uncertainty · static model','slab-surfaces-open'],
    ['Terrain / bathymetry','ETOPO 2022 sampled reference grid · elevation colors and relief','relief-open'],
    ['Volcano status','USGS ground alerts and aviation codes · source check times retained','volcano-activity-open'],
    ['NASA volcano events','EONET locations with dated geometry and sources','nasa-volcanoes-open'],
    ['Global volcano reports','Smithsonian preliminary weekly reports · selective reporting','weekly-volcanoes-open'],
    ['Replay','Event-time hindcast + strict local observation history'],
    ['Forecast integrity','SQLite write guards + SHA-256 chain and snapshots']
  ];
  $('#inventory').innerHTML=rows.map(([a,b,id])=>`<div class="inventory-row"><span>${id&&$('#'+id)?`<button class="secondary" data-inventory-open="${esc(id)}" aria-label="Inspect ${esc(a)}">${esc(a)} ↗</button>`:esc(a)}</span><span>${esc(b)}</span></div>`).join('')+'<button type="button" class="secondary full" data-withdrawals>Review USGS withdrawals ↗</button>';
}
$('#inventory').addEventListener('click',event=>{
  if(event.target.closest('[data-withdrawals]')){openWithdrawals();return;}
  const id=event.target.closest('[data-inventory-open]')?.dataset.inventoryOpen;if(!id)return;const control=$('#'+id);if(control&&!control.disabled){$('#research-dialog').close();control.click();}});
function showMagnitudeSettings(){
 const {magnitudeMode,deepEscalation}=$('#settings-form').elements;
 const active=magnitudeMode.value==='escalation';
 $('#escalation-field').hidden=!active;
 deepEscalation.disabled=!active;
}
$('#settings-form').elements.magnitudeMode.addEventListener('change',showMagnitudeSettings);
async function openSettings(){try{if(!state.status)updateStatus(await api('status'));}catch(error){toast(error.message,true);return;}openDialog('#settings-dialog');const c=state.status.config,form=$('#settings-form');for(const [k,v] of Object.entries(c)){const el=form.elements.namedItem(k);if(el){if(el.type==='checkbox')el.checked=v;else el.value=v;}}showMagnitudeSettings();$('#rule-toggles').innerHTML=Object.entries(c.rules).map(([k,v])=>`<label class="check"><input type="checkbox" data-rule="${esc(k)}" ${v?'checked':''}> ${esc(k)}</label>`).join('');$('#provider-status').textContent='Checking local model and subscription connections…';try{const p=await api('providers');$('#local-models').innerHTML=p.ollama.models.map(m=>`<option ${m===c.localModel?'selected':''}>${esc(m)}</option>`).join('');$('#provider-status').textContent=`Ollama: ${p.ollama.available?'connected':'unavailable'} · Codex: ${p.codex.status}`;}catch(e){$('#provider-status').textContent=e.message;}}
async function applyWorkspaceCommand(command,message=''){
 if(command.type==='destination'||command.type==='inspectQuake'){
  const event=command.type==='inspectQuake'&&rankedEarthquake(visibleEvents(),command.rank);
  const camera=$('#camera-destination');
  const option=command.type==='destination'&&Array.from(camera?.options??[]).find(o=>o.label===command.name);
  if(!event&&!option){
   toast(command.type==='inspectQuake'?'No earthquakes match the displayed time and filters.':'This camera view is unavailable.',true);
   return;
  }
  $('#command-input').value='';
  $('#command-input').blur();
  $('#chat-panel').hidden=true;
  if(earth?.mobile)$('[data-mobile="earth"]').click();
  if(earth?.geology?.section||earth?.geology?.curvedPath||earth?.xray)earth.setXray(false);
  if(event){
   selectEvent(event);
   toast('Selected the '+command.rank+' earthquake in the filtered catalog.');
  }else{
   clearSelection();
   camera.value=option.value;
   camera.dispatchEvent(new Event('change',{bubbles:true}));
  }
  return;
 }
 let answer;
 if(command.action==='mantle'){
  try{
   if(!earth?.lithosphere)throw Error('The 3D globe is unavailable.');
   await earth.lithosphere.enterMantle();
   $('#command-input').value='';
   return;
  }catch(error){answer='Could not enter the mantle. '+error.message;}
 }else if(command.action==='ledger'){
  try{await openForecastLedger();answer='Opened the forecast ledger.';}
  catch(error){answer='Could not open the forecast ledger. '+error.message;}
 }else if(command.type==='error')answer=command.message;
 else if(command.type==='analogueReplay'){if(!state.selectedEvent)answer='Select a catalog earthquake first, then ask to replay its historical analogues.';else{void replaySelectedAnalogues();answer='Searching historical sequence graphs with the local embedding model, then replaying the returned matches. The search compares up to 160 eligible sequences and returns the top 12; this is not an exhaustive catalog search. Pause is available in the replay controls.';}}
 else if(command.type==='action'){if(!earth&&command.action!=='deep')answer='The 3D globe is unavailable.';else{applyAction(command.action);answer=command.action==='deep'?'Showing catalog events deeper than 300 km in the last 72 hours.':command.action==='modelComparison'?'Opened saved DS and ETAS evidence. Their different metrics are shown separately.':command.action==='all'?`Showing all catalog events in the selected ${state.hours}-hour window; search and depth/magnitude filters cleared.`:command.action==='lithosphereInterior'?'Loading published LITHO1.0 layers and opening their true-depth cutaway.':command.action==='lithosphere'?'Opened the sourced lithosphere layer controls.':command.action.charAt(0).toUpperCase()+command.action.slice(1)+' view enabled.';}}
 else if(command.type==='plateLabels'){if(!earth)answer='The 3D globe is unavailable.';else{earth.labelsEnabled=command.visible;document.querySelector('#plate-labels-toggle')?.setAttribute('aria-pressed',String(command.visible));document.querySelector('#plate-labels-toggle')?.classList.toggle('active',command.visible);answer=command.visible?'Plate labels enabled. Labels appear on visible, unclipped plate surfaces.':'Plate labels hidden; plate boundaries remain available.';}}
 else {state.watchFilter=command.reset?null:command;clearSelection();renderForecasts();const matches=visibleWatches();if(command.origin&&earth){earth.pathGroup.visible=true;$('#paths-toggle').classList.add('active');$('#paths-toggle').setAttribute('aria-pressed','true');if(matches.length)earth.focus(matches[0].sourceEvents.find(e=>String(e.place??'').toLowerCase().includes(command.origin.toLowerCase())),3.2);}answer=`${watchFilterText(state.watchFilter)}: ${matches.length} matching watches. ${command.origin?'These are existing illustrative model paths, not measured pressure transfer. ':''}Only the displayed watches change; forecast rules and issued records stay intact.`;}
 if(message){$('#command-input').value='';$('#chat-panel').hidden=false;const box=$('#chat-messages');box.insertAdjacentHTML('beforeend',`<div class="chat-message user">${esc(message)}</div><div class="chat-message"><small>WORKSPACE CONTROL</small>${esc(answer)}</div>`);box.scrollTop=box.scrollHeight;}
}
$('#forecast-list').insertAdjacentHTML('beforebegin','<div class="watch-view-controls"><label>Watch view<select id="watch-magnitude"><option value="">All magnitudes</option><option value="5">Central M &gt; 5</option><option value="6">Central M &gt; 6</option><option value="7">Central M &gt; 7</option></select></label><p id="watch-filter-status">All model watches</p><select id="branch-sources" aria-label="Compare model paths by earthquake source" hidden></select><p id="watch-route-cutoff" class="muted" hidden></p><button class="secondary" id="watch-filter-reset" hidden>Reset watch view</button></div>');
$('#watch-magnitude').onchange=e=>applyWorkspaceCommand(e.target.value?{type:'watches',magnitude:Number(e.target.value),inclusive:false}:{type:'watches',reset:true});
$('#watch-filter-reset').onclick=()=>{applyWorkspaceCommand({type:'watches',reset:true});$('#watch-magnitude').value='';};
async function ask(message){
 if(!message.trim())return;
 if(state.selectedForecast&&$('#watch-review')&&/^(?:please\s+)?(?:what says we(?:['’]re| are) wrong|(?:show me )?why (?:this|the) (?:forecast|watch) could be wrong|what evidence contradicts this (?:forecast|watch)|(?:show me )?the strongest argument against this (?:forecast|watch)|red team(?: this(?: watch| forecast)?)?|challenge (?:it|this watch|this forecast))[.!?]?$/i.test(message.trim())){
   $('#command-input').value='';$('#chat-panel').hidden=true;
   $('#watch-review').click();
   return;
 }
 if(state.selectedForecast&&$('#watch-film-open')&&/^(?:please\s+)?(?:play (?:the )?(?:3d )?explanation|replay (?:the )?reasoning|explain(?: (?:this|the selected)(?: watch| forecast)?)?(?: in 3d)?)[.!?]?$/i.test(message.trim())){
   $('#command-input').value='';$('#chat-panel').hidden=true;
   $('#watch-film-open').click();
   return;
 }
 if(state.selectedForecast&&$('#watch-history')&&/^(?:please\s+)?(?:has this configuration happened before|(?:show|compare)(?: me)? (?:historical analogues|historical pairs|past configurations))[.!?]?$/i.test(message.trim())){
   $('#command-input').value='';$('#chat-panel').hidden=true;
   $('#watch-history').click();
   return;
 }
 if(state.selectedForecast&&$('#watch-reasoning')?.begin&&/^(?:please\s+)?(?:explain|show (?:me )?(?:the )?(?:score|reasoning|score breakdown))(?: (?:this|the selected)(?: watch| forecast)?)?[.!?]?$/i.test(message.trim())){
   if(earth?.mobile)$('[data-mobile="earth"]').click();
   $('#command-input').value='';$('#chat-panel').hidden=true;
   $('#selection').hidden=false;
   $('#watch-reasoning').begin();
   return;
 }
 const command=workspaceCommand(message,Array.from($$('#camera-destination optgroup option'),o=>o.label));
 if(command?.type==='analogueReplay'&&state.selectedForecast&&$('#watch-history')){
   $('#command-input').value='';$('#chat-panel').hidden=true;
   return openWatchHistory(state.selectedForecast,earth,api,{region:watchMaps.region,playAll:true});
 }
 if(command)return applyWorkspaceCommand(command,message);
 const submit=$('#command-submit');
 if(submit.disabled){toast('The copilot is still answering your previous question.');return;}

 const box=$('#chat-messages');
 $('#command-input').value='';
 $('#chat-panel').hidden=false;
 box.insertAdjacentHTML('beforeend',`<div class="chat-message user">${esc(message)}</div><div class="chat-message pending"><small>${esc($('#brain-label').textContent)}</small>Inspecting the analytical evidence…</div>`);
 const reply=box.lastElementChild;
 box.scrollTop=box.scrollHeight;
 submit.disabled=true;
 try{
  // An explicitly named ledger record takes precedence over a background map.
  const namedRecord=/^(?:please\s+)?(?:explain|describe)\s+(?:the\s+)?(?:forecast|watch)\s+[A-Za-z0-9][A-Za-z0-9_-]{0,79}[.!]?$/i.test(message.trim());
  const comparison=namedRecord?null:earth?.branchView?.request;
  const receipt=namedRecord||comparison?null:earth?.volcanoRequest?.();
  const result=await api('chat',receipt?{message,...receipt}:comparison?{message,...comparison}:{message,asOf:state.asOf,mode:state.mode,selectedKey:state.selectedForecast?.key});
  if(receipt&&(!sameReceipt(receipt,result.volcanoReference)||!sameReceipt(receipt,earth.volcanoRequest())))throw Error('The volcano replay or filters changed. Ask again for this view.');
  if(comparison&&!sameComparison(comparison,result.branchReference))throw Error('The response does not match this comparison.');
  reply.innerHTML=`<small>${esc(result.model)} · ${result.grounded?'DETERMINISTIC EVIDENCE':'AI EXPLANATION'}</small>${esc(result.answer)}${result.forecastReference?'<p class="muted">Frozen forecast '+esc(result.forecastReference.id)+' · reasoning cutoff '+esc(new Date(result.forecastReference.asOf).toISOString())+'</p>':result.draftReference?'<p class="muted">Draft · '+esc(result.draftReference.region)+' · '+esc(result.draftReference.key)+' · '+esc(new Date(result.draftReference.asOf).toISOString())+'</p>':''}`;
  if(result.receiptSummary){
    const facts=document.createElement('p');facts.className='muted';facts.textContent=result.receiptSummary;reply.append(facts);
  }
  if(result.branchReference){
    if(result.scoreSummary){
      const facts=document.createElement('p');
      facts.textContent=result.scoreSummary;
      reply.querySelector('small').after(facts);
    }
    const reference=result.branchReference,note=document.createElement('p');
    note.className='muted';
    note.textContent='Draft comparison · '+reference.sourceId+' · '+new Date(reference.asOf).toISOString()+' · '+
      reference.targets.map(t=>'#'+t.number+' '+t.region+' '+t.score+'/100').join(' · ');
    reply.append(note);
  }
  for(const action of result.actions)applyAction(action);
 }catch(error){
  reply.textContent=error.message+' You can switch brains in Mission settings.';
 }finally{
  reply.classList.remove('pending');
  submit.disabled=false;
  box.scrollTop=box.scrollHeight;
 }
}
function applyAction(a){if(a==='mantle')earth?.lithosphere?.enterMantle().catch(e=>toast(e.message,true));if(a==='lithosphereInterior')earth?.lithosphere?.inspectInterior(state.selectedEvent??state.selectedForecast?.center??earth.geology?.anchor).then(()=>{$('#chat-panel').hidden=true;$('#selection').hidden=true;document.body.classList.remove('mobile-events','mobile-watches','mobile-copilot');$$('[data-mobile]').forEach(b=>b.classList.toggle('active',b.dataset.mobile==='earth'));}).catch(e=>toast(e.message,true));if(a==='modelComparison')modelComparison.open();if(a==='lithosphere')document.querySelector('#lithosphere-open')?.click();if((a==='hemisphere'||a==='wedge')&&earth?.geology){earth.geology.cutawayMode=a;earth.geology.setSection(true,state.selectedEvent??earth.geology.anchor);}if(a==='scientific'||a==='cinematic'){if(earth&&earth.scientific!==(a==='scientific'))scientificButton.click();}if(a==='weeklyVolcanoes')earth?.weeklyVolcanoes?.button.click();if(a==='volcanoActivity')earth?.volcanoActivity?.button.click();if(a==='slabSurfaces')earth?.slabSurfaces?.button.click();if(a==='relief')earth?.relief?.button.click();if(a==='gnss')earth?.geodesy?.button.click();if(a==='cratons')earth?.cratons?.button.click();if(a==='volcanoes')earth?.volcanoes?.button.click();if(a==='stations')earth?.instruments?.button.click();if(a==='faults')earth?.faults?.button.click();if(a==='deep'){state.filter='deep';state.hours=72;state.search='';$('#event-search').value='';$('#event-window').value=72;filterUI();renderEvents();}if(a==='all'){$('#event-filter-reset').click();}if(a==='paths'){earth.pathGroup.visible=true;$('#paths-toggle').classList.add('active');}if(a==='xray'||a==='surface'){earth?.setXray(a==='xray');$('#xray-toggle').classList.toggle('active',a==='xray');}if(a==='pacific')earth?.focus({lat:15,lon:165},3.2);if(a==='global')$('#global-view').click();if(a==='ledger')openForecastLedger().catch(e=>toast(e.message,true));if(a==='research'){openDialog('#research-dialog');if(earth?.spatialLayer?.active)document.querySelector(earth.spatialLayer.report.family==='learned'?'.learned-lab':'.spatial-lab').scrollIntoView({block:'start'});}if(['explain','counterevidence','forecasts'].includes(a)&&state.analysis?.candidates.length)selectForecast(state.selectedForecast??state.analysis.candidates[0]);}
function filterUI(){$$('#event-filters [data-filter]').forEach(b=>{const active=b.dataset.filter===state.filter;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});}
$('#event-list').onclick=e=>{const b=e.target.closest('[data-event]');if(b)selectEvent(state.events.find(x=>x.id===b.dataset.event));};
$('#forecast-list').onclick=e=>{const b=e.target.closest('[data-forecast]');if(b)selectForecast(visibleWatches().find(x=>(x.id??x.key)===b.dataset.forecast));};
$('#event-filters').onclick=e=>{if(!e.target.dataset.filter)return;state.filter=e.target.dataset.filter;filterUI();renderEvents();};
$('#event-filter-reset').onclick=()=>{state.search='';state.filter='all';$('#event-search').value='';filterUI();renderEvents();};
$('#event-search').oninput=e=>{state.search=e.target.value.trim().toLowerCase();renderEvents();};$('#event-window').onchange=e=>{state.hours=Number(e.target.value);renderEvents();updateBranchSources(visibleWatches());};
let catalogSyncing=false,lastCatalogSync=0;
async function refreshCatalogOnOpen(){
 if(deviceRole==='viewer'||catalogSyncing)return;
 let failed=false,feed;
 catalogSyncing=true;
 $('#refresh').disabled=true;
 renderCatalogBadge();
 try{
  let requestError;
  try{feed=await api('refresh',{});}catch(error){requestError=error;}
  if(loadPending)await loadPending;
  if(!await load())throw requestError??new Error('Catalog retrieval finished, but the workspace could not update. Retry refresh.');
  if(requestError)throw requestError;
  if(feed.status!=='live')throw new Error(feed.error??'Catalog refresh failed; showing saved data.');
  state.catalogError=null;
  state.catalogFailureAt=null;
  lastCatalogSync=Date.now();
 }
 catch(e){
  failed=true;
  state.catalogError=e.message;
  state.catalogFailureAt=feed?.status==='live'?null:(state.status?.feed?.fetchedAt??0);
  const imported=state.status?.config.catalogProvider==='EMSC';
  const saved=Number.isFinite(state.status?.feed.fetchedAt);
  const context=imported?'Showing the imported EMSC catalog. ':saved?'Showing the saved USGS catalog. ':'No successful USGS sync recorded. ';
  toast(context+e.message,true);
 }
 finally{catalogSyncing=false;$('#refresh').disabled=false;renderCatalogBadge(failed);}
}
$('#refresh').onclick=refreshCatalogOnOpen;
$('#issue-all').onclick=()=>issue(state.watchFilter?filterWatches(state.analysis.candidates,state.watchFilter).map(f=>f.key):null);$('#settings-open').onclick=openSettings;
async function openForecastLedger(){
 await loadLedger();
 $('#research-dialog').close();
 openDialog('#ledger-dialog');
 $('#ledger-dialog').scrollTop=0;
}
function openResults(){openForecastLedger().catch(e=>toast(e.message,true));}
$('#watch-results').onclick=openResults;
async function inspectMatched(group,set){
 const dialog=$('#ledger-dialog');
 const show=(index,focus=false)=>{
   const {forecast:f,result}=set[index];
   const revised=group.basis==='latest'&&f.reviewId;
   const review={id:revised?f.reviewId:null,createdAt:revised?f.lastReviewedAt:null,
     observationCutoff:f.validUntil,result,basis:group.basis};
   const inspect=()=>{
    showSelection(comparisonInspector(group,set,index,esc)+(result.event?
     '<details class="evidence"><summary>Error measurements</summary>'+outcomeMetricsHtml(f,result)+'</details>':''));
    for(const button of $$('.match-switch button'))button.onclick=()=>show(Number(button.dataset.match),true);
    $('#back-to-matches').onclick=()=>{clearSelection();openDialog('#ledger-dialog');$('#match-panel select')?.focus();};
    if(focus)$('.match-switch [aria-pressed=true]').focus({preventScroll:true});
   };
   inspect();
   earth.showResolvedForecast(f,review,inspect);
 };
 try{
  await showModelEarth(set[0].forecast.validUntil,'catalog-replay',()=>{
   if(!dialog.open)return;
   dialog.close();show(0,true);
  });
 }catch(e){toast(e.message,true);}
}
$('#research-ledger-open').onclick=()=>openForecastLedger().catch(e=>toast(e.message,true));
$('#ledger-body').addEventListener('click',async e=>{const button=e.target.closest('[data-ledger-id]');if(!button)return;try{const ledger=await api('ledger');const f=ledger.forecasts.find(f=>f.id===button.dataset.ledgerId);if(f){$('#ledger-dialog').close();selectForecast(f);}}catch(err){toast(err.message,true);}});
$$('[data-view]').forEach(b=>b.onclick=async()=>{try{if(b.dataset.view==='ledger')await openForecastLedger();if(b.dataset.view==='research'){openDialog('#research-dialog');}if(b.dataset.view==='earth'){$$('dialog[open]').forEach(d=>d.close());}}catch(e){toast(e.message,true);}});
$$('.dialog-close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('#global-view').onclick=()=>earth?.focus(homeView,earth.baseDistance);$('#pacific-view').onclick=()=>earth?.focus({lat:8,lon:178},earth.baseDistance);
$('#xray-toggle').onclick=()=>{earth?.setXray(!earth.xray);$('#xray-toggle').classList.toggle('active',earth.xray);$('#xray-toggle').setAttribute('aria-pressed',String(earth.xray));$('#view-label').textContent=earth.xray?'SUBSURFACE · X-RAY':'ORBITAL VIEW';};
for(const [id,group] of [['plates-toggle','plates'],['paths-toggle','pathGroup']])$('#'+id).onclick=()=>{earth[group].visible=!earth[group].visible;$('#'+id).classList.toggle('active',earth[group].visible);$('#'+id).setAttribute('aria-pressed',String(earth[group].visible));};
$('#orbit-toggle').onclick=()=>{earth.resetDepthFrame();earth.controls.autoRotate=!earth.controls.autoRotate;$('#orbit-toggle').classList.toggle('active',earth.controls.autoRotate);$('#orbit-toggle').setAttribute('aria-pressed',String(earth.controls.autoRotate));};
$('#field-toggle').onclick=()=>{earth.field.visible=!earth.field.visible;$('#field-toggle').classList.toggle('active',earth.field.visible);$('#field-toggle').setAttribute('aria-pressed',String(earth.field.visible));$('.field-caption').hidden=!earth.field.visible;};
$('#depth-scale').onchange=e=>{earth?.setDepth(Number(e.target.value));};
$('#command-form').onsubmit=e=>{e.preventDefault();ask($('#command-input').value);};$$('[data-prompt]').forEach(b=>b.onclick=()=>ask(b.dataset.prompt));$('#chat-close').onclick=()=>$('#chat-panel').hidden=true;
setupVoiceInput({api,canWrite:()=>deviceRole!=='viewer'});
function clearEventSelection(){
  earth?.quakeTour?.stop();
  earth?.branchView?.close();
  if(earth)earth.volcanoFocus=null;
  state.selectedEvent=null;
  state.pointIds=[];
  const row=$('#event-rows .selected');
  row?.classList.remove('selected');
  row?.setAttribute('aria-current','false');
  if(earth){earth.selected=null;earth.clear(earth.selectionGroup);}
}
function clearSelection({preserveMidpoint=false}={}){
  earth?.sourcePulse?.close();
  if(earth?.travelPoints?.length)earth.onExternalFocus?.();
  earth?.radialSpacing?.clear();
  clearEventSelection();
  state.selectedForecast=null;
  if(!preserveMidpoint)midpointA=null;
  $('#selection').hidden=true;
  $('#selection').replaceChildren();
  renderForecasts();
}
$('#issue-all').insertAdjacentHTML('beforebegin','<button class="secondary full" id="track-watches" hidden>Play &amp; test watches</button>');
$('#track-watches').onclick=()=>{
 clearTimeout(scrubTimer);setTimelinePlaying(false);
 if(state.track){
   state.track=null;clearSelection();if(loading||state.asOf!==state.analysis.asOf)load();return;
 }
 const {asOf,analysisId,candidates}=state.analysis;
 if(loading||state.live||state.future||asOf!==state.asOf||!candidates.length)return;
 const end=candidates[0].validUntil;
 if(end>Date.now())return;
 sequences.stop();
 state.timelineAnchor=asOf;
 state.track={analysisId,asOf,end,routeVersion:state.analysis.routeVersion,hours:(end-asOf)/3600000,
   candidates:candidates.map(f=>({...f,tracked:true,previewAnalysisId:analysisId}))};
 clearSelection();updateTime();setTimelinePlaying(true);
 toast('Following the starting watches. This replay does not write to the ledger.');
};
const frameCover=document.createElement('div');
frameCover.id='frame-cover';frameCover.hidden=true;
frameCover.setAttribute('role','status');
$('#workspace').append(frameCover);
function coverLaterFrame(cutoff,mode){
 if(!state.analysis||state.analysis.asOf<=cutoff&&state.mode===mode&&frameCover.hidden)return;
 if(earth)earth.onReplayDraw=null;
 $('#workspace').setAttribute('data-rewinding','');
 frameCover.textContent='Loading '+new Date(cutoff).toISOString().slice(0,16).replace('T',' ')+' UTC…';
 frameCover.hidden=false;
}
async function timeline(hours,advance=false){
 if(state.track){
   if(hours<0||hours>state.track.hours)state.track=null;
   else if(hours<state.track.hours)for(const f of state.track.candidates)f.replayResult=null;
 }
 const next=timeFrame(state,hours);
 // Future hours share one catalog and one analysis at the observation cutoff.
 // Moving the display clock must not silently regenerate the hypotheses.
 const reuse=next.future&&(state.live||state.future)&&!loadPending&&state.mode===next.mode&&
   state.asOf===next.asOf&&state.analysis?.asOf===next.asOf;
 const entering=!state.future;
 if(!reuse)coverLaterFrame(next.asOf,next.mode);
 Object.assign(state,next);
 if(!state.live)activityPanel('REPLAY');
 state.playbackCutoff=advance&&!state.future?state.asOf:null;
 $('#timeline-slider').value=hours;
 clearSelection();
 if(next.future&&entering&&state.status){
     renderCatalogBadge();renderEvents();renderActivity();
     $('#updated-time').textContent='Cutoff '+date(state.asOf);
     earth?.instruments?.update();earth?.mechanisms?.update();earth?.volcanoes?.update();
     earth?.cratons?.update();earth?.geodesy?.update();liveEvents.update();
 }
 if(reuse){
   updateTime();
   return true;
 }
 return load();
}
let scrubTimer,playTimer;
function setTimelinePlaying(playing){
 if(playing)earth?.quakeTour?.stop();
 clearTimeout(scrubTimer);scrubTimer=null;
 clearTimeout(playTimer);
 state.playing=playing;
 $('#play').textContent=playing?'Ⅱ':'▶';
 $('#play').setAttribute('aria-label',playing?'Pause timeline':'Play timeline');
 $('#time-play').textContent=playing?'Pause':'Play';
 if(!playing)return;
 // Wait for the previous frame to paint and load before starting its dwell.
 const tick=async()=>{
  const timer=playTimer;
  if(!loading){
   if(state.live)await timeline(-72);
   else await timeControls.advance(1,true);
  }
  if(timer===playTimer&&state.playing)playTimer=setTimeout(tick,state.frameMs);
 };
 playTimer=setTimeout(tick,state.live&&!loading?0:state.frameMs);
}
const timeControls=setupTimeNavigation({state,timeline,playing:setTimelinePlaying,openReplay});
const timelinePeaks=setupTimelinePeaks({earth,state,playing:setTimelinePlaying,inspect:inspectCatalogEvent,replay:replayCatalogEvent});
const sequences=setupSequences({earth,state,play:setTimelinePlaying,selectEvent:inspectCatalogEvent,toast,open:(cutoff,mode)=>{
 state.search='';state.filter='all';$('#event-search').value='';filterUI();
 $('[data-mobile="earth"]').click();
 return loadReplay(cutoff,mode,true);
}});
const updateWindows=setupWatchTimeline(state,async(hours,watch)=>{
 setTimelinePlaying(false);
 const target=timelineBase(state)+hours*3600000;
 const loaded=await timeline(hours);
 if(!watch||!loaded||!state.future||state.displayTime!==target)return;
 const current=visibleWatches().find(f=>watch.id?watch.id===f.id:!f.id&&watch.key===f.key);
 if(current)selectForecast(current);
 else toast('The visible watches changed. Choose another window.');
},watch=>earth?.watchRegion?.(watch)??watch.region);
$('#timeline-slider').insertAdjacentHTML('beforebegin','<svg id="timeline-activity" role="img" viewBox="0 0 240 20" preserveAspectRatio="none"></svg>');
new ResizeObserver(drawTimeline).observe($('#timeline-activity'));
$('#timeline-slider').oninput=e=>{
 setTimelinePlaying(false);
 const hours=Number(e.target.value);
 e.target.setAttribute('aria-valuetext',new Date(timelineBase(state)+hours*3600000).toISOString());
 timeControls.preview(hours);
 scrubTimer=setTimeout(()=>{scrubTimer=null;timeline(hours);},180);
};
$$('.timeline-ticks [data-hours]').forEach(b=>b.onclick=()=>{
 clearTimeout(scrubTimer);setTimelinePlaying(false);timeline(Number(b.dataset.hours));
});
$('#go-live').onclick=()=>{
 sequences.stop();
 if(state.beforeReplayHours!=null){
  state.hours=state.beforeReplayHours;$('#event-window').value=state.hours;
  state.beforeReplayHours=null;
 }
 clearTimeout(scrubTimer);setTimelinePlaying(false);state.track=null;state.timelineAnchor=null;timeline(0);
};
$('#play').onclick=()=>{
 if(scrubTimer)timeline(Number($('#timeline-slider').value));
 else if(state.track&&state.asOf>=state.track.end)timeline(0);
 else if(!state.playing&&$('#timeline-slider').value==='240')timeline(0);
 setTimelinePlaying(!state.playing);
};
$('#settings-form').onsubmit=async e=>{e.preventDefault();const form=e.target,fd=new FormData(form),c={};for(const [k,v]of fd)c[k]=['triggerDepth','minMagnitude','lookbackDays','windowDays','radiusKm','magnitudeTolerance','deepEscalation'].includes(k)?Number(v):v;c.autoForecast=form.elements.autoForecast.checked;c.rules=Object.fromEntries($$('[data-rule]').map(el=>[el.dataset.rule,el.checked]));try{await api('config',c);$('#settings-result').textContent='Configuration saved. Existing issued forecasts retain their original settings.';await load();}catch(err){$('#settings-result').textContent=err.message;}};
setupImports({api,onComplete:load});
const openWithdrawals=setupWithdrawalReview(api);
const catalogLinks=setupCatalogLinks({api,earth,canWrite:()=>deviceRole!=='viewer'});
function openReplay(value,strict){
 const t=Date.parse(value+'Z');
 if(!Number.isFinite(t)||t>Date.now())return toast('Choose a valid past UTC time.',true);
 if($('#research-dialog').open)$('#research-dialog').close();
 return loadReplay(t,strict?'strict':'catalog-replay');
}
$('#load-replay').onclick=()=>openReplay($('#replay-date').value,$('#strict-replay').checked);
$('#backtest-form').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;$('#backtest-result').textContent='Running forecasts with future observations withheld…';try{const r=await api('backtest',Object.fromEntries(new FormData(e.target)));$('#backtest-result').textContent=r.summary.map(s=>`${s.engine}: ${s.hits}/${s.forecasts} hits${s.precision!==null?' · '+(s.precision*100).toFixed(1)+'%':''}`).join('\n')+'\n\n'+r.method+(r.regionPolicy?'\n'+JSON.stringify(r.targetBounds)+'\n'+r.regionPolicy:'')+'\n\n'+r.limitations.join('\n');await experimentHistory.reload();}catch(err){$('#backtest-result').textContent=err.message;}finally{btn.disabled=false;}};
const analogueReplay=setupAnalogueReplay({selectEvent,toast,isActive:frame=>!state.live&&state.asOf===frame.cutoff&&!document.querySelector('dialog[open]'),showEarth:async(cutoff,show)=>{setTimelinePlaying(false);state.search='';state.filter='all';$('#event-search').value='';filterUI();await showModelEarth(cutoff,'catalog-replay',show);}});
function renderSourceAnalogues(r){analogueReplay.set(r);$('#analogue-result').innerHTML=`<p>${r.matches.length} completed source analogues<br>${esc(r.method)}</p>`+r.matches.map((m,i)=>`<details class="evidence"><summary>${esc(new Date(m.source.time).toISOString().slice(0,10))} · M${m.source.mag.toFixed(1)} · ${Math.round(m.source.depth)} km</summary><p>${m.subsequentCount} local follow-ups · source ${esc(m.source.id)}</p><button class="secondary" data-analogue-replay="${i}">Replay this analogue on Earth</button></details>`).join('');}
function renderNeuralAnalogues(r){analogueReplay.set(r);$('#analogue-result').innerHTML=`<p>${r.searched} eligible sequences · ${r.matches.length} returned<br>${esc(r.method)}</p>${r.queryGraph?'<details class="evidence"><summary>Inspect query graph · '+esc(r.graphVersion??'')+'</summary><pre style="white-space:pre-wrap">'+esc(r.queryGraph)+'</pre><details><summary>Feature source evidence</summary><pre style="white-space:pre-wrap">'+esc(JSON.stringify({...r.queryFeatures,boundaryReference:r.boundaryReference},null,2))+'</pre></details></details>':''}`+r.matches.map((m,i)=>`<details class="evidence"><summary>${esc(new Date(m.source.time).toISOString().slice(0,10))} · M${m.source.mag.toFixed(1)} · similarity ${m.similarity.toFixed(3)}</summary><p>${m.nodeCount} graph nodes · ${m.followUps} local follow-ups${m.largest!==null?' · largest M'+m.largest.toFixed(1):''}</p><pre style="white-space:pre-wrap">${esc(m.graph)}</pre><p>Source event: ${esc(m.source.id)}<br>Graph sources: ${m.nodeIds.map(esc).join(', ')}</p><details><summary>Feature source evidence</summary><pre style="white-space:pre-wrap">${esc(JSON.stringify({midpointStructure:m.midpointStructure,activity:m.activity,routeContext:m.routeContext,boundaryContext:m.boundaryContext},null,2))}</pre></details><button class="secondary" data-analogue-replay="${i}">Replay this analogue on Earth</button></details>`).join('');}
let replaySearchBusy=false;
async function replaySelectedAnalogues(){
 if(replaySearchBusy)return;
 replaySearchBusy=true;
 const eventId=state.selectedEvent?.id,asOf=state.asOf,live=state.live,mode=state.mode;
 try{
  const r=await api('neural-analogues',{eventId,asOf,mode});
  if(!replaySearchStillCurrent({eventId,asOf,live,mode},state)){toast('View changed; the automatic replay was cancelled.');return;}
  renderNeuralAnalogues(r);$('#chat-panel').hidden=true;await analogueReplay.start();
 }catch(e){toast(e.message,true);}finally{replaySearchBusy=false;}
}
$('#analogue-result').addEventListener('click',e=>{const b=e.target.closest('[data-analogue-replay]');if(b)analogueReplay.open(Number(b.dataset.analogueReplay));});
$('#find-analogues').onclick=async()=>{try{const r=await api('analogues',{eventId:state.selectedEvent?.id,asOf:state.asOf,mode:state.mode});renderSourceAnalogues(r);}catch(e){$('#analogue-result').textContent=e.message;}};
$('#find-analogues').insertAdjacentHTML('afterend','<button id="neural-analogues" class="secondary full" style="margin-top:9px">Search neural sequence graphs</button>');
$('#neural-analogues').onclick=async()=>{const button=$('#neural-analogues');button.disabled=true;$('#analogue-result').textContent='Encoding historical sequence graphs with your local embedding model…';try{const r=await api('neural-analogues',{eventId:state.selectedEvent?.id,asOf:state.asOf,mode:state.mode});renderNeuralAnalogues(r);}catch(e){$('#analogue-result').textContent=e.message;}finally{button.disabled=false;}};
$('#settings-form').insertAdjacentHTML('afterend','<p class="muted" style="margin-top:24px">Data and rendering credits: <a href="https://earthquake.usgs.gov/" target="_blank" rel="noreferrer">USGS</a> · <a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noreferrer">Bird PB2002 / fraxen</a> · <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">Solar System Scope (CC BY 4.0)</a> · <a href="https://threejs.org/" target="_blank" rel="noreferrer">Three.js</a>. Earth imagery and lighting are illustrative, not live satellite observations.</p>');
const stream=new EventSource('/api/stream');stream.onmessage=e=>{try{const j=JSON.parse(e.data);if(j.type==='eonet')document.dispatchEvent(new CustomEvent('seismo-eonet'));if(j.type==='weekly-volcanoes')document.dispatchEvent(new CustomEvent('seismo-weekly-volcanoes'));if(j.type==='volcano-status')document.dispatchEvent(new CustomEvent('seismo-volcano-status'));if(j.type==='routes'){clearSelection();load();}if(j.type==='catalog'&&state.live&&!catalogSyncing)load({afterPending:true});if(j.type==='ledger')loadLedger();if(j.type==='protocol'){loadLedger();document.dispatchEvent(new Event('seismo-protocol'));}if(j.type==='randomization')document.dispatchEvent(new CustomEvent('seismo-randomization',{detail:j}));if(j.type==='import')document.dispatchEvent(new CustomEvent('seismo-import',{detail:j.job}));}catch{}};
stream.onerror=()=>{if(location.protocol==='https:')fetch('/api/access',{cache:'no-store'}).then(r=>r.json()).then(a=>{if(!a.authenticated)location.replace('/pair.html?expired=1');}).catch(()=>{});};
$$('[data-mobile]').forEach(b=>b.onclick=()=>{const tab=b.dataset.mobile;document.body.classList.remove('mobile-events','mobile-watches','mobile-copilot');$$('[data-mobile]').forEach(x=>x.classList.toggle('active',x===b));if(tab==='events'){document.body.classList.add('mobile-events');revealEventRow();}if(tab==='watches'){earth?.spatialLayer?.clear();document.body.classList.add('mobile-watches');}if(tab==='copilot'){document.body.classList.add('mobile-copilot');$('#chat-panel').hidden=false;$('#command-input').focus();}else $('#chat-panel').hidden=true;if(tab==='earth')$('#selection').hidden=true;if(tab==='research'){openDialog('#research-dialog');}});
setupStatisticalLab(api);
setupProspective({api,canWrite:()=>deviceRole!=='viewer'});
setupCompletenessLab(api);
if(earth)new Geology(earth,()=>({mode:state.future?'future':state.live?'live':state.mode,provider:state.status?.config.catalogProvider,filters:{hours:state.hours,category:state.filter,search:state.search},analysisId:state.analysis?.analysisId}));
if(earth)new RadialSpacing(earth);
if(earth)new Faults(earth,{getEvent:()=>state.selectedEvent,toast,showTerrain:center=>{
 clearTimeout(scrubTimer);setTimelinePlaying(false);
 openTerrain(earth,center,visibleEvents(),state.asOf);
}});
if(earth)new SpatialLayer(earth);
function loadReplay(cutoff,mode,sequence=false){
  if(!sequence)sequences.stop();
  coverLaterFrame(cutoff,mode);
  state.playbackCutoff=null;
  state.beforeReplayHours??=state.hours;
  setTimelinePlaying(false);state.track=null;state.asOf=cutoff;state.timelineAnchor=cutoff;state.live=false;state.future=false;state.mode=mode;state.hours=720;$('#event-window').value=720;
  clearSelection();return load();
}
async function showModelEarth(cutoff,mode,show){
  if(!earth)throw new Error('WebGL is required for the Earth map');
  const loaded=await loadReplay(cutoff,mode);
  if(state.live||state.future||state.asOf!==cutoff||state.mode!==mode)return;
  if(!loaded||earth.asOf!==cutoff)throw new Error('The requested historical catalog did not load');
  show();
  $('#research-dialog').close();document.body.classList.remove('mobile-events','mobile-watches','mobile-copilot');$$('[data-mobile]').forEach(b=>b.classList.toggle('active',b.dataset.mobile==='earth'));
}
if(earth)new Instruments(earth,{api,getState:()=>state,toast,canWrite:()=>deviceRole!=='viewer',showEarth:(cutoff,show)=>showModelEarth(cutoff,'catalog-replay',show)});
if(earth)new Mechanisms(earth,{api,getState:()=>state,toast,selectEvent});
if(earth)new Volcanoes(earth,{api,getState:()=>state,toast});
if(earth){earth.clearForVolcano=clearSelection;new VolcanoActivity(earth,{api,getState:()=>state,toast,viewer:deviceRole==='viewer'});}
if(earth)new NasaVolcanoes(earth,{api,getState:()=>state,viewer:deviceRole==='viewer'});
if(earth)new WeeklyVolcanoes(earth,{api,getState:()=>state,toast,viewer:deviceRole==='viewer'});
if(earth)setupVolcanoHistory(earth,{api,getState:()=>state,viewer:()=>deviceRole==='viewer',showTerrain:(center,selectedId)=>openTerrain(earth,center,visibleEvents(),state.asOf,{selectedId,cutToSite:true}),pause:()=>{
  clearTimeout(scrubTimer);setTimelinePlaying(false);
},showEarth:(at,show)=>showModelEarth(at,'strict',show),showSelection,toast});
if(earth)new Cratons(earth,{api,getState:()=>state,toast});
if(earth)new Geodesy(earth,{api,getState:()=>state,toast});
if(earth)new SlabSurfaces(earth,{api,getState:()=>state,toast});
if(earth)new Lithosphere(earth);
if(earth)new FocusAnnotation(earth,{getState:()=>state,selectEvent});
setupSpatialLab({api,showEarth:(report,days)=>showModelEarth(report.fit.options.end,'catalog-replay',()=>earth.spatialLayer.show(report,days))});
setupLearnedLab({api,showEarth:({report,projection,mode})=>{if(!state.status)throw new Error('Earth is still loading. Try opening the count map again when the catalog appears.');if(state.status.config.catalogProvider!=='USGS')throw new Error('Select USGS in Settings to match the learned model catalog');return showModelEarth(projection.cutoff,mode,()=>earth.spatialLayer.showLearned(report,projection,mode));}});
setupFlight({earth,getForecast:()=>state.selectedForecast??visibleWatches()[0],toast,prepare:info=>{
 setTimelinePlaying(false);
 if(info.corridor||state.selectedEvent)clearSelection();
 if(earth.mobile)$('[data-mobile="earth"]').click();
 $('#selection').hidden=true;
}});
sound=setupSonification({earth,getState:()=>state,toast});
setupRecording({earth,getState:()=>state,toast});
if(earth)new Relief(earth,{api,getState:()=>state,toast});
if(earth)setupDepthPreview(earth,selectEvent,(event,previewSlab)=>{
 setTimelinePlaying(false);
 openTerrain(earth,event,visibleEvents(),state.asOf,{
   api,viewer:deviceRole==='viewer',previewSlab,mode:state.live?'live':state.mode
 });
});
if(earth)setupVolcanoDirectory(earth,()=>state,()=>setTimelinePlaying(false));
setupSpatialView(earth,()=>state,api,()=>deviceRole!=='viewer');
setupRoutes({earth,api,reload:load,toast,canWrite:()=>deviceRole!=='viewer'});
if(earth)setupSourcePulse(earth,{
 isFuture:()=>state.future,strict:()=>state.mode==='strict',
 prepare:()=>{
   setTimelinePlaying(false);
   clearSelection();
   if(earth.mobile)$('[data-mobile="earth"]').click();
 }
});
if(earth)setupFieldExplorer(earth,{
 api,getState:()=>state,toast,
 replay:(cutoff,mode,point)=>showModelEarth(cutoff,mode,()=>{
   if(!earth.field.visible)$('#field-toggle').click();
   earth.focus(point,2.25);
 }),
 pause:()=>setTimelinePlaying(false),
 show:point=>{
   clearSelection();
   if(earth.mobile)$('[data-mobile="earth"]').click();
   if(!earth.field.visible)$('#field-toggle').click();
   earth.focus(point,2.25);
 }
});
if(earth)setupDepthShell(earth,selectEvent);
if(earth)setupCorridors(earth,api);
if(earth)earth.pauseForGroup=()=>setTimelinePlaying(false);
if(earth)earth.deepSourceTour=()=>{
 const watches=visibleWatches();
 if(inView){earth.surfaceMarkers.update();updateEventList();}
 const events=inView?eventRows:visibleEvents();
 const sources=events.filter(e=>e.type==='earthquake'&&e.depth>300&&sourceWatches(watches,e).length)
   .sort((a,b)=>b.time-a.time);
 if(!sources.length)return toast('No earthquake deeper than 300 km has a visible model target in this view.');
 inspectSource(sources[0],true);
};
setupWorkbench(earth,{toast,prepareSolar(){
 setTimelinePlaying(false);
 clearSelection();
 if(earth.xray||earth.geology?.section||earth.geology?.curvedPath)earth.setXray(false);
 if(earth.mobile)$('[data-mobile="earth"]').click();
}});
if(earth)setupQuakeTour(earth,{
 rows:()=>{
   if(inView){earth.surfaceMarkers.update();updateEventList();}
   return inView?eventRows:earth.events;
 },
 prepare:()=>{
   setTimelinePlaying(false);
   clearSelection();
   $('#chat-panel').hidden=true;
 },
 visit:event=>{
   state.selectedEvent=event;
   if(earth.xray&&event.depth<=300)earth.setXray(false);
   earth.selectEvent(event,{regional:true});
   sound?.selected(event);
   updateEventList(true);
   renderForecasts();
 },
 inspect:selectEvent,clear:clearSelection,toast
});
if(earth?.surfaceMarkers)earth.surfaceMarkers.onViewChange=()=>{
  if(!inView){viewButton.disabled=!earth.surfaceMarkers.visiblePoints||state.future;return;}
  // Never rebuild the event panel on every animation frame during a flight.
  if(!viewTimer)viewTimer=setTimeout(()=>{
    viewTimer=null;
    if(inView)updateEventList(false,false,true);
  },180);
};
$('#watches-toggle')?.addEventListener('click',updateCoverage);
setupRandomizationLab({api,toast});
setupCalibration({api});
// Give each native dialog its visible heading as an accessible name.
function labelDialogs(){for(const [index,dialog] of [...document.querySelectorAll('dialog')].entries()){
 const heading=dialog.querySelector('h1,h2,h3');if(!heading||dialog.hasAttribute('aria-label')||dialog.hasAttribute('aria-labelledby'))continue;
 heading.id ||= `seismosphere-dialog-title-${index}`;dialog.setAttribute('aria-labelledby',heading.id);
}}
labelDialogs();
try{deviceRole=(await setupPhoneAccess(api)).session.role;}catch(e){console.warn('Phone setup:',e.message);}
resolutionHistory=setupResolutionHistory({api,getState:()=>state,toast,reloadLedger:loadLedger,canWrite:()=>deviceRole!=='viewer',showOnEarth:async(f,review)=>{
 setTimelinePlaying(false);state.search='';state.filter='all';$('#event-search').value='';filterUI();
 await showModelEarth(Math.min(review.observationCutoff,f.validUntil),'catalog-replay',()=>{
  const inspect=()=>showSelection(retainedInspector(f,review,esc));
  inspect();earth.showResolvedForecast(f,{...review,basis:'retained'},inspect);
 });$('#ledger-dialog').close();
}});
labelDialogs();
function resumeVolcanoFeeds(){
 if(!state.live||!earth)return;
 for(const layer of [earth.volcanoActivity,earth.weeklyVolcanoes,earth.nasaVolcanoes]){
  if(layer&&(layer.enabled||layer.dialog.open))layer.load({resume:true,viewer:deviceRole==='viewer'});
 }
}
let reconnecting=false;
stream.addEventListener('error',()=>{reconnecting=true;});
stream.addEventListener('open',()=>{
 if(reconnecting&&state.live){
  resumeVolcanoFeeds();
  if(!catalogSyncing)load({afterPending:true});
 }
 reconnecting=false;
});
function resumeLiveCatalog(){
 if(!state.live)return;
 resumeVolcanoFeeds();
 if(deviceRole==='viewer')return load();
 return refreshCatalogOnOpen();
}
let lastCatalogTick=Date.now();
setInterval(()=>{
 const now=Date.now(),wokeFromSleep=now-lastCatalogTick>90000;
 lastCatalogTick=now;
 if(document.visibilityState!=='visible'||!state.live)return;
 if(wokeFromSleep)resumeLiveCatalog();
 else load();
},60000);
window.addEventListener('online',resumeLiveCatalog);
window.addEventListener('pageshow',event=>{if(event.persisted)resumeLiveCatalog();});
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&Date.now()-lastCatalogSync>60000)resumeLiveCatalog();
});
renderFeedDetails=setupCatalogDetails({state,refresh:deviceRole==='viewer'?()=>load({afterPending:true}):refreshCatalogOnOpen,
 viewer:deviceRole==='viewer',renderCatalogBadge,onStale:liveEvents.hide});
load({previewOnly:deviceRole!=='viewer'});
if(deviceRole!=='viewer')refreshCatalogOnOpen();
loadLedger().catch(()=>{});
