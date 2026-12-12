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
 return {location,project};
}

// Each vertex uses the nearest source cell. Group reads by tile so even a
// footprint crossing the pole needs only two source downloads in memory.
export function terrainPlan(event,steps=180){
 const frame=terrainFrame(event),width=Math.max(320,Math.ceil((event.depth??0)/100)*200);
 const stride=steps+1,spacing=width/steps,tiles=new Map();
 for(let row=0;row<=steps;row++)for(let col=0;col<=steps;col++){
   const {lat,lon}=frame.location((col-steps/2)*spacing,(row-steps/2)*spacing);
   const x=Math.floor((lon+180)*60)%21600,y=Math.min(10799,Math.floor((lat+90)*60));
   const id=Math.floor(y/tileSize)*24+Math.floor(x/tileSize);
   if(!tiles.has(id))tiles.set(id,[]);
   tiles.get(id).push(row*stride+col,2*((y%tileSize)*tileSize+x%tileSize));
 }
 return {frame,width,steps,stride,spacing,tiles};
}

export function terrainObservations(plan,event,catalog,cutoff){
 const points=[];
 for(const row of catalog){
   if((!event.volcano&&row.id===event.id)||!Number.isFinite(row.time)||row.time>cutoff||row.type!=='earthquake'||!Number.isFinite(row.depth))continue;
   const local=plan.frame.project(row);
   if(local&&Math.max(Math.abs(local.x),Math.abs(local.z))<=plan.width/2)
     points.push({row,...local});
 }
 return points;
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
 const stale=cutoff-checked>(weekly?4*3600000:30*60000);
 const warning=failed||data.feed?.error?' · Check failed':stale?' · Stale check':'';
 if(weekly){
   const publication=data.publication.publishedAt;
   const dates=[publication,row.publishedAt].filter(Boolean).map(t=>Date.parse(t));
   if(dates.some(t=>!Number.isFinite(t)||t>cutoff))return null;
   const age=dates.some(t=>cutoff-t>9*86400000)?' · Older publication':dates.length<2?' · Incomplete dates':'';
   return {...center,summary:'GVP weekly · '+(row.category||'Report')+age+warning,
     date:row.publishedAt?'Published '+stamp(Date.parse(row.publishedAt)):'Publication date unavailable'};
 }
 if(kind!=='status')return null;
 return {...center,summary:'USGS · Ground '+row.alertLevel+' · Aviation '+row.aviationColor+warning,date:'Checked '+stamp(checked)};
}

export function fillTerrain(heights,addresses,bytes){
 for(let i=0;i<addresses.length;i+=2){
   const p=addresses[i+1];
   heights[addresses[i]]=bytes[p]+256*bytes[p+1]-12000;
 }
}
