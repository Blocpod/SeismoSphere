import {stressLegend} from './stress-geometry.js';
import {eventKeys} from './event-colors.js';
export function depthShellLegend({depthShell:s}){
 return s?`Depth ${s.center} ± ${s.halfWidth} km · ${s.count} of ${s.total} events${s.clamped?' · shell hidden at core clamp':' · faint outside band'}`:'';
}
export function eventMarkerLegend(presentation){
 const mode=presentation.eventColor;
 const colors=mode==='magnitude'?'Magnitude · cyan <4, yellow 4–<5, orange 5–<6, red 6+':'Depth · teal <70, amber 70–300, purple >300 km';
 return 'Circles: earthquakes · Diamonds: other / unknown types · '+colors+' · Gold rim: watch source';
}
export function slabSurfaceLegend(slab){
 if(!slab)return [];
 return [`SLAB2 · ${slab.region} · STATIC MODEL · DEPTH ${slab.depthScale}×${slab.depthScale>1?' EXAGGERATED':''}${slab.fold?' · INTERPOLATED FOLD':''}`,...(slab.uncertaintyEnvelope?['ENVELOPE: DEPTH ±1 PDF STANDARD DEVIATION · NOT A CONFIDENCE INTERVAL']:[])];
}
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=time=>new Date(time).toISOString();
const credits=[
  {name:'Earth imagery: Solar System Scope / Three.js, CC BY 4.0',url:'https://www.solarsystemscope.com/textures/'},
  {name:'Plate geometry: Bird (2003), PB2002 / fraxen, ODC Attribution',url:'https://github.com/fraxen/tectonicplates'},
  {name:'USGS earthquake catalog',url:'https://earthquake.usgs.gov/fdsnws/event/1/'},
  {name:'EMSC earthquake catalog (when selected)',url:'https://www.seismicportal.eu/fdsnws/event/1/'},
  {name:'Slab2 contours (when enabled): Hayes et al. (2018)',url:'https://doi.org/10.1126/science.aat4723'}
];
export function figureDownloadLinks(container,capture){
 for(const [format,type] of [['png','image/png'],['svg','image/svg+xml'],['json','application/json']]){
  const link=container.querySelector('#figure-'+format),previous=link.getAttribute('href');if(previous)URL.revokeObjectURL(previous);
  link.removeAttribute('href');link.removeAttribute('download');
  if(capture){link.href=URL.createObjectURL(format==='png'?capture.png:new Blob([capture[format]],{type}));link.download=capture.name+'.'+format;}
 }
}
function dataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});}
async function png(svg){
  const img=new Image();img.src=await dataURL(new Blob([svg],{type:'image/svg+xml'}));await img.decode();
  const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=1800;canvas.getContext('2d').drawImage(img,0,0);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG conversion failed')),'image/png'));
}
export function reviewEventLegend(review,volcano){
  if(volcano)return [
    `VOLCANO REPLAY · ${volcano.name} · ${volcano.source} · Received ${iso(volcano.at)}`,
    'White location ring · symbol only · saved source '+volcano.id.slice(0,12)
  ];
  if(review?.forecastId){
    const lines=[`FROZEN WATCH · ${review.forecastId} · ${review.status}`];
    if(review.event)lines.push(`Retained event · ${review.event.id} · M${review.event.mag} · ${review.event.depth} km · ${iso(review.event.time)}`);
    else lines.push('No event assigned in this assessment');
    if(review.basis)lines[0]+=` · ${review.mode} · ${review.engine} · ${review.basis}`;
    return lines;
  }
  return review?[`SAVED REVIEW EVENT · ${review.event.id} · M${review.event.mag} · ${review.event.depth} km · ${iso(review.event.time)}`,
    `Review ${review.reviewId.slice(0,12)} · ${review.engine} uncovered · background uses current revised catalog`]:[];
}
export function sceneEvidence(earth,state,title,capture){
  const volcanoObservation=earth.selectionGroup?.visible?
    earth.selectionGroup.children.find(c=>c.visible&&c.userData?.volcanoObservation)?.userData.volcanoObservation??null:null;
  const reliefSurface=earth.relief?.evidence({globalFrame:!!capture.image})??null,mappedFaults=earth.faults?.enabled?earth.faults.evidence():null,geologicalSection=earth.geology?.evidence()??null,seismicStations=earth.instruments?.evidence()??null,focalMechanism=earth.mechanisms?.evidence()??null,volcanoReference=earth.volcanoes?.evidence()??null,cratonReference=earth.cratons?.evidence()??null,gnssVelocities=earth.geodesy?.evidence()??null;
  const layers={presentation:earth.presentationEvidence(),routeEditorDraft:earth.routeEditorEvidence??null,xray:earth.xray,section:!!earth.geology?.section,curvedSection:geologicalSection?.frame.kind==='curved',sectionAnchor:earth.geology?.section?earth.geology.anchor:null,slabContours:!!earth.geology?.slabsEnabled,plates:earth.plates.visible,paths:earth.pathGroup.visible,field:earth.field.visible,forecastVolumes:earth.forecastGroup.visible,depthScale:earth.depthScale};
  const mode=state.future?'FUTURE · HYPOTHESES ONLY':state.live?'LIVE CATALOG SNAPSHOT':state.mode==='strict'?'STRICT OBSERVATION REPLAY':'REVISED-CATALOG HINDCAST';
  const payload=structuredClone({schema:'seismosphere.figure.v1',title,capturedAt:iso(Date.now()),analysisCutoff:iso(state.analysis.asOf),observationCutoff:iso(earth.asOf),displayTime:iso(state.future?state.displayTime:state.asOf),mode,provider:state.status.config.catalogProvider,feed:state.status.feed,filters:{hours:state.hours,category:state.filter,search:state.search,watchFilter:state.watchFilter??null},layers,camera:capture.camera,
    render:{width:2400,height:1800,earthRasterWidth:capture.width,earthRasterHeight:capture.height,eventLimit:null,pointSelection:geologicalSection?'All observations inside the current section corridor and Earth filters':'All filtered observations including the hidden hemisphere and subsurface points',actualPointEvents:geologicalSection?geologicalSection.events:[...earth.events].sort((a,b)=>b.mag-a.mag),plateLabels:capture.labels,focusAnnotation:capture.focusAnnotation??null},
    lithosphere:earth.lithosphere?.evidence()??null,staticStress:earth.stressLayer?.evidence()??null,radialSpacing:earth.radialSpacing?.evidence()??null,weeklyVolcanoes:earth.weeklyVolcanoes?.evidence()??null,volcanoActivity:earth.volcanoActivity?.evidence()??null,slabSurfaces:earth.slabSurfaces?.evidence()??null,reliefSurface,geologicalSection,seismicStations,focalMechanism,volcanoReference,cratonReference,gnssVelocities,volcanoObservation,savedReviewEvent:earth.selectionGroup?.visible&&earth.selectionGroup.children.length?earth.selectionGroup.userData.reviewEvent??null:null,selectedEvent:state.selectedEvent,selectedForecast:state.selectedForecast,analysis:state.analysis,displayedForecasts:earth.forecasts,highlightedTravelPath:earth.travelPoints??[],spatialETAS:earth.spatialLayer?.report?.family==='learned'?null:earth.spatialLayer?.evidence()??null,learnedModel:earth.spatialLayer?.report?.family==='learned'?earth.spatialLayer.evidence():null,mappedFaults,figureLicense:mappedFaults?'CC BY-SA 4.0; source attributions retained':'Source imagery and dataset terms apply',credits:[...credits,...(earth.weeklyVolcanoes?.evidence()?[{name:"Global Volcanism Program, Smithsonian Institution: selected preliminary weekly reports",url:"https://volcano.si.edu/",terms:"https://volcano.si.edu/gvp_termsofuse.cfm"}]:[]),...(earth.volcanoActivity?.evidence()?[{name:'USGS Volcano Hazards Program status; ground alerts and aviation codes are separate',url:'https://volcanoes.usgs.gov/vsc/api/volcanoApi/'}]:[]),...(reliefSurface?[{name:reliefSurface.provenance.citation,url:reliefSurface.provenance.homepage,doi:reliefSurface.provenance.doi}]:[]),...(gnssVelocities?gnssVelocities.provenance.citations:[]),...(cratonReference?[{name:cratonReference.provenance.citation,url:cratonReference.provenance.source,doi:cratonReference.provenance.doi,license:cratonReference.provenance.license}]:[]),...(volcanoReference?[{name:volcanoReference.provenance.citation,url:volcanoReference.provenance.homepage,doi:volcanoReference.provenance.doi,terms:volcanoReference.provenance.termsUrl}]:[]),...(focalMechanism?[{name:'USGS published focal mechanism / moment tensor; product identity and receipt retained',url:'https://ghsc.code-pages.usgs.gov/hazdev/pdl/userguide/products/known-types/moment-tensor.html'}]:[]),...(seismicStations?[{name:'EarthScope NSF NGF station metadata; contributing network identifiers retained',url:'https://service.earthscope.org/fdsnws/station/1/'}]:[]),...(mappedFaults?[{name:'GEM mapped active faults: Styron & Pagani (2020), CC BY-SA 4.0; source vertices retained, rendered on a sphere',url:mappedFaults.provenance.source,licenseUrl:mappedFaults.provenance.licenseUrl}]:[])],
    limitations:[reliefSurface&&reliefSurface.display.elevationColors?'ETOPO elevation colors on a sampled static reference surface; not a live survey.':earth.scientific?'Unlit illustrative day composite; not live satellite imagery or a terrain measurement.':'Illustrative Earth composites and cinematic lighting; not live satellite imagery.','Research model match is not probability; D-SPF is a derived, unitless hypothesis field.','Routes illustrate model hypotheses. Arrows show modeled direction. Timing and arc height are schematic. The network has no verified Dutchsinse map attribution.','Strict replay uses installation reception times; revised historical catalogs include later corrections.','Cutaway uses reference layers and a schematic uniform 35 km crust; Slab2 contours are a published geometry model.','Camera is reframed for the whole Earth; this is not a pixel-identical workspace screenshot.','The checksum identifies this evidence file; it does not establish an independent timestamp or prospective skill.']});
  const pulse=earth.sourcePulse?.evidence();
  if(pulse){
    payload.sourcePulse=structuredClone(pulse);
    payload.limitations.push(pulse.method);
  }
  return payload;
}
export function setupFigure({earth,getState,toast}){
  const button=document.createElement('button');button.id='figure-open';button.textContent='↓ Figure';button.setAttribute('aria-label','Export Earth figure');document.querySelector('.globe-toolbar').appendChild(button);
  const dialog=document.createElement('dialog');dialog.id='figure-dialog';dialog.className='wide-dialog';
  dialog.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">A VIEW WITH ITS EVIDENCE</span><h2>Export Earth figure</h2><p>A fixed snapshot of this view. Your workspace keeps running.</p></div><button class="icon-btn" id="figure-close" aria-label="Close figure export">×</button></div><form id="figure-form" class="figure-form"><label>Figure title<input id="figure-title" maxlength="72" value="A living Earth · seismic observations" required></label><button class="primary" type="submit">Capture current Earth</button></form><p class="muted">2400 × 1800 pixels. The whole Earth is framed from your current direction. SVG retains editable captions around a raster globe. Export does not issue a forecast.</p><div id="figure-status" role="status"></div><img id="figure-preview" alt="Captured Earth figure, including observation cutoff and model-layer disclosure" hidden><div class="figure-downloads" hidden><a id="figure-png" class="primary">Download PNG</a><a id="figure-svg" class="secondary">Download SVG + metadata</a><a id="figure-json" class="secondary">Download evidence JSON</a></div>`;
  document.body.appendChild(dialog);let current=null,busy=false;
  button.onclick=()=>dialog.showModal();dialog.querySelector('#figure-close').onclick=()=>dialog.close();
  const status=dialog.querySelector('#figure-status'),preview=dialog.querySelector('#figure-preview'),downloads=dialog.querySelector('.figure-downloads');
  dialog.querySelector('#figure-form').onsubmit=async event=>{
    event.preventDefault();if(busy)return;busy=true;const submit=event.submitter;submit.disabled=true;current=null;figureDownloadLinks(downloads,null);downloads.hidden=true;preview.hidden=true;status.textContent='Capturing Earth and matching evidence…';
    try{
      if(!earth)throw new Error('3D rendering is unavailable in this browser.');
      const state=getState();if(!state.analysis)throw new Error('Wait for the catalog to load.');
      // Clone evidence and render synchronously, before awaiting hashing or PNG encoding.
      const capture=earth.captureFigure(),title=dialog.querySelector('#figure-title').value.trim()||'SeismoSphere Earth figure';
      const payload=sceneEvidence(earth,state,title,capture),{layers,mode,mappedFaults,geologicalSection}=payload;
      const evidence=JSON.stringify(payload),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(evidence)))].map(v=>v.toString(16).padStart(2,'0')).join('');
      const count=payload.render.actualPointEvents.length,view=layers.curvedSection?'CURVED OBSERVATION PROFILE':layers.section?(geologicalSection.cutaway?.mode==='hemisphere'?'HEMISPHERE CUTAWAY':'RADIAL CUTAWAY'):layers.xray?'SUBSURFACE X-RAY':'ORBITAL VIEW';
      const text=(x,y,value,size=22,fill='#b8cdd5',extra='')=>`<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-size="${size}" fill="${fill}" paint-order="stroke" stroke="#080f17" stroke-width="4" stroke-linejoin="round" ${extra}>${escape(value)}</text>`;
      const pulse=payload.sourcePulse;
      const subtitle=`${mode}  /  ${payload.provider}  /  ${count.toLocaleString('en-US')} plotted events`+
        (pulse?`  /  MODEL SHELL ${pulse.radiusKm.toFixed(1)} of ${pulse.chordKm.toFixed(1)} km · illustrative distance only`:'');
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="2400" height="1800" viewBox="0 0 2400 1800"><title>${escape(title)}</title><desc>${escape(subtitle)}. Analysis cutoff ${escape(payload.analysisCutoff)}. Research hypotheses are uncalibrated.</desc><metadata id="seismosphere-evidence">${escape(JSON.stringify({sha256:hash,evidence:payload}))}</metadata><rect width="2400" height="1800" fill="#080f17"/><rect x="80" y="66" width="48" height="4" fill="#9de6d4"/>${text(145,77,'SEISMOSPHERE / EARTH INTELLIGENCE LABORATORY',19,'#9de6d4','letter-spacing="3"')}${text(80,144,title,40,'#edf6f7')}${text(80,187,subtitle,22)}<image x="200" y="210" width="2000" height="1300" xlink:href="${capture.image}"/>${capture.labels.map(l=>text(l.x+200,l.y+210,l.text,16,'#b9dbe4','text-anchor="middle" letter-spacing="2"')).join('')}${text(80,248,(layers.presentation.style==='scientific'?'SCIENTIFIC · ':'')+view,19,'#9de6d4')}${text(80,282,`DEPTH ${layers.depthScale}×${layers.depthScale>1?' · EXAGGERATED':''}`,19)}${text(80,316,layers.curvedSection?`${geologicalSection.frame.segments.length} segments · ±${geologicalSection.frame.halfWidthKm} km · ${geologicalSection.slabSamples?.samples.length??0} Slab2 vertices`:layers.section?`±${geologicalSection.frame.halfWidthKm} km corridor · ${geologicalSection.frame.bearing.toFixed(1)}° bearing · reference layers`:depthShellLegend(layers.presentation)||'Surface projections in orbital view; actual hypocenters in X-ray',17)}${payload.staticStress?stressLegend(payload.staticStress).map((line,i)=>text(80,350+i*26,line,20,'#cddfe5')).join(''):''}${reviewEventLegend(payload.savedReviewEvent,payload.volcanoObservation).map((line,i)=>text(80,420+i*26,line,20,'#e1fff5')).join('')}${text(80,1186,eventMarkerLegend(layers.presentation),18,'#b3d4ff')}${text(80,1485,`ANALYSIS CUTOFF  ${payload.analysisCutoff}   /   OBSERVATIONS  ${payload.observationCutoff}`,20)}<line x1="80" y1="1515" x2="2320" y2="1515" stroke="#314754"/>${[...eventKeys[layers.presentation.eventColor],['#ecc18c','Model watch · uncalibrated']].map(([color,label],i)=>`<circle cx="${90+i*440}" cy="1553" r="7" fill="${color}"/>${text(111+i*440,1560,label,22)}`).join('')}${text(80,1605,`LAYERS  ${[layers.plates?'PB2002 plates':null,layers.slabContours?'Slab2 contours':null,layers.paths?'illustrative paths':null,layers.field?'D-SPF '+(layers.presentation.hypothesisField?.style??'model'):null,payload.staticStress?'Static stress samples (signed MPa)':null,payload.focalMechanism?'USGS mechanism (symbol size ≠ rupture extent)':null,payload.volcanoReference?'GVP volcano reference (static)':null].filter(Boolean).join(' · ')||'Earthquake observations'}`,20)}${text(80,1645,layers.presentation.style==='scientific'?'Scientific rendering. Model match is not probability. Unlit surface; no cinematic effects.':'Research visualization. Model match is not probability. Imagery is illustrative; lighting is cinematic.',21,'#d6c29e')}${text(80,1684,'Sources: USGS / EMSC catalog · Bird (2003), PB2002 / fraxen · Solar System Scope / Three.js (CC BY 4.0).',18)}${text(80,1717,'Slab contours when enabled: Hayes et al. (2018), doi:10.1126/science.aat4723. Full provenance in matching JSON.',18)}${text(80,1760,`EVIDENCE SHA-256  ${hash}`,17,'#8aa8b7')}</svg>`;
      const stationSvg=payload.seismicStations?svg.replace('</svg>',text(80,1410,`STATION METADATA · ${payload.seismicStations.visibleChannels.length} CHANNEL EPOCHS · EARTHSCOPE NSF NGF · NOT DETECTION STATUS`,18,'#b3d4ff')+'</svg>'):svg;
      const finalSvg=mappedFaults?stationSvg.replace('</svg>',text(80,1741,'GEM faults: Styron & Pagani (2020), mapped reference rendered on a sphere. Figure: CC BY-SA 4.0 · creativecommons.org/licenses/by-sa/4.0/',16,'#ffc3b0')+'</svg>'):stationSvg;
      const labeledSvg=payload.learnedModel?finalSvg.replace('</svg>',text(80,1445,(payload.learnedModel.projection.model==='tectonic'?'PB2002 TECTONIC':payload.learnedModel.projection.model==='ensemble'?'WEIGHTED ENSEMBLE':'LEARNED CELL GRAPH')+' · M ≥ 5 · 7-DAY EXPECTED CATALOG COUNTS · BROAD CELLS · UNCALIBRATED',20,'#b3d4ff')+'</svg>'):payload.spatialETAS?finalSvg.replace('</svg>',text(80,1445,`SPATIAL ETAS · M ≥ ${payload.spatialETAS.options.minMagnitude} · ${payload.spatialETAS.horizonDays}-DAY DIRECT COMPONENT · LOG COLORS · EXCLUDES FUTURE CASCADES`,20,'#b3d4ff')+'</svg>'):finalSvg;
      const annotatedSvg=capture.focusAnnotation?labeledSvg.replace('</svg>',`<circle cx="${capture.focusAnnotation.x+200}" cy="${capture.focusAnnotation.y+210}" r="11" fill="none" stroke="#e1fff5" stroke-width="2"/>`+text(80,350,capture.focusAnnotation.anchor+' · '+capture.focusAnnotation.measure,18,'#e1fff5')+text(80,377,capture.focusAnnotation.place.slice(0,100),17,'#d0e8e1')+'</svg>'):labeledSvg;
      const reliefSvg=payload.reliefSurface?annotatedSvg.replace('</svg>',text(80,1378,`ETOPO 2022 · ${payload.reliefSurface.display.scale?payload.reliefSurface.display.scale+'× RELIEF':'SEAFLOOR SHADING'}${payload.reliefSurface.display.scale>1?' · EXAGGERATED':''} · ${payload.reliefSurface.display.globalDisplacement?6:9}-ARC-MINUTE GRID · STATIC REFERENCE · doi:10.25921/fd45-gt74`,18,'#b3d4ff')+'</svg>'):annotatedSvg;
      const slabSvg=payload.slabSurfaces?reliefSvg.replace('</svg>',text(80,1346,'SLAB2 SURFACE · '+payload.slabSurfaces.region+' · '+payload.slabSurfaces.depthScale+'× DEPTH · STATIC MODEL · doi:10.5066/F7PV6JNV',18,'#b3d4ff')+slabSurfaceLegend(payload.slabSurfaces).slice(1).map(line=>text(80,1250,line,18,'#b3d4ff')).join('')+'</svg>'):reliefSvg;
      const activitySvg=payload.volcanoActivity?slabSvg.replace('</svg>',text(80,1314,'USGS VOLCANO STATUS · CHECKED '+iso(payload.volcanoActivity.checkedAt)+(payload.volcanoActivity.stale?' · STALE CHECK':'')+' · AVIATION COLORS; GROUND ALERTS SEPARATE',18,'#b3d4ff')+'</svg>'):slabSvg;
      const weeklySvg=payload.weeklyVolcanoes?activitySvg.replace('</svg>',text(80,1282,'Global Volcanism Program, Smithsonian Institution · PUBLISHED '+(payload.weeklyVolcanoes.publishedAt??'UNKNOWN')+(payload.weeklyVolcanoes.publicationOld?' · OLDER PUBLICATION':''),18,'#b3d4ff')+'</svg>'):activitySvg;
      const lithoSvg=payload.lithosphere?weeklySvg.replace('</svg>',text(80,1218,'LITHO1.0 · '+payload.lithosphere.depthScale+'× DEPTH · FACETED STATIC MODEL · Pasyanos et al. (2014), doi:10.1002/2013JB010626',18,'#b3d4ff')+'</svg>'):weeklySvg;
      const image=await png(lithoSvg);current={svg:lithoSvg,png:image,json:JSON.stringify({sha256:hash,hashMethod:'SHA-256 of UTF-8 JSON.stringify(evidence), preserving property order',evidence:payload},null,2),name:`seismosphere-${hash.slice(0,12)}`};
      figureDownloadLinks(downloads,current);preview.src=await dataURL(image);preview.hidden=false;downloads.hidden=false;status.textContent=`Captured ${payload.capturedAt} · Evidence ${hash.slice(0,12)}. Downloads all refer to this capture.${mappedFaults?' Includes GEM faults: this figure is CC BY-SA 4.0, with source credits and changes retained.':''}`;
    }catch(error){status.textContent=error.message;toast(error.message,true);}finally{busy=false;submit.disabled=false;}
  };
}
