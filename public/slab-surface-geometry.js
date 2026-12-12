const R=6371.0088,rad=Math.PI/180;

// The four pinned CSVs list contours in increasing depth, in consistent
// traverse order within each contour. Preserve multiple depths per lon/lat.
// These are display limits for the ~2.22 km sampling, not USGS topology.
export const foldLimits=Object.freeze({rowStepKm:2.25,alongKm:5,crossKm:6});
export function slabFold(data){
 if(!data.length||data.length%9)throw new Error('Invalid Slab2 supplement.');
 const rows=[],faces=[],positions=new Float32Array(data.length/3);
 for(let i=0;i<data.length/9;i++){
  const depth=data[i*9+2];
  if(depth<0||depth<rows.at(-1)?.depth)throw new Error('Invalid Slab2 contour order.');
  if(depth!==rows.at(-1)?.depth)rows.push({depth,start:i,end:i,segments:[]});
  rows.at(-1).end=i+1;
  positions.set(slabPosition(data[i*9],data[i*9+1],depth),i*3);
 }
 // Use spherical horizontal separation, including across the date line.
 function distance2(i,j){
  const a=i*9,b=j*9;
  const dx=Math.sin((data[a]-data[b])*rad/2);
  const dy=Math.sin((data[a+1]-data[b+1])*rad/2);
  return 4*R*R*(dy*dy+dx*dx*Math.cos(data[a+1]*rad)*Math.cos(data[b+1]*rad));
 }
 for(const [k,row] of rows.entries()){
  for(let i=row.start;i+1<row.end;i++){
   const d=distance2(i,i+1);
   if(d>0&&d<=foldLimits.alongKm**2)row.segments.push(i,i+1);
  }
  const next=rows[k+1];
  row.offset=faces.length;
  if(!next||next.depth-row.depth>foldLimits.rowStepKm)continue;
  const limit=foldLimits.crossKm**2-(next.depth-row.depth)**2;
  // Walk the pair monotonically, choosing the shorter diagonal. Discard
  // faces spanning a break on either contour or a distant adjacent row.
  let a=row.start,b=next.start;
  while(a+1<row.end||b+1<next.end){
   const da=a+1<row.end?distance2(a+1,b):Infinity;
   const db=b+1<next.end?distance2(a,b+1):Infinity;
   const i=da<=db?a:b,edge=distance2(i,i+1);
   if(edge>0&&edge<=foldLimits.alongKm**2&&distance2(a,b)<=limit&&Math.min(da,db)<=limit){
    if(da<=db)faces.push(a,a+1,b);
    else faces.push(a,b+1,b);
   }
   if(da<=db)a++;else b++;
  }
 }
 const used=new Uint8Array(data.length/9),isolated=[];
 for(const i of faces)used[i]=1;
 for(let i=0;i<used.length;i++)if(!used[i])isolated.push(i);
 return {positions,rows,isolated,indices:new Uint32Array(faces)};
}
// The source uses continuous longitudes, including values above 180°.
export function slabGridPoint(region,event){
 const {width,height,longitudeStart,latitudeStart,step}=region;
 if(!Number.isFinite(event.lon)||!Number.isFinite(event.lat)||Math.abs(event.lon)>180||Math.abs(event.lat)>90)return null;
 const middle=longitudeStart+(width-1)*step/2;
 const lon=event.lon+360*Math.round((middle-event.lon)/360);
 const x=(lon-longitudeStart)/step,y=(event.lat-latitudeStart)/step;
 if(x< -1e-9||y< -1e-9||x>width-1+1e-9||y>height-1+1e-9)return null;
 const snap=v=>Math.abs(v-Math.round(v))<1e-9?Math.round(v):v;
 return {x:snap(x),y:snap(y)};
}

// Follow the same b-c diagonal as slabTriangles. On a grid line either
// adjacent cell may be valid. Never extend a surface past its mask.
export function compareSlabDepth(region,cells,event){
 const xy=slabGridPoint(region,event);
 if(!xy||!Number.isFinite(event.depth)||event.type!=='earthquake')return null;
 const {x,y}=xy,{width,height}=region;
 if(cells.length!==width*height*5)throw new Error('Unexpected Slab2 grid dimensions');
 const starts=v=>Number.isInteger(v)?[v,v-1]:[Math.floor(v)];
 for(const row of starts(y))for(const column of starts(x)){
  if(row<0||column<0||column+1>=width||row+1>=height)continue;
  const a=row*width+column,b=a+1,c=a+width,d=c+1;
  if([a,b,c,d].some(i=>{
   const z=cells[5*i],sd=cells[5*i+1];
   return !Number.isFinite(z+sd)||sd<0||Math.abs(z)+sd>R;
  }))continue;
  const u=x-column,v=y-row;
  const triangle=u+v<=1?[a,b,c]:[b,d,c];
  const weights=u+v<=1?[1-u-v,u,v]:[1-v,u+v-1,1-u];
  const interpolate=field=>triangle.reduce((sum,i,j)=>sum+weights[j]*cells[5*i+field],0);
  const depthKm=interpolate(0),sdKm=interpolate(1);
  const signedOffsetKm=event.depth-depthKm;
  return {row,column,probeColumn:Math.round(x),triangle,weights,depthKm,sdKm,
   upperKm:depthKm-sdKm,lowerKm:depthKm+sdKm,signedOffsetKm,
   withinEnvelope:Math.abs(signedOffsetKm)<=sdKm};
 }
 return null;
}
export function slabUncertaintyDepths(cells,sign){
 if(cells.length%5||![-1,1].includes(sign))throw new Error('Invalid slab uncertainty grid.');
 return Float32Array.from({length:cells.length/5},(_,i)=>{const depth=cells[i*5],uncertainty=cells[i*5+1],bound=depth+sign*uncertainty;return Number.isFinite(depth)&&Number.isFinite(uncertainty)&&uncertainty>=0&&Math.abs(bound)<=R?bound:NaN;});
}
export function slabPosition(lon,lat,depth,scale=1){
 if(![lon,lat,depth,scale].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(depth)>6371.0088||scale<=0)throw new Error('Invalid slab coordinates or depth scale.');
 const radius=Math.max(.04,1-depth*scale/R);return [radius*Math.cos(lat*rad)*Math.cos(lon*rad),radius*Math.sin(lat*rad),-radius*Math.cos(lat*rad)*Math.sin(lon*rad)];
}
// Only complete source cells form surfaces. Never connect across masked gaps.
export function slabTriangles(width,height,depths,stride=1){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||depths.length!==width*height||![1,2,4].includes(stride))throw new Error('Invalid slab grid.');
 const triangles=[];
 for(let y=0;y<height-1;y+=stride)for(let x=0;x<width-1;x+=stride){const xx=Math.min(width-1,x+stride),yy=Math.min(height-1,y+stride);let valid=true;for(let row=y;row<=yy&&valid;row++)for(let col=x;col<=xx;col++)if(!Number.isFinite(depths[row*width+col])){valid=false;break;}if(valid){const a=y*width+x,b=y*width+xx,c=yy*width+x,d=yy*width+xx;triangles.push(a,b,c,b,d,c);}}
 return new Uint32Array(triangles);
}

// Join the two bounds only along exposed cell edges. Interior edges cancel.
// The index order follows the south-to-north source rows so a moving section
// can hide the southern part without rebuilding the surface.
export function slabVolume(region,cells,scale=1,stride=1){
 const {width,height,longitudeStart,latitudeStart,step}=region;
 const upper=slabUncertaintyDepths(cells,-1),lower=slabUncertaintyDepths(cells,1);
 for(let i=0;i<upper.length;i++)if(!Number.isFinite(lower[i]))upper[i]=NaN;
 const faces=slabTriangles(width,height,upper,stride);
 const map=new Int32Array(upper.length).fill(-1),nodes=[];
 for(const i of faces)if(map[i]===-1){map[i]=nodes.length;nodes.push(i);}
 const count=nodes.length,positions=new Float32Array(count*6),depths=new Float32Array(count*2);
 for(let i=0;i<count;i++){
  const k=nodes[i],lon=longitudeStart+k%width*step,lat=latitudeStart+Math.floor(k/width)*step;
  for(const j of [i,i+count]){
   const depth=j===i?upper[k]:lower[k];
   positions.set(slabPosition(lon,lat,depth,scale),3*j);
   depths[j]=depth;
  }
 }
 const indices=new Uint32Array(faces.length*2),edges=new Map(),rows=[];
 // A numeric directed-edge key stays within the exact integer range of JS.
 function edge(a,b,row){
  if(!edges.delete(b*count+a))edges.set(a*count+b,row);
 }
 for(let i=0;i<faces.length;i+=6){
  const a=map[faces[i]],b=map[faces[i+1]],c=map[faces[i+2]],d=map[faces[i+4]];
  const y=Math.floor(faces[i]/width);
  if(rows.at(-1)?.y!==y)rows.push({y,start:2*i,segments:[],walls:[],south:[],cap:[]});
  const row=rows.at(-1);
  row.segments.push(a,b);
  row.cap.push(b,a,a+count,b,a+count,b+count);
  indices.set([a,b,c,b,d,c,c+count,b+count,a+count,c+count,d+count,b+count],i*2);
  edge(a,b,row);edge(b,d,row);edge(d,c,row);edge(c,a,row);
 }
 const sides=new Uint32Array(edges.size*6);
 let cursor=0;
 for(const [key,row] of edges){
  const a=Math.floor(key/count),b=key%count;
  // Put existing south-facing walls first so the cut can replace them
  // with the gold cap without drawing two coplanar faces.
  const face=nodes[b]>nodes[a]&&nodes[b]-nodes[a]<width?row.south:row.walls;
  face.push(b,a,a+count,b,a+count,b+count);
 }
 for(const row of rows){
  row.wallStart=cursor;
  sides.set(row.south,cursor);cursor+=row.south.length;
  row.cutWallStart=cursor;
  sides.set(row.walls,cursor);cursor+=row.walls.length;
  delete row.walls;delete row.south;
 }
 return {positions,depths,indices,sides,rows,nodes,count};
}
