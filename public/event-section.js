import {makeSection,sectionCoordinates,sectionSlabs} from './section-geometry.js';

export function eventSection(event,events,bearing,features){
  const frame=makeSection({lat:event.lat,lon:event.lon,bearing,lengthKm:1600,halfWidthKm:100});
  const points=[];
  for(const row of events){
    const {inside,alongKm}=sectionCoordinates(row,frame);
    if(inside)points.push({row,alongKm});
  }
  const slabs=features?sectionSlabs(features,frame):[];
  return {frame,points,slabs};
}

export function drawEventSection({points,slabs,frame},selected){
  let low=Math.min(0,selected.depth),high=Math.max(700,selected.depth);
  for(const {row} of points){low=Math.min(low,row.depth);high=Math.max(high,row.depth);}
  for(const {depth} of slabs){low=Math.min(low,depth);high=Math.max(high,depth);}
  low=Math.floor(low/100)*100;high=Math.ceil(high/100)*100;
  const x=km=>169+km*135/800,y=km=>20+(km-low)*119/(high-low);
  const fmt=n=>n.toFixed(2);
  const ticks=[];
  for(let km=low;km<=high;km+=high-low>1000?500:200)
    ticks.push(`<path d="M34 ${y(km)}h270"/><text x="29" y="${y(km)+3}">${km}</text>`);
  const paths=slabs.map(({depth,a,b})=>`M${fmt(x(a.alongKm))} ${fmt(y(depth))}H${fmt(x(b.alongKm))}`).join('');
  const dots=points.map(({row,alongKm},i)=>row.id===selected.id?'':`<circle data-neighbor="${i}" cx="${fmt(x(alongKm))}" cy="${fmt(y(row.depth))}" r="${Math.max(2,Math.min(6,2.5*10**((row.mag-4)*.14)))}" fill="${row.depth>300?'#bd9aff':row.depth>=70?'#ffb85f':'#7ce4d1'}"/>`).join('');
  const d=y(selected.depth),label=selected.depth.toFixed(1)+' km';
  const bearing=frame.bearing===90?'west to east':'south to north';
  return `<svg viewBox="0 0 320 168" role="img" aria-label="Cross-section from ${bearing}. Selected catalog depth ${label}. ${points.length} filtered observations.">
    <defs>
      <linearGradient id="mantle" x2="0" y2="1"><stop stop-color="#10405e"/><stop offset=".42" stop-color="#112c46"/><stop offset="1" stop-color="#271c3c"/></linearGradient>
      <radialGradient id="depth-halo"><stop stop-color="#e5d6ff" stop-opacity=".78"/><stop offset="1" stop-color="#ad7dff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect x="34" y="20" width="270" height="119" rx="4" fill="url(#mantle)"/>
    <g text-anchor="end" class="depth-grid">${ticks.join('')}</g>
    <path d="M34 ${y(0)}h270" stroke="#8bd8ff"/>
    <path d="${paths}" stroke="#68cafa" stroke-width="2" stroke-linecap="round" opacity=".85"/>
    <path d="M169 20V139" stroke="#c2d9f2" stroke-dasharray="2 4" opacity=".55"/>
    <text x="34" y="13">${frame.bearing===90?'W':'S'} · 800 km</text>
    <text x="304" y="13" text-anchor="end">800 km · ${frame.bearing===90?'E':'N'}</text>
    <text x="169" y="13" text-anchor="middle">Epicenter</text>
    <g stroke="#021126" stroke-width=".65">${dots}</g>
    <g transform="translate(169 ${d})">
      <circle r="20" fill="url(#depth-halo)"/><circle r="7" fill="none" stroke="white"/>
      <circle r="3" fill="#fff"/><path d="M9 0h13" stroke="white"/>
      <rect x="22" y="-10" width="75" height="20" rx="5" fill="#071321ea"/>
      <text x="59" y="4" text-anchor="middle" class="depth-value">${label}</text>
    </g>
    <text x="34" y="157">Depth (km)</text><text x="304" y="157" text-anchor="end">${points.length} in corridor</text>
  </svg>`;
}

export function setupEventSection(event,earth,selectEvent){
  const root=document.querySelector('#event-section');
  if(!root||!earth?.geology)return;
  const geology=earth.geology;
  let bearing=90,section;
  const cache=new Map();
  const graph=root.querySelector('.section-plot'),status=root.querySelector('.section-description');
  const nearby=root.querySelector('select');
  function draw(){
    if(!root.isConnected)return;
    const features=geology.slabsEnabled?geology.features:null;
    const saved=cache.get(bearing);
    const cached=saved&&saved.features===features;
    section=eventSection(event,earth.events,bearing,cached?null:features);
    if(cached)section.slabs=saved.slabs;
    else cache.set(bearing,{features,slabs:section.slabs});
    graph.innerHTML=drawEventSection(section,event);
    const regions=[...new Set(section.slabs.map(s=>s.region).filter(Boolean))];
    status.textContent='±100 km corridor · independent depth axis. '+(section.slabs.length?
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
  root.querySelectorAll('[data-bearing]').forEach(button=>button.onclick=()=>{bearing=Number(button.dataset.bearing);draw();});
  nearby.onchange=()=>{if(nearby.value!=='')selectEvent(section.points[Number(nearby.value)].row);};
  graph.onclick=e=>{const i=e.target.dataset.neighbor;if(i!==undefined)selectEvent(section.points[Number(i)].row);};
  root.querySelector('.open-cutaway').onclick=()=>{
    const {frame}=section;
    // A slow contour download may outlive the inspector. Only this exact
    // section can inherit the pending overlay when its data arrives.
    const pending=event.depth>300&&earth.xray?geology.loading:null;
    Object.assign(geology,{bearing,lengthKm:frame.lengthKm,halfWidthKm:frame.halfWidthKm,cutawayMode:'wedge',locked:true});
    document.querySelector('#selection .close-selection').click();
    geology.setSection(true,event);
    earth.selectEvent(event);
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
}
