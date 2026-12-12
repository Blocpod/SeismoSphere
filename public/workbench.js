import {eventKeys,markerMode} from './event-colors.js';
import {setupEventPreview} from './event-preview.js';
import {SurfaceMarkers,eventDestinations} from './surface-markers.js';
export function setupWorkbench(earth,{prepareSolar,toast}){
  const toolbar=document.querySelector('.globe-toolbar');if(!earth){toolbar.querySelectorAll('button').forEach(b=>b.disabled=true);return;}
  const groups={layers:[['Earth & observations',['event-depth-toggle','twilight-toggle','sunlight-toggle','clouds-toggle','adaptive-toggle','relief-open','plates-toggle','plate-labels-toggle','slabs-toggle','slab-surfaces-open','lithosphere-open','mantle-open','section-toggle','faults-open','cratons-open','gnss-open','instruments-open','mechanisms-open','volcanoes-open','volcano-activity-open','weekly-volcanoes-open','nasa-volcanoes-open']],['Calculated stress',['stress-open']],['Experimental hypotheses',['paths-toggle','field-toggle','watches-toggle','field-inspect']]],tools:[['Explore',['routes-open','pacific-view','orbit-toggle','sound-toggle','sound-settings','flight-open','spatial-view-open']],['Inspect & export',['section-tools','figure-open','recording-open']]]};
  const descriptions={'event-depth-toggle':'Switch from magnitude to depth colors. Scientific, X-ray and sections always use depth.','twilight-toggle':'Keep day and night in view as you orbit. Illustrative lighting. Turn both lights off for fixed studio lighting.','sunlight-toggle':'Estimate the Sun’s position at the displayed UTC time. Replaces twilight.','clouds-toggle':'Illustrative cloud cover and shadows. Hidden in X-ray and sections.','lithosphere-open':'LITHO1.0 mantle lid and asthenosphere boundaries','stress-open':'Source-verified static stress samples; explicit receiver assumptions, not forecasts','routes-open':'Edit explicit directed paths, provenance and immutable revisions','plate-labels-toggle':'Names on visible plate surfaces, independent of boundary traces','spatial-view-open':'Live Earth in a WebXR headset or placed in AR','nasa-volcanoes-open':'NASA EONET open event tracker. Violet marks dated locations.','weekly-volcanoes-open':'Dated Smithsonian global reports with original source receipts','volcano-activity-open':'USGS ground alerts and aviation codes, refreshed every 15 minutes','slab-surfaces-open':'Published depth grids, uncertainty and overturned nodes','relief-open':'NOAA land elevation and submerged relief','plates-toggle':'Pink for tagged subduction, blue for other PB2002 traces','slabs-toggle':'Published Slab2 depth contours','section-toggle':'Open the Earth at true depth','faults-open':'GEM mapped surface traces','cratons-open':'Archean basement and reworked region boundaries','gnss-open':'Published frame-dependent station velocities','instruments-open':'Station epochs and archived recordings','mechanisms-open':'Published tensors and nodal planes','volcanoes-open':'Smithsonian Holocene reference','paths-toggle':'Show model paths and enable saved corridors.','field-inspect':'Sample draft intensity, compare contributors and change the 3D display.','field-toggle':'Unitless field weighted by watch scores. Scientific view marks intensity 0.25, 0.50 and 0.75 from outer to inner around an isolated peak.','watches-toggle':'Experimental watch envelopes','pacific-view':'Focus the Pacific basin','orbit-toggle':'Automatic camera rotation','sound-toggle':'Camera-relative, age-weighted catalog tones','sound-settings':'Volume, spatial audio and catalog sequences','flight-open':'Follow a watch path or scrub by distance. Use Inspect routes for saved corridors.','section-tools':'Configure, inspect and export a section','figure-open':'PNG, SVG and matching evidence','recording-open':'Camera clips with source evidence'};
  const watches=document.createElement('button');watches.id='watches-toggle';watches.innerHTML='◇ <span>Watch volumes</span>';watches.setAttribute('aria-pressed',String(earth.forecastGroup.visible));watches.onclick=()=>{earth.forecastGroup.visible=!earth.forecastGroup.visible;sync();};toolbar.append(watches);
  descriptions['mantle-open']='Fly between LITHO1.0 boundaries at true depth. Start above the selected event or under the center of the globe.';
  const labels=document.createElement('button');labels.id='plate-labels-toggle';labels.innerHTML='Aa <span>Plate labels</span>';labels.className='active';labels.setAttribute('aria-pressed','true');labels.onclick=()=>{earth.labelsEnabled=!earth.labelsEnabled;labels.classList.toggle('active',earth.labelsEnabled);labels.setAttribute('aria-pressed',String(earth.labelsEnabled));};toolbar.append(labels);
  const twilight=document.createElement('button');
  twilight.id='twilight-toggle';twilight.innerHTML='◑ <span>Orbital twilight</span>';
  const sunlight=document.createElement('button'),clouds=document.createElement('button');
  sunlight.id='sunlight-toggle';sunlight.innerHTML='☀ <span>Timeline sunlight</span>';
  clouds.id='clouds-toggle';clouds.innerHTML='☁ <span>Clouds</span>';
  function light(mode){
    earth.setSunlight(earth.sunTime,mode==='utc',mode==='twilight');
    try{localStorage.setItem('seismosphere-light',mode);}catch{}
    sync();
  }
  twilight.onclick=()=>light(earth.twilight?'studio':'twilight');
  sunlight.onclick=()=>light(earth.followTime?'studio':'utc');
  clouds.onclick=()=>{earth.cloudsEnabled=earth.cloudsEnabled===false;earth.syncPresentation();sync();};
  toolbar.append(twilight,sunlight,clouds);
  if(earth.canUseUltra){
    const quality=document.createElement('button');
    quality.id='ultra-toggle';quality.innerHTML='&#9672; <span>8K Earth</span>';
    groups.layers[0][1].splice(groups.layers[0][1].indexOf('clouds-toggle')+1,0,quality.id);
    toolbar.append(quality);
    const refresh=earth.onMapQuality=()=>{
      const note=earth.mapWarning||(earth.loadingMaps?'Loading maps…':
        'Use 8K night lights and static clouds alongside the 8K day map. Turn off to save graphics memory.');
      descriptions[quality.id]=note;
      const label=document.getElementById(quality.id+'-description');
      if(label)label.textContent=note;
      quality.disabled=earth.loadingMaps;
      quality.classList.toggle('active',!!earth.ultra);
      quality.setAttribute('aria-pressed',String(!!earth.ultra));
    };
    quality.onclick=async()=>{
      const task=earth.setUltra(!earth.ultra);
      refresh();
      await task;
      if(!earth.mapWarning)try{localStorage.setItem('seismosphere-ultra',earth.ultra?'on':'off');}catch{}
    };
    refresh();
  }
  const adaptive=document.createElement('button');
  adaptive.id='adaptive-toggle';
  adaptive.innerHTML='◈ <span>Adaptive motion</span>';
  descriptions[adaptive.id]='Lighten panel shadows during slow camera moves. Earth stays at full resolution.';
  const syncAdaptive=()=>{
    adaptive.classList.toggle('active',earth.adaptiveMotion);
    adaptive.setAttribute('aria-pressed',String(earth.adaptiveMotion));
  };
  adaptive.onclick=()=>{
    earth.adaptiveMotion=!earth.adaptiveMotion;
    try{localStorage.setItem('seismosphere-adaptive',earth.adaptiveMotion?'on':'off');}catch{}
    syncAdaptive();
    earth.needsFrame=true;
  };
  syncAdaptive();
  toolbar.append(adaptive);
  const depth=document.createElement('button');
  depth.id='event-depth-toggle';
  depth.innerHTML='◉ <span>Color by depth</span>';
  try{earth.colorByDepth=localStorage.getItem('seismosphere-event-color')==='depth';}catch{}
  depth.onclick=()=>{
    earth.colorByDepth=!earth.colorByDepth;
    try{localStorage.setItem('seismosphere-event-color',earth.colorByDepth?'depth':'magnitude');}catch{}
    earth.syncPresentation();
  };
  toolbar.append(depth);
  const markers=earth.surfaceMarkers=new SurfaceMarkers(earth);
  setupEventPreview(earth);
  const magnitudes=document.createElement('button');
  magnitudes.id='magnitude-labels-toggle';
  magnitudes.innerHTML='M <span>Magnitude labels</span>';
  magnitudes.onclick=()=>{markers.toggle();sync();};
  descriptions[magnitudes.id]='Select the strongest visible M4+ earthquakes by label. Labels yield to inspections and scientific views.';
  groups.layers[0][1].splice(1,0,magnitudes.id);
  toolbar.append(magnitudes);
  const counts=document.createElement('button');
  counts.id='overlap-labels-toggle';
  counts.innerHTML='⊙ <span>Overlap counts</span>';
  counts.onclick=()=>{markers.toggleGroups();sync();};
  descriptions[counts.id]='Zoom to groups of six or more overlapping earthquake markers. Counts follow the current view and filters.';
  groups.layers[0][1].splice(2,0,counts.id);
  toolbar.append(counts);
  const rings=document.createElement('button');
  rings.id='ring-detail-toggle';
  rings.innerHTML='◎ <span>Enhanced rings</span>';
  descriptions[rings.id]='Enlarge isolated earthquake rings when space allows. Centers stay at catalog locations. Ring size does not show shaking distance.';
  groups.layers[0][1].splice(1,0,rings.id);
  toolbar.append(rings);
  rings.onclick=()=>{
    markers.enhance=!markers.enhance;
    try{localStorage.setItem('seismosphere-ring-detail',markers.enhance?'on':'off');}catch{}
    markers.key=null;earth.needsFrame=true;sync();
  };
  const network=document.createElement('button');
  network.id='path-network-toggle';
  network.innerHTML='⇢ <span>Path arrows</span>';
  try{earth.pathNetwork=localStorage.getItem('seismosphere-path-network')!=='off';}catch{}
  network.onclick=()=>{
    earth.pathNetwork=!earth.pathNetwork;
    try{localStorage.setItem('seismosphere-path-network',earth.pathNetwork?'on':'off');}catch{}
    earth.needsFrame=true;sync();
  };
  descriptions[network.id]='Show direction and waypoints on model paths. Select a path on Earth to trace it.';
  groups.layers.find(([,ids])=>ids.includes('paths-toggle'))[1].splice(1,0,network.id);
  toolbar.append(network);
  groups.layers.find(([,ids])=>ids.includes('paths-toggle'))[1].splice(2,0,'corridors-toggle','corridors-open');
  descriptions['corridors-toggle']='Blue arcs follow the saved research network at this time. Requires model paths.';
  descriptions['corridors-open']='Check the source and follow a saved route on Earth.';
  groups.layers[0][1].splice(1,0,'depth-shell-open');
  descriptions['depth-shell-open']='Sweep a depth range in X-ray. The chart counts displayed events on a log scale. Faint markers lie outside the band.';
  const controls=new Map([...toolbar.querySelectorAll('button')].map(b=>[b.id,b])),panels={};
  for(const [name,sections]of Object.entries(groups)){
    const button=document.createElement('button');button.id=name+'-open';button.setAttribute('popovertarget',name+'-panel');button.setAttribute('aria-label',name==='layers'?'Earth layers':'Earth tools');button.innerHTML=`<svg class="orbit-icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-${name}"/></svg> <span>${name==='layers'?'Layers':'Tools'}</span>`;
    const panel=document.createElement('section');panel.id=name+'-panel';panel.className='workbench-panel';panel.setAttribute('popover','auto');panel.setAttribute('aria-labelledby',name+'-heading');panel.innerHTML=`<header class="workbench-heading"><div><span class="eyebrow">YOUR EARTH WORKSPACE</span><h2 id="${name}-heading">${name==='layers'?'Layers & sources':'Explore & export'}</h2></div><button class="icon-btn" aria-label="Close ${name}" popovertarget="${name}-panel" popovertargetaction="hide">×</button></header><div class="workbench-body"></div>`;
    const body=panel.querySelector('.workbench-body');for(const [title,ids]of sections){const section=document.createElement('section');section.className='workbench-section';const heading=document.createElement('h3');heading.textContent=title;section.append(heading);const grid=document.createElement('div');grid.className='workbench-grid';section.append(grid);for(const id of ids){const control=controls.get(id);if(!control)continue;const row=document.createElement('div');row.className='workbench-control';const note=document.createElement('small');note.id=id+'-description';note.textContent=descriptions[id];control.setAttribute('aria-describedby',note.id);control.classList.add('workbench-action');if(!['corridors-toggle','event-depth-toggle','magnitude-labels-toggle','twilight-toggle','sunlight-toggle','clouds-toggle','adaptive-toggle','ultra-toggle','plates-toggle','plate-labels-toggle','slabs-toggle','section-toggle','paths-toggle','path-network-toggle','field-toggle','watches-toggle','orbit-toggle','sound-toggle'].includes(id))control.dataset.workbenchClose='true';row.append(control,note);grid.append(row);}body.append(section);}
    // Give a modal opened from this panel a visible return target, including Safari's mouse-focus behavior.
    panel.addEventListener('click',e=>{if(e.target.closest('[data-workbench-close]')&&panel.matches(':popover-open')){panel.hidePopover();button.focus({preventScroll:true});}},true);
    panel.addEventListener('beforetoggle',e=>{if(e.newState==='open'){sync();position(panel,button);}});panel.addEventListener('toggle',()=>button.classList.toggle('active',panel.matches(':popover-open')));
    document.body.append(panel);toolbar.append(button);panels[name]={panel,button};
    if(name==='layers'){
      const stats=document.createElement('small');
      adaptive.parentElement.append(stats);
      panel.addEventListener('toggle',()=>{
        let start=performance.now(),draws=0;
        const report=fps=>{
          const {renderer:r}=earth;
          stats.textContent=[fps,r.domElement.width+' × '+r.domElement.height,
            r.info.render.triangles.toLocaleString()+' triangles',r.info.render.calls+' draws'].filter(Boolean).join(' · ');
        };
        earth.reportDisplay=null;
        if(!panel.matches(':popover-open'))return;
        report();
        earth.reportDisplay=time=>{
          draws++;
          if(time-start<1000)return;
          report(Math.round(1000*draws/(time-start))+' fps');
          draws=0;start=time;
        };
      });
    }
  }
  toolbar.querySelectorAll('.divider').forEach(e=>e.remove());for(const id of ['global-view','xray-toggle','scientific-toggle','layers-open','tools-open'])toolbar.append(document.getElementById(id));toolbar.classList.add('compact-toolbar');
  const summary=document.createElement('button');summary.id='scene-layer-summary';summary.className='scene-layer-summary';summary.setAttribute('popovertarget','layers-panel');summary.setAttribute('aria-label','Inspect displayed layers and their sources');document.querySelector('#workspace').append(summary);
  summary.addEventListener('click',()=>summary.focus({preventScroll:true}));
  const key=document.createElement('details');
  key.className='map-symbol-key';
  key.innerHTML=`<summary>Map symbol key</summary>
    <dl>
      <dt class="event-key-label"></dt><dd class="event-key-bands"></dd>
      <dt>◇ Other event</dt><dd>Non-earthquake or unknown catalog type</dd>
      <dt>Deep earthquake</dt><dd>Violet brackets and a violet underline on magnitude labels mark earthquakes deeper than 300 km on the cinematic globe. Choose Fly to → Deepest to inspect one in 3D.</dd>
      <dt>Depth shell</dt><dd>The blue grid marks the center depth. Bright events fall within the chosen range. Lines connect events deeper than 300 km to the reference surface. Next visits matching events in descending magnitude. The shell hides when exaggeration reaches the core clamp.</dd>
      <dt><i class="ring"></i> Model watch</dt><dd>Overlapping targets appear fainter in cinematic view. Tap an amber area or earthquake to compare watches covering that point, nearest center first. Spatial overlap alone does not establish a hit.</dd>
      <dt>◎ Watch source</dt><dd>A gold rim around an earthquake links it to a displayed model watch. Select the earthquake and choose a linked target to trace its path.</dd>
      <dt>Plate boundaries</dt><dd>Pink traces mark PB2002 boundaries tagged as subduction. Blue traces show the remaining boundaries. Both are static reference geometry. Ocean shading uses the NOAA ETOPO 2022 seafloor grid when available.</dd>
      <dt>Route corridors</dt><dd>Blue arcs show saved hypotheses. Select an arc for its source. Motion indicates order only.</dd>
      <dt>Model paths</dt><dd>Arrows follow the saved route or converge on its midpoint from both ends. Diamonds mark waypoints. Select a line to inspect the hypothesis. Animation speed is illustrative.</dd>
      <dt>Model intensity contours</dt><dd>In Contours and Scientific views, lines mark 0.25, 0.50 and 0.75 on the unitless watch field. Nearby watches can overlap.</dd>
      <dt>△ Volcano</dt><dd>Peach marks a reference volcano. USGS status markers use aviation colors. Teal marks a Smithsonian activity report and violet marks a NASA EONET location.</dd>
    </dl>
    <p>Ring size varies with magnitude, zoom and nearby markers. A pulse marks a new observation or replay arrival. Rings show location only. Color uses the reported value before rounding.</p>`;
  panels.layers.panel.querySelector('.workbench-body').prepend(key);
  const legend=document.querySelector('#event-color-key');
  earth.onEventColors=mode=>{
    const forced=!!(earth.scientific||earth.xray||earth.geology?.section||earth.geology?.curvedPath);
    if(depth.disabled!==forced)depth.disabled=forced;
    if(legend.dataset.mode===mode)return;
    legend.dataset.mode=mode;
    document.documentElement.dataset.eventColor=mode;
    depth.setAttribute('aria-pressed',String(mode==='depth'));
    depth.classList.toggle('active',mode==='depth');
    key.querySelector('.event-key-label').textContent=mode==='depth'?'Event depth':'Event magnitude';
    const bands=eventKeys[mode].map(([color,label])=>`<span><i class="dot" style="background:${color}"></i>${label.replace('<','&lt;')}</span>`).join('');
    key.querySelector('.event-key-bands').innerHTML=bands;
    legend.innerHTML=bands;
  };
  earth.onEventColors(markerMode(earth));
  const notes=document.createElement('details');notes.className='workbench-notes';notes.innerHTML='<summary>Visible layer provenance</summary><div class="source-notes"></div>';notes.open=true;panels.layers.panel.querySelector('.workbench-body').append(notes);
  const captions=[...document.querySelectorAll('.field-caption,.fault-caption,.station-caption,.mechanism-caption,.volcano-caption,.craton-caption,.gnss-caption,.relief-caption,.slab-surface-caption,.volcano-activity-caption,.weekly-volcanoes-caption,.nasa-volcanoes-caption,.stress-source-caption')];for(const caption of captions)notes.querySelector('.source-notes').append(caption);
  const inspector=document.createElement('aside');inspector.className='scene-inspector';inspector.setAttribute('aria-label','Active Earth inspection');for(const node of document.querySelectorAll('.geology-caption,.spatial-caption,.flight-panel,.section-pickbar,.sonification-panel,.gnss-selection,.recording-panel'))inspector.append(node);document.querySelector('#workspace').append(inspector);
  function position(panel,button){const viewport=window.visualViewport,width=viewport?.width??innerWidth,height=viewport?.height??innerHeight,left=viewport?.offsetLeft??0,top=viewport?.offsetTop??0,rect=button.getBoundingClientRect(),w=Math.min(480,width-24),above=rect.top-top-20,below=top+height-rect.bottom-20,useAbove=above>=below;panel.style.width=w+'px';panel.style.maxHeight=Math.max(120,useAbove?above:below)+'px';panel.style.left=Math.max(left+12,Math.min(left+width-w-12,rect.left+rect.width/2-w/2))+'px';panel.style.top=useAbove?'auto':rect.bottom+10+'px';panel.style.bottom=useAbove?innerHeight-rect.top+10+'px':'auto';}
  function state(){return [['depth-shell-open',!!earth.depthShell?.evidence],['lithosphere-open',!!earth.lithosphere?.group.children.some(mesh=>mesh.visible)],['stress-open',!!earth.stressLayer?.group.visible],['nasa-volcanoes-open',!!earth.nasaVolcanoes?.group.visible],['weekly-volcanoes-open',!!earth.weeklyVolcanoes?.group.visible],['volcano-activity-open',!!earth.volcanoActivity?.group.visible],['slab-surfaces-open',!!earth.slabSurfaces?.group.visible],['relief-open',!!earth.relief?.enabled],['plates-toggle',earth.plates.visible],['slabs-toggle',!!earth.geology?.slabsEnabled],['section-toggle',!!earth.geology?.section],['faults-open',!!earth.faults?.enabled],['cratons-open',!!earth.cratons?.group.visible],['gnss-open',!!earth.geodesy?.group.visible],['instruments-open',!!earth.instruments?.group.visible],['mechanisms-open',!!earth.mechanisms?.group.visible],['volcanoes-open',!!earth.volcanoes?.group.visible],['paths-toggle',earth.pathGroup.visible],['corridors-toggle',!!earth.corridors?.group.visible],['field-toggle',earth.field.visible],['watches-toggle',earth.forecastGroup.visible]];}
  function sync(){
    const shell=controls.get('depth-shell-open');
    const hideShell=!!earth.geology?.section||!!earth.geology?.curvedPath||!!earth.spatialLayer?.active;
    if(shell&&shell.disabled!==hideShell)shell.disabled=hideShell;
    const hideNetwork=earth.scientific||!earth.pathGroup.visible;
    if(network.disabled!==hideNetwork)network.disabled=hideNetwork;
    const showNetwork=earth.pathNetwork&&!hideNetwork;
    if(network.getAttribute('aria-pressed')!==String(showNetwork)){
      network.setAttribute('aria-pressed',String(showNetwork));
      network.classList.toggle('active',showNetwork);
    }
    if(magnitudes.getAttribute('aria-pressed')!==String(markers.enabled)){
      magnitudes.setAttribute('aria-pressed',String(markers.enabled));
      magnitudes.classList.toggle('active',markers.enabled);
    }
    if(twilight.disabled!==earth.scientific)twilight.disabled=earth.scientific;
    if(sunlight.disabled!==earth.scientific)sunlight.disabled=earth.scientific;
    if(!earth.xray&&!earth.geology?.section){
      const label=document.getElementById('view-label');
      const title=earth.scientific?'SCIENTIFIC VIEW':earth.followTime?'UTC SUNLIGHT':earth.twilight?'ORBITAL TWILIGHT':'STUDIO LIGHT';
      if(label.textContent!==title)label.textContent=title;
    }
    const hideClouds=earth.scientific||earth.xray||!!earth.geology?.section;
    if(clouds.disabled!==hideClouds)clouds.disabled=hideClouds;
    const hideRings=earth.scientific||earth.xray||!!earth.spatialView?.active;
    if(rings.disabled!==hideRings)rings.disabled=hideRings;
    for(const [control,enabled] of [[rings,markers.enhance],[counts,markers.groups],[twilight,earth.twilight],[sunlight,earth.followTime],[clouds,earth.cloudsEnabled!==false]]){
      const active=enabled&&!control.disabled;
      if(control.getAttribute('aria-pressed')!==String(active))control.setAttribute('aria-pressed',String(active));
      control.classList.toggle('active',active);
    }
    const states=state(),count=states.filter(([,on])=>on).length+(earth.geology?.curvedPath?1:0)+(earth.spatialLayer?.active?1:0),hypotheses=earth.field.visible||earth.pathGroup.visible||earth.forecastGroup.visible||!!earth.spatialLayer?.active;for(const [id,on]of states){const b=controls.get(id);if(!b)continue;const value=String(on);if(b.getAttribute('aria-pressed')!==value)b.setAttribute('aria-pressed',value);b.classList.toggle('active',on);}const disabled=!!earth.geology?.section||!!earth.geology?.curvedPath||!!earth.spatialLayer?.active;if(watches.disabled!==disabled)watches.disabled=disabled;watches.title=disabled?'Watch volumes are hidden in this section or statistical view':'';summary.textContent=`Layers & key · ${count} · ${earth.corridors?.group.visible?earth.corridors.label:hypotheses?'hypotheses shown':'observations & reference'}`;summary.classList.toggle('hypotheses',hypotheses);summary.setAttribute('aria-label',`${count} displayed layers. ${hypotheses?'Experimental hypotheses are shown. ':''}Inspect the map symbol key, layers and sources.`);notes.hidden=!captions.some(c=>!c.hidden);}
  let scheduled=false;const schedule=()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;sync();});};const observer=new MutationObserver(schedule);for(const control of controls.values())observer.observe(control,{attributes:true,attributeFilter:['class','aria-pressed','disabled']});for(const caption of [...captions,...inspector.children])observer.observe(caption,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true});
  document.addEventListener('click',schedule);document.addEventListener('change',schedule);const reposition=()=>{for(const {panel,button}of Object.values(panels))if(panel.matches(':popover-open'))position(panel,button);};window.addEventListener('resize',reposition);window.visualViewport?.addEventListener('resize',reposition);window.visualViewport?.addEventListener('scroll',reposition);sync();
  // All camera presets retain the catalog cutoff and event filters.
  const camera=document.createElement('select');
  camera.id='camera-destination';
  camera.setAttribute('aria-label','Fly to a region, tectonic plate or earthquake');
  camera.add(new Option('Fly to…',''));
  const destinations=[];
  function addViews(label,views){
    const group=document.createElement('optgroup');
    group.label=label;
    for(const view of views){
      const option=new Option(view.name,String(destinations.length));
      group.append(option);
      destinations.push(view);
    }
    camera.append(group);
  }
  addViews('Regions',[
    {name:'Americas',lat:12,lon:-95,global:true},
    {name:'Alaska & Aleutians',lat:56,lon:-157},
    {name:'Western North America',lat:40,lon:-119},
    {name:'Central America & Caribbean',lat:16,lon:-82},
    {name:'Andes',lat:-22,lon:-71},
    {name:'Pacific Rim',lat:8,lon:178,global:true},
    {name:'Japan & Kuril Islands',lat:41,lon:144},
    {name:'Indonesia',lat:-4,lon:119},
    {name:'Fiji & Tonga',lat:-20,lon:-177},
    {name:'New Zealand',lat:-41,lon:174},
    {name:'Mediterranean',lat:37,lon:19},
    {name:'Himalayas',lat:29,lon:86},
    {name:'East African Rift',lat:-3,lon:35}
  ]);
  addViews('Tectonic plates',earth.labelPoints.map(({el,lat,lon})=>({
    name:el.textContent.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),lat,lon,global:true
  })));
  const quakes=document.createElement('optgroup');
  quakes.label='Inspect filtered earthquakes';
  camera.insertBefore(quakes,camera.querySelector('optgroup'));
  const sun=document.createElement('optgroup');
  sun.label='Orbit · timeline sunlight';
  sun.append(new Option('Sunrise','sunrise'),new Option('Sunset','sunset'));
  quakes.after(sun);
  quakes.append(new Option('Earthquake tour','tour'));
  quakes.append(new Option('Deep source tour','deep-source'));
  for(const field of ['strongest','deepest','newest'])quakes.append(new Option(field,field));
  earth.updateDestinations=()=>{
    const picks=eventDestinations(earth.events);
    const section=earth.geology?.section||earth.geology?.curvedPath;
    quakes.disabled=!!section||!!earth.spatialLayer?.active||!picks.strongest;
    for(const option of quakes.children){
      if(option.value==='tour'||option.value==='deep-source')continue;
      const key=option.value,event=picks[key];
      const label=key[0].toUpperCase()+key.slice(1);
      const value=event&&(key==='deepest'?Math.round(event.depth)+' km':key==='strongest'?'M'+event.mag.toFixed(1):
        new Date(event.time).toISOString().slice(11,16)+' UTC');
      const title=event?label+' · '+value+' · '+event.place:label;
      if(option.text!==title)option.text=title;
    }
  };
  earth.updateDestinations();
  camera.addEventListener('focus',earth.updateDestinations);
  camera.onchange=()=>{
    if(camera.selectedOptions[0]?.parentElement===sun){
      const sunrise=camera.value==='sunrise';
      camera.value='';
      if(earth.scientific)return toast('Turn off Scientific view to see sunlight on Earth.');
      if(!Number.isFinite(earth.sunTime))return toast('Waiting for the catalog time.');
      prepareSolar();
      earth.solarFlyby(sunrise);
      sync();
      return;
    }
    if(camera.selectedOptions[0]?.parentElement===quakes){
      if(camera.value==='deep-source'){
        camera.value='';earth.deepSourceTour();return;
      }
      if(camera.value==='tour'){
        camera.value='';earth.quakeTour.begin();return;
      }
      const event=eventDestinations(earth.events)[camera.value];
      camera.value='';
      if(event&&!earth.geology?.section&&!earth.geology?.curvedPath&&!earth.spatialLayer?.active)earth.onSelect(event);
      return;
    }
    const view=destinations[camera.value];
    if(!view)return;
    earth.focus(view,view.global?earth.baseDistance:1+(earth.baseDistance-1)*0.46,false,{regional:true});
    camera.value='';
  };
  document.querySelector('.scene-heading').prepend(camera);
  const expand=document.createElement('button'),workspace=document.querySelector('#workspace');
  expand.id='expand-earth';
  expand.className='icon-btn';
  expand.setAttribute('aria-controls','workspace');
  function expanded(active){
    earth.expanded=active;
    document.body.classList.toggle('expanded-earth',active);
    if(active){
      document.querySelector('[data-mobile="earth"]').click();
      workspace.append(expand);
    }else document.querySelector('#settings-open').before(expand);
    expand.title=active?'Restore dashboard (Esc)':'Expand Earth';
    expand.setAttribute('aria-label',expand.title);
    expand.innerHTML=`<svg class="orbit-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${active?'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6':'M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6'}"/></svg>`;
    earth.resize();
  }
  expand.onclick=()=>{expanded(!earth.expanded);expand.focus({preventScroll:true});};
  document.addEventListener('keydown',event=>{
    if(earth.expanded&&event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open],:popover-open')&&!earth.spatialView?.active){
      event.preventDefault();
      expand.click();
    }
  });
  earth.workbench={sync};
  expanded(false);
}
