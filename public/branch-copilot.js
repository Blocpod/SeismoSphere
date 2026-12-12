const prompts={
 compare:'Explain the ranking of these numbered targets. What accounts for the lead and any ties?',
 challenge:'Challenge the leading draft. What weakens its case, and which alternatives share those weaknesses?'
};

export function comparisonRequest(analysis,mode,event,watches){
 return {analysisId:analysis.analysisId,asOf:analysis.asOf,mode,eventId:event.id,branchKeys:watches.map(f=>f.key)};
}

export function sameComparison(request,reference){
 return reference?.analysisId===request.analysisId&&reference.sourceId===request.eventId&&
   reference.asOf===request.asOf&&reference.mode===request.mode&&reference.targets?.length===request.branchKeys.length&&
   reference.targets.every((t,i)=>t.key===request.branchKeys[i]&&t.number===i+1);
}

export function branchCopilot(api,request,provider){
 const root=document.createElement('details');
 root.className='branch-copilot';
 root.innerHTML=`<summary>Ask about these targets</summary>
 <form>
  <select aria-label="Comparison assistant"><option value="local">Local AI</option><option value="astra">Astra · ChatGPT</option><option value="rules">Rule evidence</option></select>
  <div><button type="button" data-prompt-kind="compare">Explain ranks</button>
  <button type="button" data-prompt-kind="challenge">Challenge lead</button></div>
  <textarea aria-label="Question about compared targets" rows="2" maxlength="1500" placeholder="Why did #1 outrank #2?"></textarea>
  <button type="submit">Ask about this map</button>
 </form>
 <small class="branch-scope"></small>
 <section aria-live="polite" hidden><strong></strong><div class="branch-facts" hidden></div><p></p><small></small><div></div></section>`;
 const form=root.querySelector('form'),input=form.querySelector('textarea'),brain=form.querySelector('select');
 const output=root.querySelector('section'),title=output.querySelector('strong'),answer=output.querySelector('p');
 const note=output.querySelector('small'),keys=output.lastElementChild,facts=output.querySelector('.branch-facts');
 brain.value=({codex:'astra',deterministic:'rules'})[provider]??'local';
 let snapshot=request;
 function scope(){
   const local=brain.value==='rules';
   input.hidden=local;
   form.querySelector('div').hidden=local;
   form.querySelector('[type=submit]').textContent=local?'Read recorded differences':'Ask about this map';
   root.querySelector('.branch-scope').textContent=snapshot.branchKeys.length+' drafts · '+new Date(snapshot.asOf).toISOString().slice(0,16).replace('T',' ')+' UTC · '+(brain.value==='astra'?'Sends this comparison to ChatGPT.':local?'No AI request.':'Runs on this PC.');
 }
 function sync(next){
   snapshot=next;
   scope();
   if(!output.hidden&&output.dataset.snapshot!==snapshot.analysisId){
     title.textContent='Earlier comparison · '+(output.dataset.provider??'')+' · '+output.dataset.utc;
     note.textContent='The map has refreshed. Target numbers below refer to the earlier snapshot.';
   }
 }
 function reveal(){
   const panel=root.closest('#selection');
   if(!panel)return;
   const top=output.getBoundingClientRect().top-panel.getBoundingClientRect().top;
   panel.scrollTop+=Math.max(0,top-58);
 }
 async function ask(message){
   if(brain.disabled)return;
   if(!message){input.focus();return;}
   const original=snapshot;
   const utc=new Date(original.asOf).toISOString().slice(0,19).replace('T',' ')+' UTC';
   output.dataset.snapshot=original.analysisId;
   output.dataset.utc=utc;output.dataset.provider=brain.selectedOptions[0].textContent;
   output.hidden=false;
   keys.replaceChildren();facts.hidden=true;
   title.textContent=brain.selectedOptions[0].textContent+' · Working…';
   answer.textContent=message;note.textContent='';
   const body={...original,brain:brain.value,message};
   for(const el of form.elements)el.disabled=true;
   reveal();
   try{
     const result=await api('chat',body);
     if(!root.isConnected)return;
     if(!sameComparison(original,result.branchReference))throw Error('The response does not match this comparison. Reopen the map.');
     output.dataset.provider=result.model;
     title.textContent=result.model+' · '+utc;
     facts.hidden=!result.scoreSummary;
     facts.textContent=result.scoreSummary??'';
     answer.textContent=result.answer;
     note.textContent=result.notice??'Draft model scores are uncalibrated. Numbers refer to the targets below.';
     for(const target of result.branchReference.targets){
       const row=document.createElement('span');
       row.textContent='#'+target.number+' · '+target.region+' · '+target.score+'/100';
       keys.append(row);
     }
     sync(snapshot);
   }catch(error){
     title.textContent='Comparison unavailable';
     answer.textContent=error.message;
     note.textContent='You can still read the rule table on this map.';
   }finally{
     for(const el of form.elements)el.disabled=false;
     if(root.isConnected&&root.open)reveal();
   }
 }
 for(const button of form.querySelectorAll('[data-prompt-kind]'))button.onclick=()=>ask(prompts[button.dataset.promptKind]);
 brain.onchange=scope;
 form.onsubmit=e=>{e.preventDefault();ask(brain.value==='rules'?prompts.compare:input.value.trim());};
 scope();
 return {root,sync};
}
