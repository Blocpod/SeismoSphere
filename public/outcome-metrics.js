import {nearestOnSegment} from './fault-geometry.js';

export function retainedInspector(f,review,esc){
 const r=review.result,e=r.event;
 const iso=t=>Number.isFinite(t)?new Date(t).toISOString():'Unavailable';
 return `<div class="watch-inspection result-inspection" data-outcome="${esc(r.status)}">
  <span class="eyebrow">${esc(r.status)} · ${esc(f.engine)} · RETAINED</span>
  <h2>${esc(f.region)}</h2>
  <p class="watch-window">${f.radiusKm} km radius · M${f.magnitude.min}–${f.magnitude.max}</p>
  ${e?`<p>M${e.mag} · ${esc(e.place??e.id)}<br>${Number.isFinite(r.spatialErrorKm)?r.spatialErrorKm.toFixed(1)+' km from target center':'Distance unavailable'}</p>`:'<p>No event assigned in this assessment.</p>'}
  <div class="result-actions"><button class="secondary" data-replay-result>Replay result</button><button class="secondary" data-resolution-history="${esc(f.id)}">Review history</button></div>
  <p>${esc(r.reason??(e?'The assigned event meets this assessment’s criteria.':'See the saved review for details.'))}</p>
  <details class="evidence"><summary>Frozen watch &amp; evidence</summary>
   <p>${esc(f.id)} · ${iso(f.validFrom)} through ${iso(f.validUntil)}</p>
   ${e?`<p>Retained event ${esc(e.id)} · ${iso(e.time)}</p>${outcomeMetricsHtml(f,r)}`:''}
   <p class="muted">Review ${esc(review.id)} · received ${iso(review.createdAt)} · observation cutoff ${iso(review.observationCutoff)}</p>
  </details>
  <p class="watch-note">The rim marks the frozen radius. ${e?'The small ring marks the saved epicenter. ':''}The inward glow indicates a result. Background events and draft watches use the revised catalog.</p>
 </div>`;
}

const coordinate=p=>p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180;
// Derived inspection only: never alter the immutable scorer or its saved result.
export function pathDistanceKm(path,event){
 if(!coordinate(event)||!Array.isArray(path)||path.length<2||!path.every(coordinate))return null;
 let distance=Infinity;
 for(let i=1;i<path.length;i++){
  const segment=nearestOnSegment(event,path[i-1],path[i]);
  if(segment.ambiguous)return null;
  distance=Math.min(distance,segment.distanceKm);
 }
 return Number.isFinite(distance)?distance:null;
}

export function outcomeMetricsHtml(f,result){
 if(!result?.event)return '';
 const pathDistance=pathDistanceKm(f.path,result.event);
 const number=value=>Number.isFinite(value)?value.toFixed(3):'unavailable';
 return `<dl class="outcome-metrics"><dt>Epicentral error from target center</dt><dd>${number(result.spatialErrorKm)} km</dd><dt>Magnitude error from central estimate</dt><dd>${number(result.magnitudeError)}</dd><dt>Event distance from frozen route</dt><dd>${pathDistance===null?'Unavailable — no complete, unambiguous route':number(pathDistance)+' km'}</dd><dt>Elapsed time after window start</dt><dd>${number(result.timingDays)} days</dd></dl><p class="muted">Route distance is the shortest surface distance to the frozen path segments, not a propagation distance or a scoring criterion. Elapsed time is not temporal prediction error: this forecast specifies a window, not an exact event time.</p>`;
}
