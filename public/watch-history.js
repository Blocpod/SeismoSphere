import {pairView} from './pair-view.js';

const date=t=>new Date(t).toISOString().slice(0,10);
const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
const km=x=>Math.round(x).toLocaleString()+' km';
const gap=d=>d>=1?d.toFixed(1)+' days':(24*d).toFixed(1)+' hours';
const coords=p=>Math.abs(p.lat).toFixed(2)+'°'+(p.lat<0?'S':'N')+' · '+Math.abs(p.lon).toFixed(2)+'°'+(p.lon<0?'W':'E');

export async function openWatchHistory(watch,earth,api,{region,playAll=false}={}){
 if(document.querySelector('#pair-history'))return;
 const dialog=document.createElement('dialog');
 dialog.id='pair-history';dialog.setAttribute('aria-labelledby','pair-title');
 dialog.innerHTML=`<div class="pair-head"><div><span class="eyebrow">MIDPOINT RESEARCH</span>
   <h2 id="pair-title">Historical pairs</h2></div><button class="secondary" aria-label="Close comparison">Close</button></div>
   <div class="pair-status" role="status">Searching the original catalog…</div><div class="pair-body"></div>`;
 document.body.append(dialog);
 const get=s=>dialog.querySelector(s);
 let timer;
 get('button').onclick=()=>dialog.close();
 dialog.onclose=()=>{clearInterval(timer);dialog.remove();};
 dialog.showModal();
 try{
   const params=new URLSearchParams({key:watch.key,...(watch.id?{forecastId:watch.id}:{analysisId:watch.previewAnalysisId})});
   const data=await api('watch-analogues?'+params);
   if(!dialog.open)return;
   const {target,matches,windowDays,radiusKm,magnitude,limits}=data;
   const total=matches.length,band='M'+magnitude.min+'–'+magnitude.max,steps=Math.ceil(windowDays);
   const nearby=matches.filter(m=>m.days.some(d=>d.count)).length;
   const inBand=matches.filter(m=>m.days.some(d=>d.inBand)).length;
   get('.pair-status').textContent=total?
     nearby+' of '+total+' pairs had a recorded quake within '+km(radiusKm)+' of their midpoint over the next '+windowDays+' days. '+inBand+' had one in '+band+'.':
     'No earlier pair met the comparison limits in this catalog. Broader historical coverage may help.';
   const body=get('.pair-body');
   const method=document.createElement('details');
   method.innerHTML='<summary>Search method &amp; catalog coverage</summary><p></p>';
   method.querySelector('p').textContent=data.provider+' · '+data.mode+' · '+date(data.earliest)+' to '+stamp(data.asOf)+'. '+
     data.examined.toLocaleString()+' pairs in the time search. '+data.qualified.toLocaleString()+' qualified. Up to '+limits.pairs+
     ' closest pairs with no repeated source IDs. Both sources must meet M'+data.minMagnitude+' and match in time order within ±'+limits.mag+
     ' magnitude and ±'+km(limits.depth)+' depth. The gap must be within ±'+limits.gapDays+' days and at most seven days. Separation must be 500–3,500 km and within '+Math.round(limits.separation*100)+
     '%. Rank uses the mean of the six differences divided by their limits. Location and orientation may differ. Each historical window starts at the same age after B and ends before A of the selected watch. Counts use the retained catalog at the watch cutoff. Revisions, gaps and overlapping windows can affect them. The cyan ring marks the search radius. Markers show one example per day, prioritizing in-band quakes, then distance.';
   body.after(method);
   if(!total){method.open=true;return;}
   body.innerHTML=`<div class="pair-tools"><button class="secondary pair-prev" aria-label="Previous pair">←</button>
     <select aria-label="Historical pair"></select><button class="secondary pair-next" aria-label="Next pair">→</button>
     <button class="secondary pair-tilt" aria-pressed="false">Tilt 3D</button></div>
     <div class="pair-scenes">${['Selected watch','Historical midpoint'].map(title=>`
       <article><h3>${title}<time></time></h3><div class="pair-location"></div><canvas role="img"></canvas>
       <div class="pair-geo"></div><div class="pair-source"></div><div class="pair-source"></div></article>`).join('')}</div>
     <div class="pair-clock"><button class="secondary pair-play">Play</button>
       <label><input type="checkbox"> All pairs</label>
       <input aria-label="Days after historical cutoff" type="range" min="0" max="${steps}" value="${steps}">
       <output></output></div>
     <div class="pair-days" role="status"></div>
     <details class="pair-log"><summary>Daily observations</summary><ol></ol></details>
     <p>Retrospective comparisons only. These counts cannot establish earthquake probabilities.</p>`;
   const select=get('select'),play=get('.pair-play'),slider=get('[type=range]'),tilt=get('.pair-tilt');
   const compare=document.createElement('button');
   compare.type='button';compare.className='secondary pair-compare';
   compare.textContent='Compare with source B';compare.setAttribute('aria-pressed','false');
   get('.pair-tools').after(compare);
   const comparing=()=>compare.getAttribute('aria-pressed')==='true';
   const all=get('[type=checkbox]');
   all.checked=playAll;
   const scenes=[...dialog.querySelectorAll('article')];
   const canvases=scenes.map(s=>s.querySelector('canvas'));
   matches.forEach((m,i)=>select.add(new Option((i+1)+' / '+total+' · '+date(m.cutoff)+' · '+(region?.(m.center)?.name??coords(m.center)),i)));
   let overlay;
   function drawDay(){
     const day=Math.min(windowDays,+slider.value),row=matches[select.selectedIndex];
     const days=row.days.slice(0,+slider.value),sum=key=>days.reduce((n,d)=>n+d[key],0);
     get('output').textContent='Day '+day+' / '+windowDays;
     get('.pair-days').textContent=sum('count')+' recorded within '+km(radiusKm)+' of midpoint · '+sum('inBand')+' in '+band+
       (comparing()?' · '+sum('sourceCount')+' in band near B (amber). One quake can count in both circles.':'')+' · through '+stamp(row.cutoff+day*86400000);
     const log=get('ol');
     log.replaceChildren();
     for(const {count,inBand,example:e,sourceCount,sourceExample:b} of days){
       const item=document.createElement('li');
       item.textContent=e?count+' recorded · '+inBand+' in band · M'+e.mag+' at '+km(e.km)+' · '+(e.place||coords(e))+' · '+stamp(e.time)+' · '+e.id:'No midpoint record';
       if(comparing())item.textContent+=' · '+sourceCount+' in band near B'+(b?' · M'+b.mag+' at '+km(b.km)+' · '+stamp(b.time)+' · '+b.id:'');
       log.append(item);
     }
     overlay?.(days);
   }
   function stop(){clearInterval(timer);timer=null;play.textContent='Play';}
   function drawPair(){
     const i=select.selectedIndex,rows=[target,matches[i]];
     get('.pair-prev').disabled=i===0;get('.pair-next').disabled=i===total-1;
     rows.forEach((r,j)=>{
       const s=scenes[j],caption=km(r.km)+' apart · '+gap(r.gapDays)+' between events';
       s.querySelector('time').textContent=date(r.cutoff);
       s.querySelector('time').title=stamp(r.cutoff);
       const name=region?.(r.center)?.name;
       s.querySelector('.pair-location').textContent=(name?name+' · ':'')+coords(r.center);
       s.querySelector('.pair-geo').textContent=caption;
       canvases[j].setAttribute('aria-label','Midpoint at '+coords(r.center)+' · '+caption);
       s.querySelectorAll('.pair-source').forEach((el,k)=>{
         const e=r.sources[k];
         el.textContent=(k?'B':'A')+'   M'+e.mag+' · '+km(e.depth)+' deep · '+(e.place||coords(e));
         el.title=stamp(e.time)+' · '+e.id+' · '+coords(e);
       });
     });
     overlay=null;
     try{
       overlay=pairView(earth,canvases,rows,radiusKm,tilt.getAttribute('aria-pressed')==='true',comparing());
       canvases.forEach(c=>c.hidden=false);
     }catch(error){
       canvases.forEach(c=>c.hidden=true);
       tilt.disabled=true;tilt.textContent='3D unavailable';console.warn(error);
     }
     drawDay();
   }
   select.onchange=()=>{stop();drawPair();};
   get('.pair-prev').onclick=()=>{select.selectedIndex--;select.onchange();};
   get('.pair-next').onclick=()=>{select.selectedIndex++;select.onchange();};
   tilt.onclick=()=>{tilt.setAttribute('aria-pressed',String(tilt.getAttribute('aria-pressed')!=='true'));drawPair();};
   compare.onclick=()=>{compare.setAttribute('aria-pressed',String(!comparing()));drawPair();};
   slider.oninput=()=>{stop();drawDay();};
   play.onclick=()=>{
     if(timer){stop();return;}
     if(+slider.value===steps){
       slider.value=0;
       if(all.checked&&select.selectedIndex!==0){select.selectedIndex=0;drawPair();}
     }
     drawDay();play.textContent='Pause';
     timer=setInterval(()=>{
       if(document.hidden)return;
       if(+slider.value===steps){
         if(!all.checked||select.selectedIndex===total-1){stop();return;}
         select.selectedIndex++;slider.value=0;drawPair();return;
       }
       slider.stepUp();drawDay();
       if(+slider.value===steps&&(!all.checked||select.selectedIndex===total-1))stop();
     },800);
   };
   drawPair();
   if(playAll)play.click();
 }catch(error){get('.pair-status').textContent=error.message;}
}
