import * as THREE from 'three';
import {unit} from './fault-geometry.js';
import {loadVolcanoFeed} from './volcano-feed.js';
import {VolcanoPulses} from './volcano-pulses.js';
import {VolcanoActivity} from './volcano-activity.js';

const day=86400000;
const stamp=t=>new Date(t).toISOString().slice(0,10);
const template=`
 <div class="dialog-heading"><div><span class="eyebrow">NASA · EONET</span>
 <h2 id="nasa-title">Volcano events</h2></div><button class="icon-btn" aria-label="Close NASA events">×</button></div>
 <p id="nasa-status" role="status"></p>
 <div class="form-grid">
  <label>Search events<input type="search" placeholder="Volcano, country or ID"></label>
  <label>Point date<select><option value="30">Last 30 days</option><option value="9">Last 9 days</option>
   <option value="365">Last year</option><option value="0">All open events</option></select></label>
  <label class="check"><input id="nasa-visible" type="checkbox" checked>Show violet markers on Earth</label>
 </div>
 <div class="volcano-columns"><div id="nasa-list"></div>
  <section id="nasa-detail" aria-label="NASA event details"></section></div>
 <p class="muted">Open means the tracker has no closing date. A point can be years old. The pulse highlights locations dated within nine days. It does not indicate an eruption or an alert level.</p>
 <div class="instrument-downloads"><button class="secondary" id="nasa-refresh">Check NASA now</button>
 <a class="secondary" id="nasa-source" download hidden>Original NASA JSON ↓</a>
 <a href="https://eonet.gsfc.nasa.gov/docs/v3" target="_blank" rel="noreferrer">Event definitions ↗</a></div>`;

export class NasaVolcanoes{
 constructor(earth,{api,getState,viewer}){
  Object.assign(this,{earth,api,getState,viewer});
  earth.nasaVolcanoes=this;
  this.enabled=true;this.displayed=[];
  this.group=new THREE.Group();this.group.visible=false;earth.scene.add(this.group);
  this.button=document.createElement('button');this.button.id='nasa-volcanoes-open';
  this.button.textContent='NASA volcano events';
  document.querySelector('.globe-toolbar').append(this.button);
  this.caption=document.createElement('div');this.caption.className='nasa-volcanoes-caption';
  this.caption.hidden=true;document.querySelector('#workspace').append(this.caption);
  const d=this.dialog=document.createElement('dialog');
  d.className='wide-dialog';d.id='nasa-volcanoes-dialog';d.setAttribute('aria-labelledby','nasa-title');
  d.innerHTML=template;document.body.append(d);
  const $=selector=>d.querySelector(selector);
  this.status=$('#nasa-status');this.list=$('#nasa-list');this.detail=$('#nasa-detail');
  this.search=$('input[type=search]');this.period=$('select');this.refresh=$('#nasa-refresh');
  this.visible=$('#nasa-visible');this.download=$('#nasa-source');
  this.pulses=new VolcanoPulses(this);
  this.button.onclick=()=>{d.showModal();this.load({resume:true,viewer});};
  $('.icon-btn').onclick=()=>d.close();
  this.search.oninput=this.period.onchange=()=>{this.clearSelection();this.draw();};
  this.visible.onchange=()=>{this.enabled=this.visible.checked;this.sync();};
  this.refresh.hidden=viewer;
  this.refresh.onclick=async()=>{
   this.refreshBusy=true;this.sync();
   try{await api('eonet-refresh',{});await this.load();}
   catch(e){this.lastError=e.message;}
   finally{this.refreshBusy=false;this.sync();}
  };
  document.addEventListener('seismo-eonet',()=>{
   if(getState().live&&(this.enabled||d.open))this.load();
  });
  this.load({resume:true,viewer});
 }
 key(){const s=this.getState();return s.future?'future':s.live?'live':String(s.asOf);}
 cutoff(){const s=this.getState();return s.live?Date.now():s.asOf;}
 eligible(){return this.key()!=='future'&&this.queryKey===this.key()&&this.data?.available&&this.data.checkedAt<=this.cutoff();}
 load(options){return loadVolcanoFeed(this,options);}
 updateClipping(){VolcanoActivity.prototype.updateClipping.call(this);}
 clearSelection(){this.selected=null;this.detail.replaceChildren();}
 sync(){
  const key=this.key();
  if(this.contextKey!==key){
   this.contextKey=key;this.serial=(this.serial??0)+1;
   clearTimeout(this.timer);this.clearSelection();this.list.replaceChildren();
   this.data=null;this.queryKey=null;this.lastError=null;
   if(key!=='future')this.timer=setTimeout(()=>this.load(),200);
  }
  const eligible=!!this.eligible(),now=this.cutoff();
  if(eligible&&now>=this.expires){this.draw();return;}
  this.pulses.tick();
  const error=this.lastError||this.data?.feed?.error;
  const stale=eligible&&now-this.data.checkedAt>4*3600000;
  const paint=[key,eligible,stale,this.enabled,this.data?.checkedAt,error,this.refreshBusy].join('|');
  if(paint===this.paintKey)return;
  this.paintKey=paint;
  this.group.visible=eligible&&this.enabled&&!!this.displayed.length;
  this.caption.hidden=!this.group.visible;
  this.button.classList.toggle('active',this.group.visible);
  this.button.setAttribute('aria-pressed',String(this.group.visible));
  this.refresh.disabled=this.viewer||key!=='live'||!!this.refreshBusy;
  this.download.hidden=!eligible;
  if(eligible){
   this.download.href='/api/eonet-export?id='+this.data.id;
   const count=this.displayed.length+' of '+this.data.rows.length+' open events';
   const time=new Date(this.data.checkedAt).toISOString().slice(0,16).replace('T',' ')+' UTC';
   const label=count+' · Checked '+time+(stale?' · STALE CHECK':'')+(error?' · CHECK FAILED':'');
   this.caption.textContent='NASA EONET · '+label+' · Violet marks locations only';
   this.status.textContent=label+(this.data.omitted?' · '+this.data.omitted+' without an eligible point':'')+(error?' · '+error:'');
  }else{
   this.status.textContent=error||this.data?.reason||(key==='future'?'Return to an observation time to view NASA events.':'Reading NASA records…');
   this.list.replaceChildren();this.clearSelection();
  }
  this.earth.needsFrame=true;
 }
 draw(){
  this.earth.clear(this.group);this.list.replaceChildren();this.displayed=[];
  this.paintKey=null;this.expires=Infinity;
  if(!this.eligible()){this.sync();return;}
  const now=this.cutoff(),windowMs=Number(this.period.value)*day;
  const previous=this.selected;
  const query=this.search.value.trim().toLowerCase(),positions=[],colors=[];
  for(const v of this.data.rows){
   if(windowMs&&now-v.date>windowMs||![v.name,v.id,v.number].some(s=>s?.toLowerCase().includes(query)))continue;
   if(windowMs)this.expires=Math.min(this.expires,v.date+windowMs+1);
   this.displayed.push(v);
   if(previous?.id===v.id&&previous.date===v.date){
    this.selected=v;
    if(this.earth.volcanoFocus?.record===previous)this.earth.volcanoFocus.record=v;
   }
   const b=document.createElement('button'),name=document.createElement('strong'),date=document.createElement('span');
   b.className='volcano-row';b.dataset.nasa=v.id;b.setAttribute('aria-pressed',String(v===this.selected));
   name.textContent=v.name;date.textContent=stamp(v.date)+' · '+v.id;
   b.append(name,date);b.onclick=()=>this.select(v.id);this.list.append(b);
   positions.push(...unit(v).map(x=>x*1.015));
   new THREE.Color(v===this.selected?0xffffff:0xc49aff).toArray(colors,colors.length);
  }
  if(this.selected&&!this.displayed.includes(this.selected))this.clearSelection();
  if(!this.displayed.length)this.list.textContent='No matching points. Try a longer date range.';
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  this.group.add(this.earth.surfacePoints(g,{map:this.earth.volcanoes.texture,alphaTest:.3,size:19,
   sizeAttenuation:false,vertexColors:true,depthWrite:true,toneMapped:false}));
  this.group.children[0].renderOrder=2;
  this.pulses.draw(this.displayed,()=>0xc49aff);this.updateClipping();this.sync();
  if(this.selected&&this.selected!==previous)this.select(this.selected.id);
 }
 select(id){
  const v=this.displayed.find(row=>row.id===id);
  if(!v||!this.eligible())return;
  this.selected=v;
  const node=this.detail;
  node.innerHTML='<h3></h3><p></p><button class="secondary" id="nasa-focus">Locate on Earth</button><p class="nasa-links"></p>';
  node.querySelector('h3').textContent=v.name;
  node.querySelector('p').textContent='Point dated '+stamp(v.date)+' UTC · '+v.lat+'°, '+v.lon+'° · '+v.id;
  node.querySelector('button').onclick=()=>{
   this.enabled=this.visible.checked=true;this.sync();this.pulses.locate(v);this.dialog.close();
  };
  for(const source of [{id:'NASA event',url:'https://eonet.gsfc.nasa.gov/api/v3/events/'+v.id},...v.sources]){
   const a=document.createElement('a');a.href=source.url;a.target='_blank';a.rel='noreferrer';
   a.textContent=source.id+' ↗';node.querySelector('.nasa-links').append(a);
  }
  this.earth.addVolcanoHistory(this);
  for(const b of this.list.children)b.setAttribute('aria-pressed',String(b.dataset.nasa===id));
  const color=this.group.children[0].geometry.attributes.color;
  this.displayed.forEach((row,i)=>new THREE.Color(v===row?0xffffff:0xc49aff).toArray(color.array,3*i));
  color.needsUpdate=true;this.earth.needsFrame=true;
 }
 evidence(){
  if(!this.group.visible||!this.eligible())return null;
  return {id:this.data.id,checkedAt:this.data.checkedAt,receipt:this.data.receipt,
   stale:!!(this.lastError||this.data.feed?.error||this.cutoff()-this.data.checkedAt>4*3600000),
   days:Number(this.period.value)||null,displayed:this.displayed,selected:this.selected??null,
   animation:this.pulses.evidence(),symbols:'Violet NASA EONET open event points. Dates are location dates. No eruption or severity inferred.'};
 }
}
