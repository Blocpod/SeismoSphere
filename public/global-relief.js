import {BufferGeometry,BufferAttribute,Color} from './vendor/three.core.js';
import {reliefRadius} from './relief-grid.js';

// Use the same triangle order as SphereGeometry so a regional patch can
// replace whole rows. Typed buffers avoid large temporary arrays of numbers.
export function globalMesh(grid,width,scale,seafloor,colors){
 const height=width/2,stride=width+1,count=stride*(height+1);
 const position=new Float32Array(3*count),uv=new Float32Array(2*count);
 const indices=new Uint32Array(6*width*(height-1));
 const color=colors?new Float32Array(3*count):null;
 const sea=new Color(0x072443),shelf=new Color(0x64b9b5),land=new Color(0x49745c),snow=new Color(0xe8d9be),tint=new Color();
 const cos=new Float64Array(stride),sin=new Float64Array(stride);
 for(let x=0;x<width;x++){
  const a=x/width*2*Math.PI;
  cos[x]=-Math.cos(a);sin[x]=Math.sin(a);
 }
 cos[width]=-1;
 for(let y=0,k=0;y<=height;y++){
  const v=y/height,lat=90-180*v,pole=y===0||y===height;
  const horizontal=pole?0:Math.sin(v*Math.PI),vertical=Math.cos(v*Math.PI);
  const shift=pole?(y===0?.5:-.5)/width:0;
  for(let x=0;x<=width;x++){
   const i=y*stride+x,u=x/width;
   const z=grid.heightAt(lat,360*u-180),r=reliefRadius(z,scale,seafloor);
   position[i*3]=horizontal*r*cos[x];position[i*3+1]=vertical*r;position[i*3+2]=horizontal*r*sin[x];
   uv[i*2]=u+shift;uv[i*2+1]=1-v;
   if(color){
    if(z<0)tint.copy(sea).lerp(shelf,(1-Math.min(11000,-z)/11000)**2);
    else tint.copy(land).lerp(snow,Math.min(1,z/6000));
    tint.toArray(color,3*i);
   }
   if(x===width||y===height)continue;
   if(y>0){indices[k++]=i+1;indices[k++]=i;indices[k++]=i+stride+1;}
   if(y<height-1){indices[k++]=i;indices[k++]=i+stride;indices[k++]=i+stride+1;}
  }
 }
 const g=new BufferGeometry();
 g.setIndex(new BufferAttribute(indices,1));
 g.setAttribute('position',new BufferAttribute(position,3));
 g.computeVertexNormals();
 const normal=g.attributes.normal.array;
 for(let y=0;y<=height;y++){
  const a=3*y*stride,b=a+3*width;
  if(y===0||y===height){
   for(let i=a;i<=b;i+=3){
    normal[i]=normal[i+2]=0;
    normal[i+1]=y===0?1:-1;
   }
   continue;
  }
  for(let j=0;j<3;j++)normal[a+j]=normal[b+j]=(normal[a+j]+normal[b+j])/2;
 }
 return {indices,position,normal,uv,...(color?{color}:{})};
}
