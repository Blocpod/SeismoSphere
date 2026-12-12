import {openTerrain} from './terrain-inspector.js';
import {swarmTerrainCenter} from './terrain-profile.js';

const days=s=>Math.round((s.rate.end-s.rate.start)/86400000);
const coordinates=p=>Math.abs(p.lat).toFixed(2)+'°'+(p.lat<0?'S':'N')+'  '+Math.abs(p.lon).toFixed(2)+'°'+(p.lon<0?'W':'E');

export function setupSwarmBrowser({earth,api,region,toast}){
 const launch=document.querySelector('#swarm-open');
 let current;
 async function explore(analysis,index,owner){
   const progress=owner?.querySelector('[role=status]');
   if(progress)progress.textContent='Loading catalog revisions…';
   try{
     const snapshot=await api('swarm?'+new URLSearchParams({analysisId:analysis.analysisId,index}));
     if(owner&&!owner.open)return;
     const point=snapshot.swarm.center;
     const center=swarmTerrainCenter(snapshot,region(point)||coordinates(point));
     openTerrain(earth,center,snapshot.events,snapshot.asOf,{swarm:snapshot});
     if(progress)progress.textContent='';
   }catch(error){
     if(progress)progress.textContent=error.message;
     else toast(error.message,true);
   }
 }
 document.querySelector('#swarm-summary').addEventListener('click',e=>{
   const entry=e.target.closest('[data-swarm]');
   if(entry&&current)explore(current,Number(entry.dataset.swarm));
 });
 launch.onclick=()=>{
   const analysis=current;
   if(!analysis)return;
   const d=document.createElement('dialog');
   d.id='swarm-browser';d.setAttribute('aria-labelledby','cluster-title');
   d.innerHTML=`<header><div><small></small><h2 id="cluster-title">Earthquake clusters</h2></div>
    <button class="icon-btn" aria-label="Close clusters" autofocus>×</button></header>
    <div class="cluster-sort"><label>Sort by <select><option>Most events</option><option>Largest rate increase</option><option>Highest magnitude</option></select></label><span>Early → late · events/day</span></div>
    <div class="cluster-list"></div><div role="status"></div>
    <footer>Up to 20 busiest 2° bins with 5+ earthquakes, before list filters. Rates compare equal halves of the analysis window. These are descriptive groups, not warnings.</footer>`;
   const first=analysis.swarms[0];
   d.querySelector('small').textContent=(analysis.config.catalogProvider??'USGS')+' · '+days(first)+' days ending '+new Date(analysis.asOf).toISOString().slice(0,16).replace('T',' ')+' UTC';
   const sort=d.querySelector('select'),list=d.querySelector('.cluster-list');
   const rows=analysis.swarms.map((s,index)=>{
     const button=document.createElement('button');
     button.innerHTML='<strong></strong><span><b></b><small></small></span><span class="cluster-rate"></span><i>↗</i>';
     const name=region(s.center);
     button.querySelector('strong').textContent=s.count;
     button.querySelector('b').textContent=name||coordinates(s.center);
     button.querySelector('small').textContent=(name?coordinates(s.center)+' · ':'')+'Max M'+s.maxMagnitude.toFixed(1);
     button.querySelector('.cluster-rate').textContent=s.rate.earlyPerDay.toFixed(1)+' → '+s.rate.latePerDay.toFixed(1);
     button.onclick=async()=>{
       if(list.inert)return;
       list.inert=true;
       try{await explore(analysis,index,d);}finally{list.inert=false;}
     };
     return {button,scores:[s.count,s.rate.changePerDay,s.maxMagnitude]};
   });
   sort.onchange=()=>{
     const i=sort.selectedIndex;
     list.replaceChildren(...rows.slice().sort((a,b)=>b.scores[i]-a.scores[i]).map(r=>r.button));
     list.scrollTop=0;
   };
   sort.onchange();
   d.querySelector('header button').onclick=()=>d.close();
   d.onclose=()=>d.remove();
   document.body.append(d);d.showModal();
 };
 return analysis=>{
   current=earth?.relief&&analysis?.swarms?.length?analysis:null;
   launch.hidden=!current;
   if(current)launch.title=launch.querySelector('span').textContent=days(current.swarms[0])+'d · '+current.swarms.length+' groups ↗';
 };
}
