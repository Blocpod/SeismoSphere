// Decode only the pinned NOAA 60″ GeoTIFF. Its floating-point predictor
// differences the four byte planes together, restarting at each tile row.
import {createHash} from 'node:crypto';
import {mkdir,readFile,rename,stat,writeFile} from 'node:fs/promises';
import {gzipSync,inflateSync} from 'node:zlib';
import {regionalSource as url,sourceHash as sha256,tileSize as size,verifyRegionManifest} from '../public/regional-grid.js';

const digest=b=>createHash('sha256').update(b).digest('hex');
const source='data/geology/relief-source',file=source+'/etopo-60s.tif',output='public/assets/regional-60s';
await mkdir(source,{recursive:true});
await mkdir(output,{recursive:true});
let bytes;
try{bytes=await readFile(file);}catch(error){
 if(error.code!=='ENOENT')throw error;
 const res=await fetch(url,{signal:AbortSignal.timeout(300000)});
 if(!res.ok)throw new Error('NOAA GeoTIFF HTTP '+res.status);
 bytes=Buffer.alloc(465969062);
 let offset=0;
 for await(const chunk of res.body){bytes.set(chunk,offset);offset+=chunk.length;}
 if(offset!==bytes.length||digest(bytes)!==sha256)throw new Error('NOAA GeoTIFF checksum mismatch');
 await writeFile(file+'.part',bytes);
 await rename(file+'.part',file);
}
if(digest(bytes)!==sha256)throw new Error('Regional ETOPO source checksum mismatch');
const width=21600,height=10800;
const grid=new Int16Array(width*height);
const pixel=new Float32Array(1),bits=new Uint32Array(pixel.buffer);
for(let tile=0;tile<3655;tile++){
 const start=bytes.readUInt32LE(14898+tile*4),length=bytes.readUInt32LE(278+tile*4);
 const buffer=inflateSync(bytes.subarray(start,start+length),{maxOutputLength:262144});
 if(buffer.length!==262144)throw new Error('Incomplete TIFF tile');
 const x0=tile%85*256,y0=Math.floor(tile/85)*256;
 for(let y=0;y<256&&y0+y<height;y++){
   const base=y*1024,row=(height-1-y0-y)*width+x0;
   for(let i=base+1;i<base+1024;i++)buffer[i]+=buffer[i-1];
   for(let x=0;x<256&&x0+x<width;x++){
     const i=base+x;
     bits[0]=buffer[i]<<24|buffer[i+256]<<16|buffer[i+512]<<8|buffer[i+768];
     const metres=pixel[0];
     if(!(metres>=-12000&&metres<=10000))throw new Error('Invalid ETOPO cell');
     grid[row+x]=Math.round(metres);
   }
 }
}
bytes=null;
const coarse=await readFile('public/assets/relief.bin');
for(let y=0;y<1200;y++)for(let x=0;x<2400;x++){
 if(grid[(y*9+4)*width+x*9+4]!==coarse.readInt16LE((y*2400+x)*2))throw new Error('Regional and global ETOPO grids disagree');
}
const hashes=[];
// Retain the whole Earth at 6′ for the optional dense mesh. Average each
// 6 × 6 block of metre-rounded source cells before reducing resolution.
const globalGrid=Buffer.alloc(3600*1800*2);
for(let y=0;y<height;y+=6)for(let x=0;x<width;x+=6){
 let sum=0;
 for(let dy=0;dy<6;dy++){
  const start=(y+dy)*width+x;
  for(let dx=0;dx<6;dx++)sum+=grid[start+dx];
 }
 globalGrid.writeInt16LE(Math.round(sum/36),2*(y/6*3600+x/6));
}
await writeFile(output+'/global.bin.tmp',globalGrid);
await rename(output+'/global.bin.tmp',output+'/global.bin');
console.log('6′ global relief SHA-256',digest(globalGrid));
const packed=Buffer.alloc(size*size*2);
for(let ty=0;ty<height/size;ty++)for(let tx=0;tx<width/size;tx++){
 for(let y=0;y<size;y++){
   const start=(ty*size+y)*width+tx*size;
   for(let x=0;x<size;x++)packed.writeUInt16LE(grid[start+x]+12000,2*(y*size+x));
 }
 const id=hashes.length,name=output+'/'+id+'.gz';
 hashes.push(digest(packed));
 await writeFile(name+'.tmp',gzipSync(packed,{level:4}));
 await rename(name+'.tmp',name);
}
const manifest={source:url,sha256,receivedAt:(await stat(file)).mtime.toISOString(),
 size,arcSeconds:60,encoding:'uint16 little-endian, metres + 12000, south to north, west to east',hashes};
await verifyRegionManifest(manifest);
const manifestPath=output+'/manifest.json',serialized=JSON.stringify(manifest);
const previous=await readFile(manifestPath,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
if(previous!==serialized){
 await writeFile(manifestPath+'.tmp',serialized);
 await rename(manifestPath+'.tmp',manifestPath);
}
console.log('Verified all 2,880,000 shared cells. Prepared '+hashes.length+' regional ETOPO tiles.');
