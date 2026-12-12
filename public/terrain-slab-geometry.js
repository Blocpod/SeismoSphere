import {SECTION_EARTH_KM as R} from './section-geometry.js';
import {slabGridPoint,slabTriangles} from './slab-surface-geometry.js';

const degrees=180/Math.PI;

// A spherical cap encloses all four corners of the equidistant terrain
// square. Keep a halo of source nodes for triangles crossing its edges.
export function terrainSlabBounds(region,center,width){
 const {longitudeStart,latitudeStart,step,width:n,height:m}=region;
 const radius=width/Math.SQRT2/R,lat=center.lat/degrees;
 const halfLon=Math.abs(lat)+radius>=Math.PI/2?180:
   Math.asin(Math.sin(radius)/Math.cos(lat))*degrees;
 const mid=longitudeStart+(n-1)*step/2;
 const lon=center.lon+360*Math.round((mid-center.lon)/360);
 const y=(center.lat-latitudeStart)/step,x=(lon-longitudeStart)/step;
 const left=Math.max(0,Math.floor(x-halfLon/step)-1);
 const right=Math.min(n-1,Math.ceil(x+halfLon/step)+1);
 const first=Math.max(0,Math.floor(y-radius*degrees/step)-1);
 const last=Math.min(m-1,Math.ceil(y+radius*degrees/step)+1);
 if(right<=left||last<=first)return null;
 return {left,first,columns:right-left+1,rows:last-first+1,central:!!slabGridPoint(region,center)};
}

export function localSlabMesh(region,cells,bounds,plan,bottom){
 if(cells.length!==region.width*region.height*5)throw Error('Unexpected Slab2 dimensions.');
 const {left,first,columns,rows}=bounds;
 const depths=new Float32Array(columns*rows),positions=new Float32Array(depths.length*3);
 const sd=new Float32Array(depths.length);
 const half=plan.width/2;
 for(let v=0,i=0;v<rows;v++){
   const lat=region.latitudeStart+(first+v)*region.step;
   for(let u=0;u<columns;u++,i++){
     const offset=((first+v)*region.width+left+u)*5;
     const depth=cells[offset],error=cells[offset+1];
     sd[i]=error>=0&&Math.abs(depth)+error<=R?error:NaN;
     depths[i]=depth;
     if(!Number.isFinite(depth))continue;
     const lon=region.longitudeStart+(left+u)*region.step;
     const {x,z}=plan.frame.project({lat,lon});
     positions.set([x,-depth,z],i*3);
   }
 }
 // Clip triangles that straddle the exact block boundary in the shader,
 // retaining the source grid's original diagonal and missing-cell mask.
 const indices=slabTriangles(columns,rows,depths);
 let end=0;
 for(let i=0;i<indices.length;i+=3){
   const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
   if(Math.min(positions[a],positions[b],positions[c])>half||
      Math.max(positions[a],positions[b],positions[c])< -half||
      Math.min(positions[a+2],positions[b+2],positions[c+2])>half||
      Math.max(positions[a+2],positions[b+2],positions[c+2])< -half||
      Math.max(positions[a+1],positions[b+1],positions[c+1])< -bottom)continue;
   indices[end++]=a/3;indices[end++]=b/3;indices[end++]=c/3;
 }
 return {positions,indices:indices.subarray(0,end),sd,boundsIndices:slabTriangles(columns,rows,sd)};
}
