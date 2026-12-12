// Re-read the host's latest receipt first. A sleeping tab may have missed the
// server push even though another device already refreshed the source.
export async function loadVolcanoFeed(layer,{resume=false,viewer=false}={}){
 const weekly=layer.pulses.weekly,key=layer.key(),serial=layer.serial=(layer.serial??0)+1;
 layer.contextKey=key;
 const current=()=>serial===layer.serial&&key===layer.key();
 const nasa=layer.pulses.nasa,endpoint=nasa?'eonet':weekly?'weekly-volcanoes':'volcano-status';
 if(key==='future'){
  layer.data=null;
  layer.draw();
  return;
 }
 if(!layer.data)layer.status.textContent=nasa?'Reading NASA records…':weekly?'Reading retained weekly reports…':'Reading retained USGS status…';
 try{
  const cutoff=key==='live'?Date.now():layer.getState().asOf;
  const data=await layer.api(endpoint+'?asOf='+cutoff);
  if(!current())return;
  const changed=layer.queryKey!==key||layer.data?.id!==data.id||!data.available;
  // An unchanged NASA response can contain a previously future-dated point.
  const newCheck=nasa&&data.checkedAt!==layer.data?.checkedAt;
  layer.queryKey=key;
  layer.data=data;
  layer.lastError=null;
  if(changed){
   layer.selected=null;
   layer.detail.replaceChildren();
   layer.draw();
  }else if(newCheck){
   layer.draw();
  }
  if(data.available&&!nasa){
   for(const raw of [true,false]){
    const id=(weekly?'#weekly-':'#volcano-activity-')+(raw?'source':'record');
    layer.dialog.querySelector(id).href='/api/'+endpoint+'-export?'+new URLSearchParams({id:data.id,...(raw?{raw:'1'}:{})});
   }
  }
  const due=!data.available||data.feed?.error||cutoff-data.checkedAt>=(weekly||nasa?120:15)*60000;
  if(resume&&key==='live'&&!viewer&&due&&!data.busy&&!layer.refreshBusy){
   layer.refreshBusy=true;
   layer.sync();
   try{
    await layer.api(endpoint+'-refresh',{});
    if(current())await layer.load();
   }finally{layer.refreshBusy=false;}
  }
 }catch(e){
  if(current())layer.lastError=e.message;
 }finally{
  layer.paintKey=null;
  layer.sync();
 }
}
