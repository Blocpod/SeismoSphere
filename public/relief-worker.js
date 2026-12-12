import {BufferGeometry,BufferAttribute,Color} from './vendor/three.core.js';
import {buildPatch} from './relief-patch.js';

let tiles;
self.onmessage=({data})=>{
 const {plan,region,bytes,base,scale,seafloor,colors}=data;
 if(bytes)tiles=bytes;
 const {position,indices,uv,elevation}=buildPatch(plan,region,tiles,base,scale,seafloor);
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',new BufferAttribute(position,3));
 geometry.setIndex(new BufferAttribute(indices,1));
 geometry.computeVertexNormals();
 const normal=geometry.attributes.normal.array;
 const buffers={position,indices,uv,normal};
 if(colors){
  const sea=new Color(0x072443),shelf=new Color(0x64b9b5),land=new Color(0x49745c),snow=new Color(0xe8d9be);
  const tint=new Color(),color=buffers.color=new Float32Array(position.length);
  for(let i=0;i<elevation.length;i++){
   const z=elevation[i];
   if(z<0)tint.copy(sea).lerp(shelf,(1-Math.min(11000,-z)/11000)**2);
   else tint.copy(land).lerp(snow,Math.min(1,z/6000));
   tint.toArray(color,3*i);
  }
 }
 self.postMessage({plan,buffers},Object.values(buffers).map(array=>array.buffer));
};
