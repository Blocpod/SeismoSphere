import {createHash} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';

// These optional maps must never prevent startup with the base textures.
const maps=[
 ['nightmap','9894e83a585a22c1c425e7ca4f987a9ba625bf08ecee45d3c9dcacae3c2ad5f7'],
 ['clouds','c792eca228989d36ebb45d3ea6ff1198be5e21a25d70d2fbcb2124ffd14ba7f5']
];
const digest=data=>createHash('sha256').update(data).digest('hex');
for(const [key,hash] of maps){
 const file='public/assets/earth-'+key+'-8k.jpg';
 try{
  if(await readFile(file).then(data=>digest(data)===hash,()=>false))continue;
  const res=await fetch('https://www.solarsystemscope.com/textures/download/8k_earth_'+key+'.jpg',{signal:AbortSignal.timeout(25000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  const data=Buffer.from(await res.arrayBuffer());
  if(digest(data)!==hash)throw Error('Unexpected imagery checksum');
  await mkdir('public/assets',{recursive:true});
  const part=file+'.'+process.pid+'.part';
  await writeFile(part,data);
  await rename(part,file);
  console.log('Saved '+file);
 }catch(error){console.warn('Using standard '+key+' imagery.',error.message);}
}
