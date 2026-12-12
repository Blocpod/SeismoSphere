// Use catalog depths before any display exaggeration, rounding or core clamp.
export function depthDistribution(events){
  let min=0,max=700,deepest=null;
  for(const e of events){
    if(!Number.isFinite(e.depth))continue;
    min=Math.min(min,Math.floor(e.depth/10)*10);
    max=Math.max(max,Math.ceil(e.depth/10)*10);
    if(!deepest||e.depth>deepest.depth)deepest=e;
  }
  const bins=Array(70).fill(0);
  for(const {depth} of events)if(Number.isFinite(depth)){
    const i=Math.min(bins.length-1,Math.floor((depth-min)/(max-min)*bins.length));
    bins[i]++;
  }
  return {min,max,bins,deepest};
}

export function depthBand(events,center,halfWidth,scale){
  const min=center-halfWidth,max=center+halfWidth;
  const indices=[],radius=1-center*scale/6371.0088;
  for(let i=0;i<events.length;i++){
    const d=events[i].depth;
    if(Number.isFinite(d)&&d>=min&&d<=max)indices.push(i);
  }
  return {center,halfWidth,min,max,indices,count:indices.length,total:events.length,
    radius:Math.max(.04,radius),clamped:radius<.04,scale};
}
