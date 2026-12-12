import {makeSection,surfaceVector,SECTION_EARTH_KM as R} from './section-geometry.js';

const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const degrees=(east,north)=>(Math.atan2(east,north)*180/Math.PI+360)%360;

export function measureWatch({center,radiusKm},point){
  if(!valid(point))throw new RangeError('Enter a valid latitude and longitude.');
  const {radial,normal,tangent}=makeSection({lat:center.lat,lon:center.lon});
  const v=surfaceVector(point),east=-dot(v,normal),north=dot(v,tangent),size=Math.hypot(east,north);
  const km=Math.atan2(size,dot(v,radial))*R;
  const marginKm=Math.abs(radiusKm-km)<1e-7?0:radiusKm-km;
  return {km,marginKm,bearing:size<1e-10?null:degrees(east,north)};
}

// Spatial membership alone. A watch can contain an event that predates its
// window, or whose magnitude is outside the model's estimated range.
export function coveringWatches(watches,point){
  const rows=[];
  for(const watch of watches){
    const {km,marginKm}=measureWatch(watch,point);
    if(marginKm>=0)rows.push({watch,km,marginKm});
  }
  return rows.sort((a,b)=>a.km-b.km);
}

// Use only a retained minor arc through the target. At a bend the first
// matching segment is the incoming leg. The ellipse is a drawing convention.
export function watchAxis(f){
  if(!f.path?.length||['Null','Recent-rate'].includes(f.engine))return null;
  for(let i=1;i<f.path.length;i++){
    const a=f.path[i-1],b=f.path[i];
    if(!valid(a)||!valid(b))continue;
    const start=surfaceVector(a),end=surfaceVector(b);
    const arc=Math.atan2(Math.hypot(...end.map((v,j)=>v-start[j])),Math.hypot(...end.map((v,j)=>v+start[j])))*2;
    if(arc<1e-7||arc>Math.PI-.01)continue;
    const from=measureWatch(f,a),to=measureWatch(f,b);
    if(Math.abs(from.km+to.km-arc*R)>1e-5)continue;
    const bearing=from.km>to.km?(from.bearing+180)%360:to.bearing;
    return {leg:i,bearing,majorKm:f.radiusKm*55/100,minorKm:f.radiusKm*.25};
  }
  return null;
}
