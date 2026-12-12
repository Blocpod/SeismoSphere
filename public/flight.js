import {replaySources} from './forecast-sources.js';

export function flightStops(forecast){
 if(!forecast||['Null','Recent-rate'].includes(forecast.engine))return [];
 const sources=replaySources(forecast);
 const same=(a,b)=>Math.abs(a.lat-b.lat)<1e-6&&Math.abs((a.lon-b.lon+540)%360-180)<1e-6;
 const path=forecast.path??[];
 if(path.some(p=>!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180))return [];
 return path.map(p=>{
  const source=sources.find(e=>same(e,p)&&(!p.id||e.id===p.id));
  const label=source?'Source '+(sources.indexOf(source)+1)+' · M'+source.mag+' · '+Math.round(source.depth)+' km deep':
   same(forecast.center,p)?'Watch center':'Route vertex';
  return {lat:p.lat,lon:p.lon,label};
 });
}

export function setupFlight({earth,getForecast,toast}){
  if(!earth)return;
  const button=document.createElement('button');button.id='flight-open';button.textContent='↗ Fly path';button.setAttribute('aria-label','Fly selected model path');document.querySelector('.globe-toolbar').appendChild(button);
  const panel=document.createElement('section');panel.className='flight-panel panel';panel.hidden=true;panel.setAttribute('aria-label','Model path flight');
  panel.innerHTML='<span class="eyebrow">ILLUSTRATIVE MODEL PATH</span><strong id="flight-name"></strong><p id="flight-progress" role="status"></p><div><button id="flight-pause" class="secondary">Pause</button><button id="flight-next" class="secondary">Next stop</button><button id="flight-stop" class="secondary">End flight</button></div><small>Camera travel is not pressure propagation or elapsed model time.</small>';
  document.querySelector('#workspace').appendChild(panel);
  const pause=panel.querySelector('#flight-pause'),next=panel.querySelector('#flight-next'),progress=panel.querySelector('#flight-progress');let points=[],index=0,timer=null,paused=false,active=false;
  function clear(){clearTimeout(timer);timer=null;}
  function schedule(){clear();if(active&&!paused&&!earth.reduced&&!earth.scientific&&index<points.length-1)timer=setTimeout(()=>go(index+1),3200);}
  function describe(){
    const p=points[index],last=index===points.length-1;
    progress.textContent=`${index+1}/${points.length} · ${p.label} · ${p.lat.toFixed(2)}°, ${p.lon.toFixed(2)}°${paused&&!last?' · paused':''}`;
    pause.textContent=paused?'Resume':'Pause';
    pause.disabled=earth.reduced||earth.scientific||last;
    next.textContent=last?'Restart':'Next stop';
  }
  function go(value){index=value;earth.focus(points[index],3.1,true);describe();schedule();}
  function stop(){clear();active=false;earth.targetCamera=null;earth.showTravelPath([]);panel.hidden=true;}
  function hold(){if(!active)return;clear();paused=true;earth.targetCamera=null;describe();}
  earth.onExternalFocus=stop;earth.controls.addEventListener('start',stop);
  window.addEventListener('resize',hold);document.addEventListener('visibilitychange',()=>{if(document.hidden)hold();});
  // Other scene modes and orbit take control immediately; a flight never fights user input.
  for(const id of ['section-toggle','xray-toggle','orbit-toggle'])document.querySelector('#'+id)?.addEventListener('click',stop);
  button.onclick=()=>{
    const forecast=getForecast(),stops=flightStops(forecast);
    if(stops.length<2){toast('Select a model watch with at least two path stops.');return;}
    points=stops;
    stop();earth.spatialLayer?.clear();earth.setXray(false);earth.pathGroup.visible=true;document.querySelector('#paths-toggle').classList.add('active');document.querySelector('#paths-toggle').setAttribute('aria-pressed','true');document.querySelector('#xray-toggle').classList.remove('active');document.querySelector('#xray-toggle').setAttribute('aria-pressed','false');
    earth.showTravelPath(points);panel.querySelector('#flight-name').textContent=forecast.region;active=true;paused=earth.reduced||earth.scientific;panel.hidden=false;go(0);
  };
  pause.onclick=()=>{if(paused){paused=false;go(index);}else hold();};
  next.onclick=()=>go((index+1)%points.length);
  panel.querySelector('#flight-stop').onclick=()=>{
    stop();
    const view=earth.watchInspection;
    if(view?.inspect){
      const probe=view.probe;
      earth.focusWatch(view.forecast,view.source);
      if(probe)earth.showWatchProbe(probe);
      view.inspect();
    }else earth.renderer.domElement.focus({preventScroll:true});
  };
}
