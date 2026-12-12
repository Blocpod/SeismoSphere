const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
export async function openChallenge(watch,{api,viewer,history,film,current,freeze,live}){
 if(document.querySelector('#watch-challenge-view'))return;
 const dialog=document.createElement('dialog');
 dialog.id='watch-challenge-view';dialog.setAttribute('aria-labelledby','challenge-title');
 dialog.innerHTML=`<header><div><span class="eyebrow">RED TEAM · WATCH REVIEW</span><h2 id="challenge-title"></h2></div>
   <button class="secondary review-close">Close</button></header>
   <p class="review-status" role="status">Checking the original evidence…</p>
   <div class="review-content" hidden>
    <section class="review-lead"><span class="eyebrow">LEADING OBJECTION</span><h3></h3><p></p><small></small></section>
    <div class="review-tools">
     <button class="secondary" data-review="local">Ask local AI</button>
     <button class="secondary" data-review="astra">Ask Astra 6.3</button>
     <button class="secondary review-film">3D replay</button>
     <button class="secondary review-pairs">Compare history</button>
    </div>
    <div class="review-outcome" aria-live="polite"></div>
    <section class="review-comparison" hidden>
     <h3>Where did matching earthquakes occur?</h3>
     <p></p><div class="review-bar" aria-hidden="true"></div><div class="review-legend"></div>
     <small>Each pair counts once. Windows can overlap and catalog coverage varies. These observations are descriptive.</small>
    </section>
    <div class="review-sides"><section><h3>Case for</h3><div class="review-for"></div></section>
     <section><h3>Case against</h3><div class="review-against"></div></section></div>
    <section class="review-test"><h3>What would count as a miss?</h3><p></p></section>
    <div class="review-lock" hidden><p></p><button class="primary">Freeze this watch + controls</button></div>
   </div>`;
 const get=s=>dialog.querySelector(s);
 get('h2').textContent=watch.region;
 const ref=watch.id?{forecastId:watch.id}:{analysisId:watch.previewAnalysisId};
 const valid=r=>r&&r.key===watch.key&&r.asOf===watch.asOf&&r.forecastId===ref.forecastId&&r.analysisId===ref.analysisId;
 let after;
 get('.review-close').onclick=()=>dialog.close();
 dialog.onclose=()=>{dialog.remove();if(after&&current())after();};
 document.body.append(dialog);dialog.showModal();
 function action(selector,fn){
   get(selector).hidden=!fn;
   get(selector).onclick=()=>{after=fn;dialog.close();};
 }
 action('.review-pairs',history);action('.review-film',film);
 const status=get('.review-status');
 try{
   if(!ref.forecastId&&!ref.analysisId)throw Error('The original analysis is unavailable. Open a saved watch or a current draft.');
   const data=await api('watch-challenge?'+new URLSearchParams({...ref,key:watch.key}));
   if(!dialog.open)return;
   if(!valid(data))throw Error('This review does not match the selected watch.');
   status.textContent=data.provider+' · '+(watch.id?'Frozen '+watch.id:'Draft')+' · Cutoff '+stamp(data.asOf)+' · Model match '+data.modelMatch+'/100';
   get('.review-content').hidden=false;
   if(freeze&&!viewer&&!watch.id){
     get('.review-lock').hidden=false;
     get('.review-lock p').textContent=live?
       'The live window starts when you freeze. The ledger keeps the cutoff, sources and score shown here.':
       'This replay will be saved as a hindcast and excluded from prospective results.';
     action('.review-lock button',freeze);
   }
   const renderLead=(item,credit)=>{
     get('.review-lead h3').textContent=item.title;
     get('.review-lead p').textContent=item.detail;
     get('.review-lead small').textContent=[credit,item.reference].filter(Boolean).join(' · ');
   };
   renderLead(data.objections[0],'Evidence rules');
   const reviewers=[...dialog.querySelectorAll('[data-review]')];
   for(const button of reviewers){
     button.hidden=viewer;
     button.onclick=async()=>{
       reviewers.forEach(b=>b.disabled=true);
       const outcome=get('.review-outcome');
       outcome.textContent='Reviewing the listed objections…';
       try{
         const result=await api('chat',{...ref,watchChallenge:watch.key,brain:button.dataset.review,
           message:'Select the strongest challenge to this watch from the supplied objections.'});
         if(!dialog.open)return;
         const choice=data.objections.find(o=>o.id===result.challengeReference?.objection);
         if(!choice||!valid(result.challengeReference))throw Error('Reviewer returned a different record.');
         renderLead(choice,result.model+' · selected from the evidence below');
         outcome.textContent=result.notice??result.model+' chose “'+choice.title+'”.';
       }catch(error){outcome.textContent=error.message;}
       finally{reviewers.forEach(b=>b.disabled=false);}
     };
   }
   const {comparison:c,envelope:e}=data;
   if(c){
     get('.review-comparison').hidden=false;
     get('.review-comparison p').textContent=c.total?
       c.total+' earlier pairs · M'+e.min+'–'+e.max+' within '+e.radiusKm+' km of each location over '+((e.validUntil-e.validFrom)/86400000)+' days.':
       'No earlier pairs met the match criteria.';
     if(c.total)for(const [label,value,color] of [
       ['Midpoint only',c.midpointOnly,'#5fe6ff'],['Later source only',c.sourceOnly,'#ffb870'],
       ['Both',c.both,'#bcaaff'],['Neither',c.neither,'#85a4b9']]){
       const bar=document.createElement('span'),labelNode=document.createElement('span');
       bar.style.width=100*value/c.total+'%';bar.style.background=color;
       labelNode.textContent=label+' · '+value;labelNode.style.color=color;
       get('.review-bar').append(bar);get('.review-legend').append(labelNode);
     }
   }else if(data.unavailable)get('.review-outcome').textContent=data.unavailable;
   function entry(selector,headline,detail){
     const item=document.createElement('details'),label=document.createElement('summary'),text=document.createElement('p');
     label.textContent=headline;text.textContent=detail;
     item.append(label,text);get(selector).append(item);
   }
   for(const f of data.support)entry('.review-for','+'+f.points+' · '+f.rule,f.detail);
   for(const o of data.objections)entry('.review-against',o.title,[o.detail,o.reference].filter(Boolean).join(' · '));
   get('.review-test p').textContent='With complete coverage from '+stamp(e.validFrom)+' through '+stamp(e.validUntil)+
    ', a full hit requires a new earthquake within '+e.radiusKm+' km at M'+e.min+'–'+e.max+
    '. A match up to 0.5 magnitude beyond either limit is partial. Without either match the result is a miss. Incomplete coverage is ambiguous. Rule points do not measure probability.';
 }catch(error){status.textContent=error.message;}
}
