import {sectionRelief,paintRelief,crustBands} from './section-relief.js';
import {eventColor} from './event-colors.js';
import {makeSection,sectionCoordinates,sectionSlabs} from './section-geometry.js';

// Initial great-circle course, including when a pick crosses the date line.
export function profileBearing(origin,target){
  const rad=Math.PI/180,a=origin.lat*rad,b=target.lat*rad,d=(target.lon-origin.lon)*rad;
  const east=Math.sin(d)*Math.cos(b);
  const north=Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d);
  return Math.hypot(east,north)<1e-10?null:(Math.round(Math.atan2(east,north)/rad)+360)%360;
}

export function eventSection(event,events,bearing,features,halfWidthKm=100){
  const frame=makeSection({lat:event.lat,lon:event.lon,bearing,lengthKm:1600,halfWidthKm});
  const points=[];
  for(const row of events){
    const {inside,alongKm}=sectionCoordinates(row,frame);
    if(inside)points.push({row,alongKm});
  }
  const slabs=features?sectionSlabs(features,frame):[];
  return {frame,points,slabs};
}

export function drawEventSection({points,slabs,frame},selected,{samples=[],shallow=false}={}){
  let low=Math.min(0,selected.depth),high=Math.max(700,selected.depth);
  for(const {row} of points){low=Math.min(low,row.depth);high=Math.max(high,row.depth);}
  for(const {depth} of slabs){low=Math.min(low,depth);high=Math.max(high,depth);}
  const detail=shallow&&selected.depth<=80&&selected.depth>=-10;
  low=detail?-10:Math.floor(low/100)*100;
  high=detail?80:Math.ceil(high/100)*100;
  const x=km=>169+km*135/800,y=km=>56+(km-low)*138/(high-low);
  const fmt=n=>n.toFixed(2);
  const ticks=[],step=detail?20:high-low>1000?500:200;
  for(let km=Math.ceil(low/step)*step;km<=high;km+=step)
    ticks.push(`<path d="M34 ${y(km)}h270"/><text x="29" y="${y(km)+4}">${km}</text>`);
  const paths=slabs.map(({depth,a,b})=>`M${fmt(x(a.alongKm))} ${fmt(y(depth))}H${fmt(x(b.alongKm))}`).join('');
  const dots=points.map(({row,alongKm},i)=>row.id===selected.id||row.depth>high||row.depth<low?'':`<circle data-neighbor="${i}" cx="${fmt(x(alongKm))}" cy="${fmt(y(row.depth))}" r="${Math.max(2,Math.min(6,2.5*10**((row.mag-4)*.14)))}" fill="${eventColor(row,'depth')}"/>`).join('');
  const d=y(selected.depth),label=selected.depth.toFixed(1)+' km',color=eventColor(selected,'depth');
  const axis=frame.bearing,back=(axis+180)%360;
  const direction=deg=>['N','NE','E','SE','S','SW','W','NW'][Math.round(deg/45)%8];
  const bearing=axis===90?'west to east':axis===0?'south to north':back+'° to '+axis+'°';
  const count=detail?points.filter(p=>p.row.depth>=low&&p.row.depth<=high).length+' of '+points.length:points.length;
  const above=d>128,callout=d+(above?-26:26);
  return `<svg viewBox="0 0 328 222" data-low="${low}" data-high="${high}" role="img" aria-label="Cross-section from ${bearing}. Selected catalog depth ${label}. Depth range ${low} to ${high} km. Filtered observations in range, ${count}.">
    <defs>
      <linearGradient id="section-rock" x2="0" y2="1"><stop stop-color="#103448"/><stop offset=".23" stop-color="#0b2335"/><stop offset=".69" stop-color="#201f36"/><stop offset="1" stop-color="#472638"/></linearGradient>
      <linearGradient id="section-side" x2="0" y2="1"><stop stop-color="#31637b"/><stop offset=".5" stop-color="#141c2a"/><stop offset="1" stop-color="#432234"/></linearGradient>
      <radialGradient id="depth-halo"><stop stop-color="${color}" stop-opacity=".82"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
      <clipPath id="section-face"><rect x="34" y="56" width="270" height="138"/></clipPath>
    </defs>
    <path d="M304 56l16 -23v138l-16 23Z" fill="url(#section-side)" stroke="#79ccff42"/>
    <rect x="34" y="56" width="270" height="138" fill="url(#section-rock)" stroke="#86c3e25c"/>
    <g clip-path="url(#section-face)">
      <g class="crust-bands">${crustBands(samples,x,y)}</g>
      <path d="M34 ${y(0)}h270" stroke="#8bd8ff"/>
      <path d="${paths}" stroke="#68cafa" stroke-width="2.2" stroke-linecap="round" opacity=".92"/>
    </g>
    <g text-anchor="end" class="depth-grid">${ticks.join('')}</g>
    <g class="profile-axis"><text x="12" y="20">${direction(back)} −800</text>
    <text x="316" y="20" text-anchor="end">+800 ${direction(axis)}</text>
    <text x="169" y="20" text-anchor="middle">Epicenter</text></g>
    <path d="M169 25V${d}" stroke="${color}" stroke-width="5" opacity=".23"/>
    <path d="M169 25V${d}" stroke="#edfcff" stroke-dasharray="2 3"/>
    <g stroke="#021126" stroke-width=".85">${dots}</g>
    <g transform="translate(169 ${d})" pointer-events="none">
      <circle r="28" fill="url(#depth-halo)"/>
      <circle r="12" fill="none" stroke="${color}" opacity=".6"/>
      <circle r="7" fill="none" stroke="white"/><circle r="3" fill="white"/>
    </g>
    <g pointer-events="none" stroke="${color}" fill="none">
      <path d="M178 ${d}l14 ${callout-d}h5"/>
      <rect x="197" y="${callout-11}" width="82" height="22" rx="6" fill="#031222ee"/>
      <text x="238" y="${callout+4}" text-anchor="middle" stroke="none" class="depth-value">${label}</text>
    </g>
    <g class="section-probe" style="display:none" pointer-events="none"><circle r="5" fill="#031929" stroke="#7ffbff" stroke-width="2"/><circle r="2" fill="white"/></g>
    <text x="34" y="213">Depth (km)</text><text x="304" y="213" text-anchor="end">${count} in corridor</text>
  </svg>`;
}

export function setupEventSection(event,earth,selectEvent){
  const root=document.querySelector('#event-section');
  if(!root||!earth?.geology)return;
  const geology=earth.geology;
  let bearing=90,halfWidthKm=100,section,timer;
  const panel=root.closest('#selection'),turn=root.querySelector('.section-turn');
  const controls=root.querySelector('#section-orientation');
  const [direction,width]=controls.querySelectorAll('input');
  const [start,end]=controls.querySelectorAll('span');
  const fit=controls.querySelector('button');
  const heading=panel.querySelector('.selection-header span'),title=heading.textContent;
  function previewCount(){
    if(!controls.hidden)heading.textContent=bearing+'° · ±'+halfWidthKm+' km · '+section.points.length+' in corridor';
  }
  root.endGuide=()=>{
    heading.textContent=title;
    controls.hidden=true;
    turn.setAttribute('aria-expanded','false');
    turn.textContent='Rotate profile on Earth · '+bearing+'°';
  };
  const preview=()=>!controls.hidden&&!panel.hidden&&!geology.section&&!geology.curvedPath;
  const key=()=>bearing+'/'+halfWidthKm;
  function aim(target){
    const course=profileBearing(event,target);
    if(course===null)return;
    direction.value=course;
    direction.oninput();
  }
  // Closing the inspector hides it without discarding the selected event.
  const observer=new MutationObserver(()=>{
    if(!root.isConnected||panel.hidden){
      clearTimeout(timer);
      if(geology.previewOwner===root)geology.clearPreview();
      observer.disconnect();
    }
  });
  observer.observe(panel,{childList:true,attributes:true,attributeFilter:['hidden']});
  const cache=new Map();
  const graph=root.querySelector('.section-plot'),status=root.querySelector('.section-description');
  const nearby=root.querySelector('select');
  const range=root.querySelector('[data-depth-range]'),caption=root.querySelector('.section-scale span');
  let shallow=event.depth>=-10&&event.depth<=80;
  range.hidden=!shallow;
  range.onclick=()=>{shallow=!shallow;draw();};
  root.showProbe=depth=>{
    const svg=graph.querySelector('svg'),probe=svg.querySelector('.section-probe');
    const {low,high}=svg.dataset;
    probe.style.display=Number.isFinite(depth)&&depth<event.depth-.1?'':'none';
    if(Number.isFinite(depth))probe.setAttribute('transform',`translate(169 ${56+138*(depth-low)/(high-low)})`);
  };
  async function loadProfile(entry,frame){
    const {lat,lon,bearing:axis,lengthKm,halfWidthKm}=frame;
    try{
      const response=await fetch('/api/crust-profile?'+new URLSearchParams({lat,lon,bearing:axis,lengthKm,halfWidthKm}));
      if(!response.ok)throw Error();
      entry.profile=await response.json();
      entry.samples=entry.profile.samples;
    }catch{entry.samples=[];}
    if(root.isConnected&&!panel.hidden&&cache.get(key())===entry)draw();
    return entry.profile;
  }
  function draw(){
    if(!root.isConnected)return;
    const features=geology.slabsEnabled?geology.features:null;
    clearTimeout(timer);
    const saved=cache.get(key())??{};
    const cached=saved.slabs&&saved.features===features;
    section=eventSection(event,earth.events,bearing,cached?null:features,halfWidthKm);
    if(cached)section.slabs=saved.slabs;
    else Object.assign(saved,{features,slabs:section.slabs});
    if(!cache.has(key())){
      if(cache.size>=6)cache.delete(cache.keys().next().value);
      cache.set(key(),saved);
      saved.pending=loadProfile(saved,section.frame);
    }
    if(!saved.canvas&&earth.relief?.grid){
      const canvas=document.createElement('canvas');
      canvas.width=574;canvas.height=112;canvas.setAttribute('aria-hidden','true');
      paintRelief(canvas,sectionRelief(section.frame,earth.relief.grid));
      saved.canvas=canvas;
    }
    previewCount();
    graph.innerHTML=drawEventSection(section,event,{samples:saved.samples,shallow});
    if(saved.canvas)graph.prepend(saved.canvas);
    const scrub=document.querySelector('#probe-depth');
    if(scrub&&!scrub.parentElement.hidden)root.showProbe(scrub.valueAsNumber);
    range.textContent=shallow?'Full depth':'Top 80 km';
    const samples=saved.samples,center=samples?.[Math.floor(samples.length/2)];
    caption.textContent=center?'Moho at center · '+center.layers[8].topDepthKm.toFixed(1)+' km':
      samples?'Crust data unavailable':'Loading crust…';
    const regions=[...new Set(section.slabs.map(s=>s.region).filter(Boolean))];
    status.textContent='Events within '+halfWidthKm+' km of either side. The depth axis is linear and independent of globe exaggeration. '+
      (saved.canvas?'The top shows shaded ETOPO relief with exaggerated height on a separate scale. ':'')+
      (center?'Colored bands show static CRUST1.0 one-degree averages sampled every 50 km. Moho is the model crust–mantle boundary below sea level. ':'')+
      'Background shading is decorative. '+(section.slabs.length?
      'Blue marks are Slab2 reference contours'+(regions.length?' ('+regions.join(', ')+')':'.'):
      features?'No Slab2 contours cross this corridor.':geology.loading?'Loading Slab2 contours…':'Slab2 reference contours are off.');
    const visible=section.points.some(p=>p.row.id===event.id);
    root.querySelector('.open-cutaway').disabled=!visible;
    if(!visible)status.textContent+=' Selected event is outside the current filters.';
    nearby.replaceChildren(new Option('Inspect another event…',''));
    section.points.forEach(({row},i)=>{
      if(row.id!==event.id)nearby.add(new Option(`M${row.mag.toFixed(1)} · ${row.depth.toFixed(1)} km · ${row.place}`,String(i)));
    });
    nearby.hidden=nearby.options.length===1;
    root.querySelectorAll('[data-bearing]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.bearing)===bearing)));
  }
  function point(fitArea=false){
    direction.value=bearing;width.value=halfWidthKm;
    turn.textContent=controls.hidden?'Rotate profile on Earth · '+bearing+'°':'Hide profile guide';
    direction.nextElementSibling.textContent=bearing+'°';
    direction.setAttribute('aria-valuetext',bearing+' degrees clockwise from north');
    width.nextElementSibling.textContent=halfWidthKm+' km';
    width.setAttribute('aria-valuetext',halfWidthKm+' kilometers each side');
    start.textContent=(bearing+180)%360+'°';end.textContent=bearing+'°';
    if(preview()){
      geology.previewOwner=root;
      geology.previewPick=aim;
      geology.previewProfile(section.frame,fitArea);
      previewCount();
    }else geology.clearPreview();
  }
  turn.onclick=()=>{
    controls.hidden=!controls.hidden;
    turn.setAttribute('aria-expanded',String(!controls.hidden));
    if(!controls.hidden){
      if(geology.section)geology.exitCutaway();
      if(geology.curvedPath)geology.clearCurvedSection(true);
    }
    draw();point(true);
    if(!controls.hidden)controls.scrollIntoView({block:earth.mobile?'start':'nearest'});
    else if(earth.xray&&event.depth>300)earth.focusDepth(event);
  };
  fit.onclick=()=>point(true);
  direction.oninput=width.oninput=()=>{
    bearing=direction.valueAsNumber;halfWidthKm=width.valueAsNumber;
    // Rotate immediately. Avoid reprojecting the entire Slab2 catalog and
    // requesting crust columns for every intermediate slider position.
    clearTimeout(timer);
    section=eventSection(event,earth.events,bearing,null,halfWidthKm);
    point();
    graph.innerHTML=drawEventSection(section,event,{shallow});
    const scrub=document.querySelector('#probe-depth');
    if(scrub&&!scrub.parentElement.hidden)root.showProbe(scrub.valueAsNumber);
    root.querySelectorAll('[data-bearing]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.bearing)===bearing)));
    nearby.hidden=true;caption.textContent='Updating geology…';
    status.textContent='Updating corridor and reference layers…';
    timer=setTimeout(draw,180);
  };
  root.querySelectorAll('[data-bearing]').forEach(button=>button.onclick=()=>{bearing=Number(button.dataset.bearing);draw();point();});
  nearby.onchange=()=>{if(nearby.value!=='')selectEvent(section.points[Number(nearby.value)].row);};
  graph.onclick=e=>{const i=e.target.dataset.neighbor;if(i!==undefined)selectEvent(section.points[Number(i)].row);};
  root.querySelector('.open-cutaway').onclick=()=>{
    if(!cache.has(key()))draw();
    clearTimeout(timer);
    const {frame}=section;
    // A slow contour download may outlive the inspector. Only this exact
    // section can inherit the pending overlay when its data arrives.
    const pending=event.depth>300&&earth.xray?geology.loading:null;
    Object.assign(geology,{bearing,lengthKm:frame.lengthKm,halfWidthKm:frame.halfWidthKm,cutawayMode:'wedge',hemisphereSide:-1,locked:true});
    document.querySelector('#selection .close-selection').click();
    geology.setSection(true,event);
    earth.selectEvent(event);
    geology.focusProfile();
    void geology.showCrustProfile(cache.get(key()).pending);
    if(pending){
      const active=geology.frame;
      pending.then(()=>{
        if(!geology.section||geology.frame!==active||geology.slabsEnabled||earth.selected?.id!==event.id)return;
        geology.slabsEnabled=true;
        geology.drawSlabs(true);
        geology.updateCaption();
      },()=>{
        if(!geology.section||geology.frame!==active)return;
        const message=document.createElement('small');
        message.textContent='Slab2 unavailable. Use Layers to retry.';
        geology.caption.append(message);
      });
    }
  };
  root.drawSection=draw;
  draw();
  if(!earth.relief?.grid)earth.relief?.loading?.then(draw,()=>{});
}
