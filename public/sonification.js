const DAY=86400000,R=6371.0088,rad=Math.PI/180;
export function toneParameters(event,asOf){
  if(!event||!['lat','lon','depth','mag','time'].every(k=>Number.isFinite(event[k]))||!Number.isFinite(asOf)||Math.abs(event.lat)>90||Math.abs(event.lon)>180||event.time>asOf)throw new Error('A dated, located catalog event at this cutoff is required.');
  const ageDays=(asOf-event.time)/DAY,ageGain=Math.max(.08,Math.exp(-ageDays/8)),radius=Math.max(.04,1-event.depth/R);
  return {eventId:event.id,asOf,eventTime:event.time,magnitude:event.mag,depthKm:event.depth,ageDays,ageGain,frequencyHz:110+880*(1-Math.min(700,Math.max(0,event.depth))/700),peakGain:Math.max(.0001,Math.min(.12,.06*10**((event.mag-6)/10)))*ageGain,durationSeconds:1.3,position:[radius*Math.cos(event.lat*rad)*Math.cos(event.lon*rad),radius*Math.sin(event.lat*rad),-radius*Math.cos(event.lat*rad)*Math.sin(event.lon*rad)]};
}
export function updateListener(context,camera){
  camera.updateMatrixWorld();const m=camera.matrixWorld.elements,values={positionX:m[12],positionY:m[13],positionZ:m[14],forwardX:-m[8],forwardY:-m[9],forwardZ:-m[10],upX:m[4],upY:m[5],upZ:m[6]};
  if(context.listener.positionX){for(const [key,value]of Object.entries(values))context.listener[key].setTargetAtTime(value,context.currentTime,.015);}
  else{context.listener.setPosition(m[12],m[13],m[14]);context.listener.setOrientation(-m[8],-m[9],-m[10],m[4],m[5],m[6]);}
  return values;
}
export function createTone(context,destination,parameters,panningModel='HRTF'){
  const oscillator=context.createOscillator(),gain=context.createGain(),panner=context.createPanner(),at=context.currentTime;
  oscillator.type='sine';oscillator.frequency.value=parameters.frequencyHz;panner.panningModel=panningModel;panner.distanceModel='inverse';panner.refDistance=1;panner.rolloffFactor=.5;
  if(panner.positionX){for(const [i,key]of ['positionX','positionY','positionZ'].entries())panner[key].value=parameters.position[i];}else panner.setPosition(...parameters.position);
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(parameters.peakGain,at+.04);gain.gain.exponentialRampToValueAtTime(.00001,at+1.25);gain.gain.linearRampToValueAtTime(0,at+parameters.durationSeconds);
  oscillator.connect(gain).connect(panner).connect(destination);oscillator.start(at);oscillator.stop(at+parameters.durationSeconds);
  let stopped=false;const voice={parameters,panner,stop(){if(stopped)return;stopped=true;gain.gain.cancelScheduledValues(context.currentTime);gain.gain.setTargetAtTime(.00001,context.currentTime,.005);oscillator.stop(context.currentTime+.03);},onended:null};
  oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();panner.disconnect();voice.onended?.();};return voice;
}
export function plottedAudioEvents(earth){if(earth?.geology?.curvedPath)return earth.geology.evidence().events;return [...new Map((earth?.eventGroup.children??[]).filter(c=>c.visible).flatMap(c=>c.userData.events??[]).map(e=>[e.id,e])).values()];}
export function setupSonification({earth,getState,toast}){
  const supported=!!(window.AudioContext||window.webkitAudioContext),toggle=document.querySelector('#sound-toggle'),settings=document.createElement('button');settings.id='sound-settings';settings.textContent='♫ Audio settings';document.querySelector('.globe-toolbar').append(settings);
  const dialog=document.createElement('dialog');dialog.id='sound-dialog';dialog.innerHTML='<div class="dialog-heading"><div><span class="eyebrow">LISTEN TO THE CATALOG</span><h2>Spatial sonification</h2></div><button class="icon-btn" aria-label="Close audio settings">×</button></div><p>Synthesized catalog tones, not recorded ground motion. Headphones reveal the camera-relative direction and distance of each hypocenter.</p><label for="sound-volume">Volume <output id="sound-volume-value">35%</output><input id="sound-volume" type="range" min="0" max="100" value="35"></label><label>Spatial rendering<select id="sound-spatial"><option value="HRTF">Headphone spatial audio</option><option value="equalpower">Simple stereo</option></select></label><p class="muted">Larger magnitude → louder. Greater depth → lower pitch (990–110 Hz, capped at 700 km). Older events → quieter, relative to the displayed cutoff, with an 8-day decay scale and 8% minimum. Audio uses original hypocenters at true depth, including in projected sections. Distance attenuation is an illustrative listening effect, not seismic propagation.</p><p id="sound-detail" role="status">Sound starts only when enabled here or in Tools.</p><div class="sound-actions"><button id="sound-preview" class="secondary">Hear selected event</button><button id="sound-sequence" class="primary">Play plotted sequence</button><button id="sound-mute" class="secondary">Mute all sound</button></div><p class="muted">Sequence playback uses every eligible plotted event, including the hidden hemisphere, in chronological order, at one event every 0.6 seconds. This compresses time uniformly between events; it does not reproduce their original spacing. Changing the cutoff, filters or section stops playback. Leaving this page mutes it.</p>';
  document.body.append(dialog);const panel=document.createElement('section');panel.className='sonification-panel panel';panel.hidden=true;panel.innerHTML='<span class="eyebrow">SYNTHESIZED CATALOG SEQUENCE</span><p id="sound-progress" role="status"></p><button id="sound-stop" class="secondary">Stop sequence</button>';document.querySelector('#workspace').append(panel);
  const detail=dialog.querySelector('#sound-detail'),volume=dialog.querySelector('#sound-volume'),spatial=dialog.querySelector('#sound-spatial'),voices=new Set();let context,master,enabled=false,generation=0,timer,sequence,last=null,contextKey='';
  const key=()=>{const s=getState();return JSON.stringify([s.asOf,s.future,s.filter,s.hours,s.search,s.mode,earth?.geology?.curvedPath,!!earth?.geology?.section,earth?.geology?.section?earth.geology.frame:null]);};
  const sync=()=>{toggle.classList.toggle('active',enabled);toggle.setAttribute('aria-pressed',String(enabled));};
  function stop(){generation++;clearTimeout(timer);sequence=null;panel.hidden=true;for(const voice of voices)voice.stop();}
  function mute(){stop();enabled=false;if(master)master.gain.value=0;sync();detail.textContent='Sound muted.';}
  function failed(error){mute();detail.textContent=error.message;toast(error.message,true);}
  async function ready(){
    const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio is unavailable in this browser.');
    if(!context){context=new Audio();master=context.createGain();master.connect(context.destination);}
    enabled=true;sync();await context.resume();if(!enabled||document.hidden)return false;if(context.state!=='running')throw new Error('Audio could not start. Enable it again from Tools.');master.gain.value=Number(volume.value)/100;return true;
  }
  function play(event,asOf,camera=earth.spatialView?.listenerCamera??earth.camera){
    if(!enabled||!earth)return;const parameters=toneParameters(event,asOf);if(voices.size>=6)voices.values().next().value.stop();
    const listener=updateListener(context,camera),voice=createTone(context,master,parameters,spatial.value);voices.add(voice);voice.onended=()=>voices.delete(voice);last={...parameters,listener,panningModel:spatial.value,volume:Number(volume.value)/100};
    detail.textContent=`M${parameters.magnitude.toFixed(1)} · ${parameters.depthKm.toFixed(1)} km · ${parameters.frequencyHz.toFixed(0)} Hz · age ${parameters.ageDays.toFixed(2)} days · age gain ${(parameters.ageGain*100).toFixed(1)}%`;
  }
  async function selected(event=getState().selectedEvent){stop();if(!enabled||!event)return;const token=generation;if(await ready()&&token===generation){contextKey=key();play(event,getState().asOf);}}
  async function startSequence(){
    stop();const token=generation,asOf=getState().asOf,events=plottedAudioEvents(earth).filter(e=>{try{toneParameters(e,asOf);return true;}catch{return false;}}).sort((a,b)=>a.time-b.time||String(a.id).localeCompare(String(b.id)));
    if(!events.length)throw new Error('No eligible plotted events at this cutoff.');if(!await ready()||token!==generation)return;contextKey=key();sequence={events,index:0,asOf};panel.hidden=false;dialog.close();
    const next=()=>{try{if(token!==generation)return;if(key()!==contextKey){stop();return;}const e=sequence.events[sequence.index++];play(e,asOf);panel.querySelector('#sound-progress').textContent=`${sequence.index} / ${events.length} · M${e.mag.toFixed(1)} · ${new Date(e.time).toISOString()}`;if(sequence.index<events.length)timer=setTimeout(next,600);else timer=setTimeout(stop,1400);}catch(error){failed(error);}};next();
  }
  toggle.onclick=()=>{if(enabled)mute();else{const token=generation;ready().then(ok=>{if(ok&&token===generation){contextKey=key();detail.textContent='Spatial sound enabled. Select an event or play a plotted sequence.';if(getState().selectedEvent)return selected();}}).catch(failed);}};
  settings.onclick=()=>{const s=getState();dialog.querySelector('#sound-preview').disabled=!supported||!s.selectedEvent;dialog.querySelector('#sound-sequence').textContent=`Play plotted sequence · ${plottedAudioEvents(earth).length} events`;dialog.showModal();};dialog.querySelector('[aria-label="Close audio settings"]').onclick=()=>dialog.close();
  dialog.querySelector('#sound-preview').onclick=()=>{const token=generation;ready().then(ok=>{if(ok&&token===generation)return selected();}).catch(failed);};dialog.querySelector('#sound-sequence').onclick=()=>startSequence().catch(failed);dialog.querySelector('#sound-mute').onclick=mute;panel.querySelector('#sound-stop').onclick=stop;
  volume.oninput=()=>{dialog.querySelector('#sound-volume-value').value=volume.value+'%';if(master)master.gain.setTargetAtTime(enabled?Number(volume.value)/100:0,context.currentTime,.015);};spatial.onchange=stop;
  earth?.controls.addEventListener('change',()=>{if(enabled&&context&&voices.size)updateListener(context,earth.spatialView?.listenerCamera??earth.camera);});document.addEventListener('visibilitychange',()=>{if(document.hidden)mute();});window.addEventListener('pagehide',mute);
  const controller={updateListener(camera){if(enabled&&context&&voices.size)updateListener(context,camera);},async recordingStream(){if(!await ready())throw new Error('Catalog audio could not start.');contextKey=key();const destination=context.createMediaStreamDestination();master.connect(destination);return {stream:destination.stream,disconnect:()=>master.disconnect(destination)};},selected:e=>selected(e).catch(failed),checkContext(){if(contextKey&&key()!==contextKey){stop();last=null;detail.textContent='View changed. Select an event or start a new plotted sequence.';}contextKey=key();},evidence:()=>({enabled,activeVoices:voices.size,sequence:sequence?{index:sequence.index,total:sequence.events.length,asOf:sequence.asOf}:null,last}),mute};if(earth)earth.sonification=controller;if(!supported){toggle.disabled=true;detail.textContent='Web Audio is unavailable in this browser. Sonification requires a browser with Web Audio support.';for(const control of dialog.querySelectorAll('input,select,.sound-actions button'))control.disabled=true;}if(!earth){toggle.disabled=true;settings.disabled=true;}
  controller.replaySource=(event,asOf,camera)=>{
    if(!enabled)return;
    stop();
    if(!event)return;
    try{contextKey=key();play(event,asOf,camera);}catch(error){failed(error);}
  };
  return controller;
}
