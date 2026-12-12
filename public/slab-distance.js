import {Triangle,Vector3} from './vendor/three.core.js';
import {slabPosition,slabTriangles} from './slab-surface-geometry.js';

// Search the complete, unexaggerated regional depth mesh. A vertical offset
// at an epicenter can be much larger than the distance to a dipping surface.
export function nearestSlabPoint(region,cells,event){
 const {width,height,longitudeStart,latitudeStart,step}=region;
 const depth=Float32Array.from({length:cells.length/5},(_,i)=>cells[5*i]);
 const indices=slabTriangles(width,height,depth);
 if(!indices.length)return null;
 const radius=6371.0088,point=new Vector3(...slabPosition(event.lon,event.lat,event.depth));
 const positions=new Float64Array(3*depth.length);
 for(let i=0;i<depth.length;i++)if(Number.isFinite(depth[i])){
  const lat=latitudeStart+Math.floor(i/width)*step,lon=longitudeStart+i%width*step;
  positions.set(slabPosition(lon,lat,depth[i]),i*3);
 }
 const triangle=new Triangle(),candidate=new Vector3(),nearest=new Vector3();
 let min=Infinity,offset;
 for(let j=0;j<indices.length;j+=3){
  triangle.a.fromArray(positions,indices[j]*3);
  triangle.b.fromArray(positions,indices[j+1]*3);
  triangle.c.fromArray(positions,indices[j+2]*3);
  triangle.closestPointToPoint(point,candidate);
  const squared=point.distanceToSquared(candidate);
  if(squared<min){min=squared;offset=j;nearest.copy(candidate);}
 }
 return {distanceKm:Math.sqrt(min)*radius,depthKm:(1-nearest.length())*radius,
  lat:Math.asin(nearest.y/nearest.length())*180/Math.PI,lon:Math.atan2(-nearest.z,nearest.x)*180/Math.PI,
  triangle:Array.from(indices.subarray(offset,offset+3))};
}
