import {checksum} from './regional-grid.js';

// Both the live inspector and the server's column endpoint use the source's
// original north-to-south row order and wrap +180 onto -180.
export function crustCell(lat,lon){
 if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)throw new Error('Invalid crust sample coordinates.');
 const row=Math.min(179,Math.floor(90-lat)),column=Math.floor(((lon+180)%360+360)%360);
 return {row,column,index:row*360+column,lat:89.5-row,lon:-179.5+column};
}

// The boundary grid hash is retained alongside the other fields in config/crust1.json.
export const boundaryHash='f0b339f5da2d159f754f929e4df5323c27806dfc6e149007e63d949294923947';
export const strata=[
 ['Water','#469cd9'],['Ice','#d0efff'],
 ['Upper sediments','#f3cf8a'],['Middle sediments','#dca05b'],['Lower sediments','#bd7856'],
 ['Upper crystalline crust','#53bdb2'],['Middle crystalline crust','#377f99'],['Lower crystalline crust','#345688'],
 ['Mantle','#572d58']
];

export async function decodeBoundaries(bytes){
 if(bytes.byteLength!==360*180*9*4||await checksum(bytes)!==boundaryHash)
   throw new Error('CRUST1.0 boundary verification failed.');
 // Three RGBA texels per column. Source files are little-endian and store
 // elevations, while the section shader and readouts use positive-down km.
 const view=new DataView(bytes),depths=new Float32Array(360*180*12);
 for(let i=0;i<360*180;i++)for(let j=0;j<9;j++)
   depths[i*12+j]=-view.getFloat32((i*9+j)*4,true);
 return depths;
}

let verified;
export async function loadBoundaries(signal){
 if(verified)return verified;
 const response=await fetch('/assets/crust1/bnds.f32',{signal});
 if(!response.ok)throw new Error('CRUST1.0 data unavailable.');
 const grid=await decodeBoundaries(await response.arrayBuffer());
 signal.throwIfAborted();
 return verified=grid;
}

export function sampleWall(grid,frame,x,z){
 const {lat,lon}=frame.location(x,z),cell=crustCell(lat,lon);
 const boundaries=grid.subarray(cell.index*12,cell.index*12+9);
 const layers=[];
 for(let i=0;i<9;i++){
   const top=boundaries[i],bottom=boundaries[i+1]??null;
   if(top===bottom)continue;
   layers.push({index:i,top,bottom});
 }
 return {lat,lon,cell,layers,moho:boundaries[8]};
}
