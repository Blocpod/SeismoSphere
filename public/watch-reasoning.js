import {measureWatch} from './watch-geometry.js';

const utc=t=>new Date(t).toISOString().slice(0,19).replace('T',' ')+' UTC';
const signed=n=>n>0?'+'+n:String(n);
const clamp=n=>Math.max(0,Math.min(100,n));

export function scoreSteps(watch){
 if(watch.engine!=='DS'||!Number.isFinite(watch.modelMatch)||!watch.factors?.length)return null;
 let total=0;
 const steps=watch.factors.map(factor=>{
   const start=total;
   total+=factor.points;
   return {factor,start,end:total};
 });
 if(!Number.isFinite(total))return null;
 return {steps,total,verified:clamp(total)===watch.modelMatch};
}

function element(parent,tag,text,cls){
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(cls)el.className=cls;
 parent.append(el);
 return el;
}
function action(parent,text,fn){
 const button=element(parent,'button',text,'secondary');
 button.type='button';button.onclick=fn;
 return button;
}

// Never join historical inputs against the current event list. A watch
// carries its own source revisions, even after its full preview expires.
export function watchReasoning(root,watch,{api,sources,locate,trace,target,replay}){
 const score=scoreSteps(watch);
 if(!score||!root)return;
 const {steps,total,verified}=score;
 const tree=element(root,'details',null,'rule-tree');
 const head=element(tree,'summary');
 element(head,'span','Model match');
 element(head,'b',watch.modelMatch+'/100');
 element(head,'span','Inspect score','rule-disclosure');
 const info=element(tree,'div',null,'rule-body');
 element(info,'p','Catalog cutoff · '+utc(watch.asOf),'rule-data');
 const arithmetic=steps.map(({factor:f},i)=>i?signed(f.points):String(f.points)).join(' ');
 element(info,'p',arithmetic+' = '+total+(verified&&total!==watch.modelMatch?' · limited to '+watch.modelMatch:'')+
   (verified?'':' · differs from saved score'),'rule-arithmetic');
 const controls=element(info,'div',null,'rule-steps');
 const previous=action(controls,'‹ Back',()=>activate(current-1,true));
 const progress=element(controls,'span');
 const next=action(controls,'Next ›',()=>activate(current+1,true));
 const rows=[];
 const extent=Math.max(100,...steps.map(s=>s.end)),floor=Math.min(0,...steps.map(s=>s.end));
 const scale=x=>100*(x-floor)/(extent-floor);
 let current=-1,request;
 function evidence(){
   if(!request){
     const ref=watch.id?{forecastId:watch.id}:{analysisId:watch.previewAnalysisId};
     if(!watch.id&&!ref.analysisId)throw Error('Original preview unavailable.');
     request=api('watch-evidence?'+new URLSearchParams({...ref,key:watch.key})).then(data=>{
       if(data.key!==watch.key||data.asOf!==watch.asOf||data.forecastId!==ref.forecastId||
          data.analysisId!==ref.analysisId)throw Error('Evidence does not match this watch.');
       return data;
     }).catch(error=>{request=null;throw error;});
   }
   return request;
 }
 function pointButton(box,point,title,spacing=false){
   const {km,marginKm}=measureWatch(watch,point);
   const label=title??('M'+point.mag+' · '+point.depth+' km deep · '+(point.place||point.id));
   const button=locate?action(box,label,()=>locate(point)):element(box,'p',label);
   if(locate)button.classList.add('rule-location');
   element(button,'small',(point.id?point.id+' · '+utc(point.time)+'\n':'')+km.toFixed(1)+' km from center'+(locate?' · Locate ↗':''));
   if(!spacing)element(button,'small',marginKm===0?'On boundary':Math.abs(marginKm).toFixed(1)+' km '+(marginKm>0?'inside':'outside')+' the target');
   if(spacing&&point.fromFirstKm!=null)element(button,'small',point.fromFirstKm.toFixed(1)+' km from '+watch.sourceEvents[0].id);
 }
 async function populate(box,f){
   const ids=f.evidence??[],rule=f.rule;
   box.replaceChildren();
   element(box,'p',f.detail);
   const route=rule.startsWith('Configured ');
   const recency=rule==='Recency';
   const local=rule==='Local release contrast',boundary=rule==='Boundary proximity';
   const linked=local?[]:recency?sources.slice(-1):sources.filter(e=>ids.includes(e.id));
   if(recency&&linked.length){
     const age=(watch.asOf-linked[0].time)/86400000;
     element(box,'p','Latest source was '+age.toFixed(2)+' days old at the cutoff.','rule-data');
   }
   if(route){
     for(const id of ids){
       const p=watch.routeProvenance?.find(p=>p.id===id);
       element(box,'p',[id,p?.status??'Provenance unavailable',p?.locator].filter(Boolean).join(' · '),'rule-data');
     }
   }
   if(trace&&(route||/fulcrum|spacing|redistribution/i.test(rule)))action(box,'Trace retained path ↗',trace);
   if(rule==='Source activity'&&replay)action(box,'Replay inputs in time order ↗',replay);
   for(const e of linked)pointButton(box,e);
   if(route)return;
   const missing=ids.filter(id=>!linked.some(e=>e.id===id));
   if(!missing.length&&!local&&!boundary)return;
   const loading=element(box,'p','Reading original evidence…','rule-data');
   try{
     const data=await evidence();
     if(!loading.isConnected)return;
     loading.remove();
     if(local){
       element(box,'p',data.localCount+' matching earthquakes within '+watch.radiusKm+' km · '+data.provider+'\n'+utc(data.start)+' to '+utc(data.asOf),'rule-data');
       if(data.strongest){
         const overlap=sources.some(e=>e.id===data.strongest.id);
         element(box,'strong','Largest local observation'+(overlap?' · also a source':''));
         pointButton(box,data.strongest);
       }else if(target)action(box,'Inspect target radius ↗',target);
     }
     if(boundary){
       if(data.boundary)pointButton(box,{...data.boundary,sample:true},'PB2002 sample · distance reproduced');
       else element(box,'p','Installed reference cannot reproduce the saved distance.');
     }
     if(rule==='Repeated spacing'&&data.separation!=null)
       element(box,'p','Source spacing '+data.separation.toFixed(1)+' km · ±15%','rule-data');
     for(const id of missing){
       if(local&&id===data.strongest?.id)continue;
       const event=data.events.find(e=>e.id===id);
       if(event)pointButton(box,event,null,rule==='Repeated spacing');
       else element(box,'p',id+' · original observation unavailable');
     }
   }catch(error){
     loading.textContent=error.message;
     if(missing.length)element(box,'p',missing.join(' · '));
   }
 }
 function activate(index,move){
   const item=rows[index];if(!item)return;
   current=index;
   for(const row of rows){
     row.button.setAttribute('aria-expanded',String(row===item));
     row.box.hidden=row!==item;
   }
   previous.disabled=index===0;next.disabled=index===rows.length-1;
   progress.textContent=(index+1)+' / '+rows.length;
   item.button.before(controls);
   populate(item.box,item.factor);
   if(move){
     item.button.focus({preventScroll:true});
     item.button.scrollIntoView({block:'center'});
     if(trace&&/fulcrum|spacing|corridor|termination|progression|redistribution/i.test(item.factor.rule))trace();
     else if(target&&/Local release|Boundary/.test(item.factor.rule))target();
     else if(locate){
       const source=item.factor.rule==='Recency'?sources.at(-1):sources.find(e=>item.factor.evidence?.includes(e.id));
       if(source)locate(source);
     }
   }
 }
 for(const [i,{factor,start,end}] of steps.entries()){
   const button=action(info,'',()=>activate(i,true));
   button.className='rule-row';button.setAttribute('aria-controls','rule-evidence-'+i);
   element(button,'span',factor.rule);
   element(button,'b',signed(factor.points));
   const track=element(button,'i');
   track.setAttribute('aria-hidden','true');
   track.style.setProperty('--start',scale(Math.min(start,end))+'%');
   track.style.setProperty('--span',100*Math.abs(end-start)/(extent-floor)+'%');
   button.classList.toggle('deduction',factor.points<0);
   const box=element(info,'div',null,'rule-evidence');box.id='rule-evidence-'+i;
   box.hidden=true;box.setAttribute('aria-live','polite');
   rows.push({button,box,factor});
 }
 tree.ontoggle=()=>{
   head.lastElementChild.textContent=tree.open?'Close score':'Inspect score';
   if(tree.open&&current<0)activate(0,false);
 };
 element(root,'p','Experimental rule score. It does not measure earthquake probability.','watch-note');
 return ()=>{tree.open=true;activate(0,true);};
}
