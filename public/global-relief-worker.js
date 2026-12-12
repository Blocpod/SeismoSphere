import {denseGrid,reliefGrid} from './relief-grid.js';
import {checksum,regionalManifest} from './regional-grid.js';
import {globalMesh} from './global-relief.js';

let grid;
async function load(){
 const manifest=await regionalManifest();
 const response=await fetch('/assets/regional-60s/global.bin');
 if(!response.ok)throw new Error('Missing global detail');
 const bytes=await response.arrayBuffer();
 if(await checksum(bytes)!==denseGrid.sha256)throw new Error('Global detail checksum mismatch');
 return {data:reliefGrid(bytes,denseGrid),receivedAt:manifest.receivedAt};
}
self.onmessage=async({data:{key,width,scale,seafloor,colors}})=>{
 try{
  grid??=load();
  const {data,receivedAt}=await grid;
  const buffers=globalMesh(data,width,scale,seafloor,colors);
  self.postMessage({key,width,receivedAt,buffers},Object.values(buffers).map(a=>a.buffer));
 }catch{self.postMessage({error:true});}
};
