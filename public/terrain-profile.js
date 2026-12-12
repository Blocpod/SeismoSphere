import {SECTION_EARTH_KM as radius,makeSection,surfaceVector} from './section-geometry.js';
import {tileSize} from './regional-grid.js';

const rad=Math.PI/180;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

// Local azimuthal equidistant coordinates. East is +x, north is -z, up is +y.
export function terrainFrame(center){
 const {radial,tangent:north,normal}=makeSection(center);
 const east=normal.map(n=>-n);
 function location(x,z){
   const distance=Math.hypot(x,z),angle=distance/radius;
   if(!distance)return {lat:center.lat,lon:center.lon};
   const c=Math.cos(angle),s=Math.sin(angle)/distance;
   const v=radial.map((r,i)=>r*c+(east[i]*x-north[i]*z)*s);
   return {lat:Math.asin(Math.max(-1,Math.min(1,v[1])))/rad,lon:Math.atan2(-v[2],v[0])/rad};
 }
 function project(point){
   const v=surfaceVector(point),x=dot(v,east),z=-dot(v,north);
   const d=Math.hypot(x,z),c=dot(v,radial);
   if(d<1e-12)return c<0?null:{x:0,z:0};
   const k=radius*Math.atan2(d,c)/d;
   return {x:x*k,z:z*k};
 }
 return {location,project,radial,east,north};
}

export function swarmTerrainCenter({swarm,center=swarm.center,events},place){
 const frame=terrainFrame(center);
 let depth=0,extent=0;
 for(const row of events){
   const {x,z}=frame.project(row);
   depth=Math.max(depth,row.depth);
   extent=Math.max(extent,Math.abs(x),Math.abs(z),Math.abs(row.depth)*.62);
 }
 return {...center,place,cluster:true,depth,blockWidth:Math.max(12,Math.ceil(extent*2.45))};
}

export function terrainWidth(event){
 return event.blockWidth??event.fault?.width??Math.max(320,Math.ceil((event.depth??0)/100)*200);
}
// Smaller fault blocks oversample the 1′ grid. Accumulate bilinear weights
// by tile, including adjacent cells across tile boundaries and the date line.
export function terrainPlan(event,steps=180){
 const frame=terrainFrame(event),width=terrainWidth(event);
 const stride=steps+1,spacing=width/steps,tiles=new Map();
 const interpolate=!!(event.fault||event.cluster||event.interpolate)&&spacing<1.8;
 function sample(index,x,y,weight){
   if(!weight)return;
   x=(x+21600)%21600;y=Math.max(0,Math.min(10799,y));
   const id=Math.floor(y/tileSize)*24+Math.floor(x/tileSize);
   if(!tiles.has(id))tiles.set(id,[]);
   const addresses=tiles.get(id);
   addresses.push(index,2*((y%tileSize)*tileSize+x%tileSize));
   if(interpolate)addresses.push(weight);
 }
 for(let row=0;row<=steps;row++)for(let col=0;col<=steps;col++){
   const {lat,lon}=frame.location((col-steps/2)*spacing,(row-steps/2)*spacing);
   const index=row*stride+col,u=(lon+180)*60,v=(lat+90)*60;
   if(!interpolate){sample(index,Math.floor(u),Math.floor(v),1);continue;}
   const x=Math.floor(u-.5),y=Math.floor(v-.5),fx=u-.5-x,fy=v-.5-y;
   sample(index,x,y,(1-fx)*(1-fy));sample(index,x+1,y,fx*(1-fy));
   sample(index,x,y+1,(1-fx)*fy);sample(index,x+1,y+1,fx*fy);
 }
 return {frame,width,steps,stride,spacing,tiles,interpolate};
}

export function terrainObservations(plan,event,catalog,cutoff){
 const points=[];
 for(const row of catalog){
   if((!event.fault&&!event.volcano&&row.id===event.id)||!Number.isFinite(row.time)||row.time>cutoff||row.type!=='earthquake'||!Number.isFinite(row.depth))continue;
   const local=plan.frame.project(row);
   if(local&&Math.max(Math.abs(local.x),Math.abs(local.z))<=plan.width/2)
     points.push({row,...local});
 }
 return points;
}

export function terrainFloor(width,event,nearby,lowestM,partnerDepth=0){
 const depth=event.volcano?nearby.reduce((d,p)=>Math.max(d,p.row.depth),0):event.fault?.lower??event.depth??0;
 return Math.max(width*.22,Math.max(depth,partnerDepth)+width*.09,-lowestM*.01+width*.025);
}

// Match PlaneGeometry's southwest-to-northeast diagonal within each cell.
// A surface symbol represents an epicenter. Depth is only used in the cutaway.
export function terrainHeight(plan,heights,{x,z}){
 const {steps,stride,spacing}=plan;
 const u=Math.min(steps,Math.max(0,x/spacing+steps/2)),v=Math.min(steps,Math.max(0,z/spacing+steps/2));
 const col=Math.min(steps-1,Math.floor(u)),row=Math.min(steps-1,Math.floor(v));
 const i=row*stride+col,a=u-col,b=v-row;
 return a+b<=1?heights[i]*(1-a-b)+heights[i+1]*a+heights[i+stride]*b:
   heights[i+stride+1]*(a+b-1)+heights[i+1]*(1-b)+heights[i+stride]*(1-a);
}

// The overview uses the same horizontal footprint and north half as the
// initial terrain cut. Decimate the global relief, never the catalog.
export function previewTerrain(event,grid){
 const frame=terrainFrame(event),width=terrainWidth(event),steps=128,stride=steps+1;
 const spacing=width/steps,mid=steps/2,heights=new Float32Array(stride*stride);
 for(let row=0;row<=mid+1;row++)for(let col=0;col<=steps;col++){
   const p=frame.location((col-mid)*spacing,(row-mid)*spacing);
   heights[row*stride+col]=grid.heightAt(p.lat,p.lon);
 }
 const bottom=Math.max(width*.22,event.depth+width*.09);
 return {frame,width,steps,stride,spacing,heights,bottom};
}

// Only the north-to-south prefix through the current cut is visible.
// First complete grid row on the camera side of a north-to-south cut.
export function terrainCutRow({steps,spacing},z){
 return Math.max(1,Math.min(steps,Math.ceil(steps/2+(z-1e-7)/spacing)));
}

export function terrainSequence(points,count,retainTime){
 const order=Array.from({length:count},(_,i)=>i).sort((a,b)=>points[a].row.time-points[b].row.time);
 const frames=[];
 for(const [i,index] of order.entries()){
  const time=points[index].row.time;
  if(frames.at(-1)?.time!==time)frames.push({time,start:i,end:i+1});
  else frames.at(-1).end=i+1;
 }
 // A cut may remove every event at the cursor, even the first one.
 // Keep a zero-event step so moving the section never advances replay.
 if(Number.isFinite(retainTime)&&!frames.some(f=>f.time===retainTime)){
   const next=frames.findIndex(f=>f.time>retainTime);
   const start=frames[next]?.start??count;
   frames.splice(next<0?frames.length:next,0,{time:retainTime,start,end:start});
 }
 return {frames,order};
}

// Keep a dated snapshot while the live feeds and the parent dialog refresh.
export function volcanoTerrainCenter(kind,row,data,cutoff,failed=false){
 if(!row||!Number.isFinite(row.lat)||!Number.isFinite(row.lon)||Math.abs(row.lat)>90||Math.abs(row.lon)>180||!Number.isFinite(cutoff))return null;
 const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
 const center={id:row.id,place:row.name,lat:row.lat,lon:row.lon,volcano:true};
 if(kind==='reference'){
   const received=Date.parse(data.provenance.retrievedAt);
   if(!Number.isFinite(received)||received>cutoff)return null;
   return {...center,summary:'GVP · VOTW '+data.provenance.version+' · Catalog only',date:'Received '+stamp(received)};
 }
 const weekly=kind==='weekly',checked=data.checkedAt;
 if(!data.available||!Number.isFinite(checked)||checked>cutoff)return null;
 const stale=cutoff-checked>(weekly||kind==='nasa'?4*3600000:30*60000);
 const warning=failed||data.feed?.error?' · Check failed':stale?' · Stale check':'';
 if(kind==='nasa'){
   if(!Number.isFinite(row.date)||row.date>checked)return null;
   return {...center,summary:'NASA EONET · Open event location'+warning,date:'Point dated '+stamp(row.date)};
 }
 if(weekly){
   const publication=data.publication?.publishedAt;
   const dates=[publication,row.publishedAt].filter(Boolean).map(t=>Date.parse(t));
   if(dates.some(t=>!Number.isFinite(t)||t>cutoff))return null;
   const age=dates.some(t=>cutoff-t>9*86400000)?' · Older publication':dates.length<2?' · Incomplete dates':'';
   return {...center,summary:'GVP weekly · '+(row.category||'Report')+age+warning,
     date:row.publishedAt?'Published '+stamp(Date.parse(row.publishedAt)):'Publication date unavailable'};
 }
 if(kind!=='status')return null;
 return {...center,summary:'USGS · Ground '+row.alertLevel+' · Aviation '+row.aviationColor+warning,date:'Checked '+stamp(checked)};
}

export function fillTerrain(heights,addresses,bytes,interpolate=false){
 for(let i=0;i<addresses.length;i+=interpolate?3:2){
   const p=addresses[i+1];
   const h=bytes[p]+256*bytes[p+1]-12000;
   if(interpolate)heights[addresses[i]]+=h*addresses[i+2];
   else heights[addresses[i]]=h;
 }
}
