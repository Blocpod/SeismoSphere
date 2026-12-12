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
 const frame=terrainFrame(event),width=Math.max(320,Math.ceil(event.depth/100)*200);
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
   if(row.id===event.id||!Number.isFinite(row.time)||row.time>cutoff||row.type!=='earthquake'||!Number.isFinite(row.depth))continue;
   const local=plan.frame.project(row);
   if(local&&Math.max(Math.abs(local.x),Math.abs(local.z))<=plan.width/2)
     points.push({row,...local});
 }
 return points;
}

export function fillTerrain(heights,addresses,bytes){
 for(let i=0;i<addresses.length;i+=2){
   const p=addresses[i+1];
   heights[addresses[i]]=bytes[p]+256*bytes[p+1]-12000;
 }
}
