export const tileSize=900,span=15;
// A phone may need a higher orbit to fit a target above its bottom sheet.
// Use the rendered sampling density for watch inspections. Never request
// extra detail at the whole-Earth framing or during ordinary global browsing.
export function regionalDetail(distance,watch,focalPixels,overview){
 const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
 const local=smooth((2.15-distance)/.65);
 if(!watch||distance>=overview)return local;
 const density=focalPixels/Math.max(.1,distance-1);
 const zoom=smooth((overview-distance)/Math.max(.1,overview-1)*2);
 return Math.max(local,smooth((density-720)/650)*zoom);
}
export const sourceHash='9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e';
export const tileListHash='72a3b9ae154c21a97567390496e0f93efb9727b105e9333bb320015c6c2c1c41';
export const regionalSource='https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif';
const base='/assets/regional-60s/';
export async function regionalManifest(signal){
 const res=await fetch(base+'manifest.json',{signal});
 if(!res.ok)throw new Error('Regional data unavailable');
 return verifyRegionManifest(await res.json());
}
export async function loadTiles(ids,manifest,cache,signal){
 const missing=ids.filter(id=>!cache.has(id));
 async function worker(){
   while(missing.length){
     const id=missing.shift();
     const tile=await decodeTile(await fetch(base+id+'.gz',{signal}),manifest.hashes[id]);
     signal.throwIfAborted();
     cache.set(id,tile);
   }
 }
 await Promise.all([worker(),worker()]);
 signal.throwIfAborted();
}
const wrap=x=>(x%24+24)%24;

// A 3 × 3 window keeps adjacent samples contiguous across the date line.
export function regionAt(lat,lon){
 const x=wrap(Math.floor((lon+180)/span)),y=Math.max(1,Math.min(10,Math.floor((lat+90)/span)));
 const ids=Array.from({length:9},(_,i)=>(y-1+Math.floor(i/3))*24+wrap(x-1+i%3));
 return {key:y*24+x,west:(x-1)*span-180,south:(y-1)*span-90,ids};
}
export function packRegion(tiles,size=tileSize){
 const stride=size*2,bytes=new Uint8Array(9*size*stride);
 if(tiles.length!==9||tiles.some(t=>t.length!==size*stride))throw new Error('Invalid regional tiles');
 for(let i=0;i<9;i++){
   const offset=(Math.floor(i/3)*3*size+i%3)*stride;
   for(let y=0;y<size;y++)bytes.set(tiles[i].subarray(y*stride,(y+1)*stride),offset+y*3*stride);
 }
 return bytes;
}
export function regionSample(region,bytes,lat,lon){
 const x=Math.floor(((lon-region.west+360)%360)*60);
 const y=Math.min(10799,Math.floor((lat+90)*60))-(region.south+90)*60;
 const width=tileSize*3;
 if(!(x>=0&&x<width&&y>=0&&y<width))return null;
 const index=2*(y*width+x);
 return {lat:region.south+(y+.5)/60,lon:(region.west+(x+.5)/60+540)%360-180,
   elevationM:bytes[index]+256*bytes[index+1]-12000};
}

export async function checksum(bytes){
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function verifyRegionManifest(m){
 if(m.sha256!==sourceHash||m.source!==regionalSource||m.size!==tileSize||m.arcSeconds!==60||
    !Number.isFinite(Date.parse(m.receivedAt))||!Array.isArray(m.hashes)||m.hashes.length!==288||
    m.hashes.some(h=>typeof h!=='string'||!/^[0-9a-f]{64}$/.test(h))||
    await checksum(new TextEncoder().encode(m.hashes.join('')))!==tileListHash)throw new Error('Invalid regional manifest');
 return m;
}
export async function decodeTile(response,hash){
 if(!response.ok)throw new Error('Missing regional tile');
 const reader=response.body.pipeThrough(new DecompressionStream('gzip')).getReader();
 const bytes=new Uint8Array(tileSize*tileSize*2);
 let n=0;
 try{
   for(;;){
     const {done,value}=await reader.read();
     if(done)break;
     if(n+value.length>bytes.length)throw new Error('Oversized regional tile');
     bytes.set(value,n);n+=value.length;
   }
 }finally{await reader.cancel();}
 if(n!==bytes.length)throw new Error('Incomplete regional tile');
 if(await checksum(bytes)!==hash)throw new Error('Regional tile checksum mismatch');
 return bytes;
}
