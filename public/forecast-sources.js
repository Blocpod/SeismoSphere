import {makeSection,surfaceVector,SECTION_EARTH_KM} from './section-geometry.js';
import {watchAxis} from './watch-geometry.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const utc=value=>Number.isFinite(value)?new Date(value).toISOString():'Not retained';
export function replaySources(forecast){
 if(['Null','Recent-rate'].includes(forecast.engine)||!Number.isFinite(forecast.asOf))return [];
 const retained=new Map((forecast.sourceEvents??[]).map(event=>[event.id,event]));
 return [...new Set(forecast.sources??[])].map(id=>retained.get(id))
  .filter(event=>event&&Number.isFinite(event.time)&&event.time<=forecast.asOf)
  .sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id));
}

// North-up azimuthal equidistant projection. Only distances measured
// from the target center are to scale, including across the dateline.
export function watchLayout(forecast){
 const center=forecast.center;
 const {radial,tangent,normal}=makeSection({...center,bearing:0});
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 function project(v){
  const east=-dot(v,normal),north=dot(v,tangent),size=Math.hypot(east,north);
  const km=Math.atan2(size,dot(v,radial))*SECTION_EARTH_KM;
  if(size<1e-10&&km>1)return null; // Antipode has no unique azimuth.
  return {km,x:km*east/(size||1),y:-km*north/(size||1)};
 }
 const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
 const sources=replaySources(forecast).filter(valid).map(event=>({event,point:project(surfaceVector(event))}));
 const path=['Null','Recent-rate'].includes(forecast.engine)?[]:forecast.path??[];
 const traces=[];
 let extent=forecast.radiusKm;
 for(const {point} of sources)if(point)extent=Math.max(extent,point.km);
 for(let i=1;i<path.length;i++){
  if(!valid(path[i-1])||!valid(path[i]))continue;
  const a=surfaceVector(path[i-1]),b=surfaceVector(path[i]);
  const angle=Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
  if(angle<1e-7||angle>Math.PI-.01)continue;
  const count=Math.max(2,Math.ceil(angle*90));
  let trace=[];
  for(let j=0;j<=count;j++){
   const v=a.map((n,k)=>n*Math.sin(angle*(1-j/count))+b[k]*Math.sin(angle*j/count));
   const p=project(v),last=trace.at(-1);
   if(!p||last&&Math.hypot(last.x-p.x,last.y-p.y)>Math.PI*SECTION_EARTH_KM){
    if(trace.length>1)traces.push(trace);
    trace=[];
   }
   if(p){extent=Math.max(extent,p.km);trace.push(p);}
  }
  if(trace.length>1)traces.push(trace);
 }
 return {sources,traces,extent,axis:watchAxis(forecast)};
}

export function watchDiagram(f,layout){
 const {sources,traces,extent,axis}=layout;
 if(!sources.length&&!traces.length)return '';
 const scale=67/Math.max(1,extent),r=f.radiusKm*scale;
 const xy=p=>[(150+p.x*scale).toFixed(2),(83+p.y*scale).toFixed(2)];
 const lines=traces.map(points=>`<polyline points="${points.map(xy).join(' ')}"/>`).join('');
 const dots=sources.map(({point},i)=>{
  if(!point)return '';
  const [x,y]=xy(point);
  return `<g data-source="${i}" transform="translate(${x} ${y})"><circle r="11"/><text y="3.5">${i+1}</text></g>`;
 }).join('');
 return `<div class="watch-diagram"><div class="watch-map">
 <svg viewBox="0 0 300 166" role="img" aria-label="North up. Amber disk shows the ${f.radiusKm} km watch radius. Numbers mark retained sources in time order.">
 <defs><radialGradient id="watch-zone"><stop stop-color="#ffbf5c" stop-opacity=".46"/><stop offset=".7" stop-color="#ed9e32" stop-opacity=".06"/><stop offset="1" stop-color="#ffb348" stop-opacity=".29"/></radialGradient></defs>
 <path d="M8 83H292M150 7V159" stroke="#5a9ec250" stroke-dasharray="3 5"/>
 <circle cx="150" cy="83" r="67" fill="none" stroke="#8cc8fd33"/>
 <circle cx="150" cy="83" r="${r}" stroke="#ffbd60" fill="url(#watch-zone)"/>
 ${axis?`<ellipse cx="150" cy="83" rx="${axis.minorKm*scale}" ry="${axis.majorKm*scale}" transform="rotate(${axis.bearing} 150 83)" fill="#ffae4566" stroke="#ffe2aa"/>`:''}
 <g stroke="#5adfff" fill="none" stroke-width="1.8">${lines}</g>
 <path d="M150 77l6 6-6 6-6-6Z" fill="#ffe8a7"/>
 ${dots}
 <text x="13" y="20">↑ N</text><text x="288" y="153" text-anchor="end">${Math.round(extent)} km</text>
 <g class="measure-pin" visibility="hidden" fill="none" stroke="#fff" pointer-events="none"><circle r="6" stroke="#081322" stroke-width="4"/><circle r="6" stroke-width="2"/><circle r="1.4" fill="#081322"/></g>
 </svg></div>
 <p>Amber target${lines?' · cyan model path':''}<br><output aria-live="polite">Tap the map to measure from the center</output></p></div>
 ${axis?`<p class="watch-note">Path leg ${axis.leg} · ${(axis.bearing.toFixed(1)%360).toFixed(1)}° from north. The inner oval shows path alignment only. The full ${f.radiusKm} km circle sets the scoring boundary.</p>`:''}`;
}
export function forecastSources(forecast){
 const ids=[...new Set(forecast.sources??[])],events=forecast.sourceEvents??[];
 if(!ids.length)return '<p class="muted">No individual source earthquakes are identified for this control.</p>';
 return '<h3>Source observations</h3><p class="muted">Retained inputs for this watch. Later catalog revisions may differ. Expand a source to inspect its original values.</p>'+ids.map(id=>{
  const e=events.find(event=>event.id===id);if(!e)return `<details class="evidence"><summary>${esc(id)}</summary><p>Source identifier retained; individual observation values are unavailable in this record.</p></details>`;
  const url=typeof e.url==='string'&&/^https:\/\/earthquake\.usgs\.gov\//.test(e.url)?`<a class="secondary" href="${esc(e.url)}" target="_blank" rel="noreferrer">Current USGS record ↗</a>`:'';
  return `<details class="evidence forecast-source"><summary>M${esc(e.mag)} · ${esc(e.depth)} km · ${esc(e.place??id)}</summary><p><strong>Retained catalog observation</strong><br>${esc(e.provider??'Provider not retained')} · ${esc(id)}<br>Origin: ${esc(utc(e.time))}<br>Latitude ${esc(e.lat)}° · longitude ${esc(e.lon)}°<br>Magnitude ${esc(e.mag)} ${esc(e.magType??'')} · depth ${esc(e.depth)} km<br>Received here: ${esc(utc(e.observedAt))}</p>${url}</details>`;
 }).join('');
}

export function forecastRoutes(forecast){
 if(['Null','Recent-rate'].includes(forecast.engine))return '<p class="muted">Matched control: magnitude, radius and time envelope are inherited from a model candidate; the control changes the center. It does not use a Dutchsinse pressure route. Any inherited route fields in a legacy record remain in its raw evidence, not as control reasoning.</p>';
 const ids=[...new Set(forecast.routeIds??(forecast.routeId?[forecast.routeId]:[]))],path=forecast.path??[];
 if(!ids.length&&!path.length)return '';
 const routes=ids.map(id=>{
  const p=forecast.routeProvenance?.find(p=>p.id===id);let link='';
  try{const url=new URL(p?.sourceUrl);if(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password)link=`<a class="secondary" href="${esc(url.href)}" target="_blank" rel="noreferrer">Route source reference ↗</a>`;}catch{}
  return `<li><strong>${esc(id)}</strong><p>${p?'Retained provenance label: '+esc(p.status):'Route provenance not retained.'}${p?.locator?'<br>Source location: '+esc(p.locator):''}${p?.notes?'<br>'+esc(p.notes):''}</p>${link}</li>`;
 }).join('');
 const vertices=path.map((p,i)=>`<li>Vertex ${i+1}: ${esc(p.lat)}° latitude, ${esc(p.lon)}° longitude</li>`).join('');
 return `<details class="evidence forecast-route"><summary>Route ancestry and ordered path · ${ids.length} ${ids.length===1?"route":"routes"} / ${path.length} vertices</summary><p>Retained model geometry, not a measured pressure-transfer path. Source-traced labels describe entered provenance; they are not independent validation.</p>${ids.length?'<ol>'+routes+'</ol>':'<p>No configured route is identified for this candidate geometry.</p>'}${path.length?'<h4>Candidate path in stored order</h4><ol>'+vertices+'</ol>':''}</details>`;
}
