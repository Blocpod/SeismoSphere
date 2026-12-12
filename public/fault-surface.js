import {terrainFrame} from './terrain-profile.js';

const compass='N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ');
const rad=Math.PI/180;

// GEM tuples are (preferred, minimum, maximum). Never fill a missing preferred value.
function preferred(value){
 const match=/^\(\s*(\d+(?:\.\d+)?)\s*,[^,]*,[^,]*\)$/.exec(value);
 return match?Number(match[1]):NaN;
}

export function faultSurface({properties:p,geometry}){
 const dip=preferred(p.average_dip),upper=preferred(p.upper_seis_depth),lower=preferred(p.lower_seis_depth);
 if(!(dip>0&&dip<=90&&lower>upper&&Number.isFinite(lower))||geometry.type!=='LineString')return null;
 const direction=String(p.dip_dir??'').trim().toUpperCase();
 const bearing=/^\d{1,3}$/.test(direction)?Number(direction):compass.indexOf(direction)*22.5;
 if(dip!==90&&(bearing<0||bearing>360))return null;
 const slope=dip===90?0:1/Math.tan(dip*rad);
 const points=geometry.coordinates.map(([lon,lat])=>({lon,lat}));
 if(points.length<2||points.some(({lat,lon})=>!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180))return null;
 // Center in projected kilometres, including traces which cross the antimeridian.
 const anchor=terrainFrame(points[0]),bounds=points.map(anchor.project);
 if(bounds.some(v=>!v||Math.hypot(v.x,v.z)>1000))return null;
 const middle=key=>{
   const values=bounds.map(v=>v[key]);
   return (Math.min(...values)+Math.max(...values))/2;
 };
 const center=anchor.location(middle('x'),middle('z')),frame=terrainFrame(center);
 const line=points.map(frame.project),faces=[],trace=[],edges=[],guides=[];
 let extent=0,heading=0,longest=0,omitted=0;
 for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
   if(len<1e-6)continue;
   trace.push(a.x,0,a.z,b.x,0,b.z);
   extent=Math.max(extent,Math.abs(a.x),Math.abs(a.z),Math.abs(b.x),Math.abs(b.z));
   // Dip direction chooses the side of the perpendicular to local strike.
   const dot=(-dz*Math.sin(bearing*rad)-dx*Math.cos(bearing*rad))/len;
   if(slope&&Math.abs(dot)<1e-6){omitted++;continue;}
   const sign=slope&&dot<0?-1:1,nx=-dz/len*sign,nz=dx/len*sign;
   if(len>longest){longest=len;heading=Math.atan2(nx,nz)+.35;}
   function at(v,d){
     const x=v.x+nx*slope*d,z=v.z+nz*slope*d;
     extent=Math.max(extent,Math.abs(x),Math.abs(z));
     return [x,-d,z];
   }
   const u=at(a,upper),v=at(b,upper),w=at(a,lower),t=at(b,lower);
   faces.push(...u,...v,...w,...v,...t,...w);
   edges.push(...u,...v,...w,...t);
   guides.push(...u,...w,...v,...t);
   if(upper)guides.push(a.x,0,a.z,...u,b.x,0,b.z,...v);
 }
 const width=10*Math.ceil(Math.max(70,lower*3,extent*2.45)/10);
 if(!faces.length||width>1000)return null;
 return {...center,fault:{width,dip,upper,lower,heading,omitted,faces,edges,trace,guides,
   direction:dip===90?'vertical':direction+(/^\d+$/.test(direction)?'°':'')}};
}

export function faultSummary({dip,direction,upper,lower}){
 const format=n=>Number(n.toFixed(2));
 return `${format(dip)}° ${direction} · ${format(upper)}–${format(lower)} km`;
}
