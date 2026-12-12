import {RELIEF_RADIUS_M} from './relief-grid.js';

// The patch replaces whole cells of the original indexed SphereGeometry.
// Keep longitude continuous across the date line. The map wraps in the GPU.
export function patchPlan(lat,lon,width){
 const step=360/width,half=Math.round(width*14/1024),snap=Math.round(width/256);
 const x=Math.round((lon+180)/step/snap)*snap%width;
 const y=Math.round((90-lat)/step/snap)*snap;
 // Leave the pole fans intact. Their UVs do not follow the rectangular grid.
 const top=Math.max(1,Math.min(width/2-1-2*half,y-half));
 const left=x-half,side=half*2,sub=width===512?24:Math.round(21600/width);
 return {key:[width,x,top].join('/'),width,left,top,side,sub,west:left*step-180,north:90-top*step,
   span:side*step,segments:side*sub,spacing:step/sub};
}

export function tileHeight(bytes,x,y){
 const col=Math.floor(x),row=Math.floor(y),u=x-col,v=y-row,i=2*(row*2700+col);
 const a=bytes[i]+256*bytes[i+1],b=bytes[i+2]+256*bytes[i+3];
 const c=bytes[i+5400]+256*bytes[i+5401],d=bytes[i+5402]+256*bytes[i+5403];
 return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v-12000;
}

// The first latitude strip has one triangle per cell, later strips have two.
export function patchRows({left,top,side,width}){
 const rows=[];
 for(let j=top;j<top+side;j++){
  let col=(left+width)%width;
  for(let remaining=side;remaining>0;){
   const count=Math.min(remaining,width-col);
   rows.push({start:((j*width+col)*6-3*width),count:count*6});
   remaining-=count;col=0;
  }
 }
 return rows;
}

export function coarsePatch(plan,positions){
 const {width,left,top,side}=plan,base=new Float32Array((side+1)**2*3);
 for(let j=0;j<=side;j++)for(let i=0;i<=side;i++){
  const a=((top+j)*(width+1)+(left+i+width)%width)*3;
  base.set(positions.subarray(a,a+3),(j*(side+1)+i)*3);
 }
 return base;
}

export function buildPatch(plan,region,bytes,base,scale,seafloor){
 const {width,left,top,side,segments:n,sub,west,north,spacing}=plan;
 const stride=n+1,count=stride**2,position=new Float32Array(count*3),uv=new Float32Array(count*2);
 const elevation=new Float32Array(count),indices=new Uint32Array(n*n*6);
 const rad=Math.PI/180,cos=new Float64Array(stride),sin=new Float64Array(stride);
 const offset=((west-region.west+360)%360)*60-.5;
 for(let i=0;i<=n;i++){
  const lon=(west+i*spacing)*rad;
  cos[i]=Math.cos(lon);sin[i]=-Math.sin(lon);
 }
 for(let j=0,k=0;j<=n;j++){
  const lat=north-j*spacing,y=(lat-region.south)*60-.5;
  const cy=Math.cos(lat*rad),sy=Math.sin(lat*rad);
  for(let i=0;i<=n;i++){
   const p=j*stride+i;
   const tx=offset+i*spacing*60;
   const z=tileHeight(bytes,Math.max(0,Math.min(2698.999999,tx)),Math.max(0,Math.min(2698.999999,y)));
   const r=1+(seafloor?z:Math.max(z,0))*scale/RELIEF_RADIUS_M;
   const t=Math.min(1,Math.min(i,j,n-i,n-j)/(n*.14));
   const mix=t*t*(3-2*t);
   const a=p*3;
   position[a]=cy*cos[i]*r;position[a+1]=sy*r;position[a+2]=cy*sin[i]*r;
   if(mix<1){
    // Match the coarse triangle in Cartesian space, including chord sag.
    const u=i/sub,v=j/sub,col=Math.min(side-1,Math.floor(u)),row=Math.min(side-1,Math.floor(v));
    const fx=u-col,fy=v-row;
    const tl=(row*(side+1)+col)*3,br=tl+3*(side+2);
    const other=tl+(fx>fy?3:3*(side+1));
    for(let d=0;d<3;d++){
     const coarse=base[tl+d]*(1-Math.max(fx,fy))+base[br+d]*Math.min(fx,fy)+base[other+d]*Math.abs(fx-fy);
     position[a+d]=coarse*(1-mix)+position[a+d]*mix;
    }
   }
   elevation[p]=z;
   uv[2*p]=(left+i/sub)/width;uv[2*p+1]=1-(top+j/sub)*2/width;
   if(i<n&&j<n){
    indices[k++]=p+1;indices[k++]=p;indices[k++]=p+stride+1;
    indices[k++]=p;indices[k++]=p+stride;indices[k++]=p+stride+1;
   }
  }
 }
 return {position,uv,elevation,indices};
}

// Sample the displayed triangle for point markers and label anchors.
export function patchHeight(plan,positions,lat,lon){
 const x=((lon-plan.west+360)%360)/plan.spacing,y=(plan.north-lat)/plan.spacing,n=plan.segments;
 const rows=plan.rows??n;
 if(x>=n||y<0||y>rows||(!plan.rows&&y===rows))return null;
 const col=Math.floor(x),row=Math.min(rows-1,Math.floor(y)),fx=x-col,fy=y-row;
 const tl=(row*(n+1)+col)*3,br=tl+3*(n+2),other=tl+(fx>fy?3:3*(n+1));
 let lengthSq=0;
 for(let d=0;d<3;d++){
  const value=positions[tl+d]*(1-Math.max(fx,fy))+positions[br+d]*Math.min(fx,fy)+positions[other+d]*Math.abs(fx-fy);
  lengthSq+=value*value;
 }
 return (Math.sqrt(lengthSq)-1)*RELIEF_RADIUS_M;
}
