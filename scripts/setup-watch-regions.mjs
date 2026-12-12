import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const source='https://raw.githubusercontent.com/obspy/obspy/1.5.1/obspy/geodetics/data/';
const hashes={
 names:'4b827d5f66bf47256fed52bd0bbf265751d0e34e3356477d2bbda1fcca980ce7',
 nesect:'201316b895c2da2e373dce1f5e20e0bd0df6ce730cf40ad2f607c5f34b5f4728',
 nwsect:'dcbca0ae4fe2c020d6e9ce5406b40466271e79dcc8785acf285e7fd6046ad29d',
 quadsidx:'3e3a7553780c2233f11c2ebef014393a7bd32617a353de4e7f1214dd2f68e9e0',
 sesect:'831256e2c4c2fd5543816a62a7d68840987200bd13bf8633b6ae628fecd739d8',
 swsect:'f041077c0ea68add8d9d67ace0b3548bf969650c4efdd2ad4dfabb528d28b4bf'
};
async function table(name){
 const file=name+'.asc';
 let bytes=await readFile('data/model-runtime/Lib/site-packages/obspy/geodetics/data/'+file).catch(()=>null);
 const valid=()=>bytes&&createHash('sha256').update(bytes).digest('hex')===hashes[name];
 if(!valid()){
  const res=await fetch(source+file,{signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error(file+' HTTP '+res.status);
  bytes=Buffer.from(await res.arrayBuffer());
 }
 if(!valid())throw Error('Checksum mismatch for '+file);
 return bytes.toString().trim();
}
const [labels,index,...sectors]=await Promise.all(['names','quadsidx','nesect','nwsect','sesect','swsect'].map(table));
const names=labels.split(/\r?\n/).map(s=>s.trim());
const sizes=index.split(/\s+/).map(Number);
const bands=sectors.flatMap((sector,i)=>{
 const values=sector.split(/\s+/).map(Number);
 let start=0;
 return sizes.slice(91*i,91*(i+1)).map(n=>{
  const band=values.slice(start,start+2*n);
  start+=2*n;
  return band;
 });
});
await mkdir('public/assets',{recursive:true});
await writeFile('public/assets/watch-regions.json',JSON.stringify({source,names,bands}));
console.log('Prepared Flinn–Engdahl region labels for watch centers.');
