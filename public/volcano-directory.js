import {volcanoReports,volcanoSources,volcanoKey} from './volcano-comparison.js';
import {volcanoRelief} from './volcano-relief.js';

const stamp=ms=>Number.isFinite(ms)?new Date(ms).toISOString().slice(0,16).replace('T',' ')+' UTC':'Date unavailable';
const tone=item=>'#'+item.color.toString(16).padStart(6,'0');
const normalized=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const tag=item=>item.kind==='weekly'?'GVP weekly':volcanoSources[item.kind];
function node(name,text,cls){
 const el=document.createElement(name);
 el.textContent=text;if(cls)el.className=cls;
 return el;
}

export function setupVolcanoDirectory(earth,getState,pause){
 const launch=document.querySelector('#volcano-directory-open');
 launch.hidden=false;
 const d=document.createElement('dialog');
 d.id='volcano-directory';d.setAttribute('aria-labelledby','volcano-directory-title');
 d.innerHTML=`<header><div><small></small><h2 id="volcano-directory-title">Volcano activity</h2></div>
 <button class="icon-btn" aria-label="Close volcano activity" autofocus>×</button></header>
 <div class="vd-feeds"></div>
 <div class="vd-main">
  <div class="vd-browser">
   <input type="search" placeholder="Search volcano or GVP number" aria-label="Find a displayed volcano">
   <div class="vd-rows" aria-label="Displayed volcanoes"></div>
  </div>
  <div class="vd-view">
   <div class="vd-title"><h3></h3><button data-sites class="secondary">All sites</button></div>
   <div class="vd-block"><output></output><span class="vd-north" aria-hidden="true">N</span><button class="secondary" aria-label="Reset terrain view">Reset</button><small></small></div>
   <div class="vd-records"></div>
   <div class="vd-actions"><button class="primary">Locate on Earth</button><button class="secondary">Source details ↗</button></div>
   <p class="vd-note"></p>
  </div>
 </div>
 <footer>Showing mapped records from enabled layers and their filters. A shared GVP number links reports. A pulse highlights a recent source record or elevated USGS status. It does not measure eruption intensity.</footer>`;
 document.body.append(d);
 const find=s=>d.querySelector(s),input=find('input'),list=find('.vd-rows'),block=find('.vd-block');
 const cards=find('.vd-records'),feeds=find('.vd-feeds'),note=find('.vd-note');
 const [locate,details]=d.querySelectorAll('.vd-actions button');
 const sitesButton=find('[data-sites]');
 let anchor,key,choice,entries=[],scene,timer,active,lastPaint;
 function choose(item){
   choice=item.kind+':'+item.row.id;active=item;
   for(const card of cards.children)card.setAttribute('aria-pressed',String(card.item===item));
   block.style.setProperty('--source',tone(item));
   locate.hidden=item.kind==='reference';
   note.textContent=(item.pulse?'Animated source marker':'Static source marker')+' · ETOPO 2022, 1′ grid · Terrain may smooth the summit.';
   preview();
 }
 function preview(){
   if(!d.open||!block.clientWidth||!active){scene?.dispose();scene=null;return;}
   if(!earth.relief){block.querySelector('output').textContent='3D preview unavailable';return;}
   try{scene??=volcanoRelief(block,earth);scene.show(active);}
   catch{block.querySelector('output').textContent='3D preview unavailable';}
 }
 function selectSite(site){
   key=site.key;cards.replaceChildren();
   for(const row of list.children)row.setAttribute('aria-pressed',String(row.dataset.key===key));
   const heading=find('h3');
   heading.textContent=site.primary.row.name;
   if(key.startsWith('GVP:'))heading.append(node('small',key.replace(':',' ')));
   for(const item of site.items){
     const card=node('button','','vd-card');
     card.item=item;card.dataset.kind=item.kind;
     card.style.setProperty('--source',tone(item));
     card.append(node('b',tag(item)),node('span',item.label));
     const timing=item.kind==='status'?'Checked':item.kind==='weekly'?'Published':item.kind==='nasa'?'Point dated':'Received';
     card.append(node('small',timing+' '+stamp(item.date)));
     if(item.warning)card.append(node('em',item.warning));
     card.onclick=()=>choose(item);cards.append(card);
   }
   choose(site.items.find(i=>i.kind+':'+i.row.id===choice)??site.primary);
 }
 function filter(){
   const term=normalized(input.value.trim());
   const rows=entries.filter(s=>s.key.toLowerCase().includes(term)||s.items.some(({row})=>
     [row.name,row.id,row.country,row.region].some(x=>normalized(x).includes(term))));
   list.replaceChildren();
   for(const site of rows){
     const {primary:item,items}=site,b=node('button','','vd-row');
     b.dataset.key=site.key;b.style.setProperty('--source',tone(item));
     b.append(node('strong',item.row.name),node('span',items.length>1?items.length+' reports':tag(item)),
       node('small',item.warning||item.label));
     b.onclick=()=>{choice=null;d.classList.remove('vd-list');selectSite(site);sitesButton.focus({preventScroll:true});};
     list.append(b);
   }
   find('.vd-view').hidden=!rows.length;
   if(rows.length)selectSite(rows.find(s=>s.key===key)??rows[0]);
   else{
     list.textContent='No mapped reports match. Check the filters and observation time.';
     d.classList.add('vd-list');active=null;scene?.dispose();scene=null;
   }
 }
 function refresh(force=false){
   const state=getState();
   const {sites,sources,cutoff}=volcanoReports(earth,state,Date.now(),anchor);
   const signature=JSON.stringify([state.live,state.future,state.live?null:cutoff,
     sources.map(s=>[s.checked,s.reason,s.layer.data?.id]),
     sites.map(s=>s.items.map(i=>[i.kind,i.row.id,i.pulse,i.warning,i.date]))]);
   if(!force&&lastPaint===signature&&entries.every((site,j)=>site.items.every((v,k)=>v.row===sites[j].items[k].row)))return;
   lastPaint=signature;entries=sites;
   find('header small').textContent=(state.live?'LIVE CATALOG':state.future?'FUTURE VIEW':'REPLAY · '+stamp(cutoff))+' · '+sites.length+' SITES';
   feeds.replaceChildren();
   for(const source of sources){
     const count=sites.filter(s=>s.items.some(i=>i.kind===source.kind)).length;
     const button=node('button',(source.kind==='weekly'?'GVP weekly':volcanoSources[source.kind])+' · '+(source.reason||count));
     if(source.reason)button.classList.add('vd-stale');
     button.title='Open layer · '+(source.checked?'Checked '+stamp(source.checked):'No eligible check');
     button.onclick=()=>{d.close();source.layer.button.click();};
     feeds.append(button);
   }
   filter();
 }
 function act(fly){
   const previous=active;refresh();
   if(!previous||!active||active.row!==previous.row||active.layer!==previous.layer){
     note.textContent='Source changed. Review the updated record before continuing.';return;
   }
   const {row,layer}=active;
   layer.select(row.id);
   if(layer.selected!==row){note.textContent='Record unavailable at this cutoff.';return;}
   d.close();
   if(fly){layer.pulses.locate(row);layer.sync();}
   else if(!layer.dialog.open)layer.dialog.showModal();
 }
 locate.onclick=()=>act(true);details.onclick=()=>act(false);
 find('header button').onclick=()=>d.close();
 input.oninput=filter;
 sitesButton.onclick=()=>{d.classList.add('vd-list');preview();input.focus();};
 function open(siteKey){
   if(d.open)return;
   pause();anchor=key=siteKey;choice=null;input.value='';
   d.classList.toggle('vd-list',!key);
   d.showModal();refresh(true);window.addEventListener('resize',preview);
   list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
   timer=setInterval(()=>{if(d.open&&!document.hidden)refresh();},1500);
 }
 d.onclose=()=>{clearInterval(timer);window.removeEventListener('resize',preview);scene?.dispose();scene=null;entries=[];active=null;cards.replaceChildren();list.replaceChildren();};
 launch.onclick=()=>open();
 earth.compareVolcano=({layer,record})=>{
   if(!record.number)return false;
   const catalog=earth.volcanoes;
   // A deliberate catalog focus should reopen its original source.
   if(catalog?.group.visible&&catalog.selected&&catalog.selected===earth.catalogVolcanoFocus&&
      volcanoKey('reference',catalog.selected)===volcanoKey('reference',record)){
     catalog.dialog.showModal();return true;
   }
   const siteKey=volcanoKey('reference',record);
   const site=volcanoReports(earth,getState(),Date.now(),siteKey).sites.find(s=>s.key===siteKey);
   if(!site||site.items.length<2||!site.items.some(i=>i.layer===layer&&i.row===record))return false;
   open(siteKey);return true;
 };
}
