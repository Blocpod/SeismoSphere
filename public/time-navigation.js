const hour=3600000;
export function timelineBase(state){
 return state.timelineAnchor??(state.live?state.asOf:state.timelineOrigin??state.asOf);
}

// Keep both the slider origin and the forecast issue time stationary between
// frames, even if the app is paused or a catalog request takes several seconds.
export function timeFrame(state,hours,now=Date.now()){
 const anchored=state.timelineAnchor!=null,live=hours===0&&!anchored;
 const origin=live?now:timelineBase(state);
 const horizon=anchored?(state.future?state.asOf:now):origin;
 const displayTime=origin+hours*hour;
 return {live,timelineOrigin:origin,displayTime,future:displayTime>horizon,
   asOf:Math.min(horizon,displayTime),
   mode:anchored?state.mode:hours>=0?'strict':'catalog-replay'};
}

export function stepTarget(current,delta,end,relative){
 const next=Math.min(end,Math.max(-720,current+delta));
 return relative&&current*next<0?0:next;
}

export function setupTimeNavigation({state,timeline,playing,openReplay}){
 const $=id=>document.getElementById(id);
 const panel=$('time-panel'),slider=$('timeline-slider'),tip=$('time-tip');
 const step=()=>Number($('time-step').value);
 const rate=()=>Number($('time-speed').value);
 const iso=t=>new Date(t).toISOString().slice(0,16);
 let chart;
 function pace(){
  $('time-rate').textContent=step()+'h · '+rate()+'×';
  $('time-pace').textContent='Each frame holds for '+2/rate()+' s and waits for data. Play from live starts 72 hours ago.';
  state.frameMs=2000/rate();
 }
 $('time-step').onchange=$('time-speed').onchange=pace;
 pace();
 const jumps=$('time-jumps');
 document.querySelectorAll('.timeline-ticks button').forEach(source=>{
  const b=document.createElement('button');
  b.textContent=source.textContent;
  b.onclick=()=>{panel.hidePopover();source.click();};
  jumps.append(b);
 });
 panel.addEventListener('beforetoggle',e=>{
  if(e.newState!=='open')return;
  const input=$('time-date');
  input.max=iso(Date.now());
  input.value=iso(state.asOf);
  $('time-strict').checked=!state.live&&state.mode==='strict';
  jumps.children[4].textContent=state.timelineAnchor!=null?'Cutoff':'Now';
 });
 $('time-jump').onsubmit=e=>{
  e.preventDefault();
  panel.hidePopover();
  openReplay($('time-date').value,$('time-strict').checked);
 };
 $('time-play').onclick=()=>{panel.hidePopover();$('play').click();};
 function advance(direction,automatic=false){
  const current=Number(slider.value),end=state.track?.hours??Number(slider.max);
  const next=stepTarget(current,direction*step(),end,state.timelineAnchor==null);
  if(automatic&&(next>=end||(!state.future&&state.timelineAnchor==null&&next===0)))playing(false);
  if(next!==current)return timeline(next,direction>0);
 }
 document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{
  playing(false);
  if(panel.matches(':popover-open'))panel.hidePopover();
  advance(Number(b.dataset.step));
 });
 function preview(hours){
  if(!chart)return;
  const {anchor,bins,peaks,from,to}=chart;
  const time=anchor+hours*hour,offset=(hours+720)/960;
  const i=Math.max(0,Math.ceil(offset*bins.length)-1);
  let detail='Outside loaded interval';
  if(chart.schedule&&time>chart.schedule.asOf){
   const active=chart.schedule.at(time),n=active.filter(f=>f.id).length;
   detail=(chart.schedule.ledger?n+' frozen':'Ledger unavailable')+' · '+(active.length-n)+' drafts';
  }else if(time>(state.timelineAnchor==null?anchor:state.future?state.asOf:Date.now()))detail='Hypotheses only';
  else if(i<to&&i+1>from&&time<=state.asOf&&offset*bins.length>=from){
   const partial=i<from||i+1>to;
   detail=(partial?'Partial bin':960/bins.length+'h bin')+' · '+bins[i]+' quakes'+
    (Number.isFinite(peaks[i])?' · max M'+peaks[i].toFixed(1):'');
   const peak=chart.strongest[i];
   if(peak?.place)detail+='\n'+peak.place;
  }
  tip.textContent=iso(time).replace('T',' ')+' UTC\n'+detail;
  tip.hidden=false;
  const x=8+offset*(slider.clientWidth-16),left=slider.getBoundingClientRect().left;
  const pad=tip.offsetWidth/2+8;
  tip.style.left=Math.min(innerWidth-left-pad,Math.max(pad-left,x))+'px';
 }
 slider.onpointermove=e=>{
  const r=slider.getBoundingClientRect();
  preview(Math.round(960*Math.min(1,Math.max(0,(e.clientX-r.left-8)/(r.width-16))))-720);
 };
 slider.onpointerleave=slider.onpointerup=slider.onblur=slider.onchange=()=>{tip.hidden=true;};
 return {advance,preview,chart:data=>{chart=data;}};
}
