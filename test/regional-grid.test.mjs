import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {regionAt,regionSample,decodeTile,packRegion,tileSize,regionalDetail} from '../public/regional-grid.js';

test('watch terrain resolves by projected detail while a phone sheet is open',()=>{
 assert.equal(regionalDetail(2.36,true,2000,7.42),1);
 assert.equal(regionalDetail(2.36,false,2000,7.42),0);
 assert.equal(regionalDetail(2.36,true,900,7.42),0);
 assert.equal(regionalDetail(4.2,true,6000,4.2),0);
 assert.equal(regionalDetail(1.48,false,1000,4.2),1);
 assert.ok(regionalDetail(3,true,2000,7.42)>0&&regionalDetail(3,true,2000,7.42)<1);
});

test('regional windows wrap longitude, clamp at poles and reuse six neighbors',()=>{
 const east=regionAt(-20,179.9),west=regionAt(-20,-179.9);
 assert.equal(east.ids.filter(id=>west.ids.includes(id)).length,6);
 assert.deepEqual(regionAt(0,180),regionAt(0,-180));
 for(const lat of [-90,90])for(const lon of [-180,179.5,180]){
   const r=regionAt(lat,lon);
   assert.equal(new Set(r.ids).size,9);
   assert.ok(r.ids.every(id=>id>=0&&id<288));
   assert.equal(r.south,lat===90?45:-90);
 }
});
test('tiles preserve south-to-north rows, byte order and topology',()=>{
 const tiles=Array.from({length:9},(_,id)=>Uint8Array.from([id,0,id,1,id,2,id,3]));
 const b=packRegion(tiles,2);
 assert.deepEqual([...b.slice(0,12)],[0,0,0,1,1,0,1,1,2,0,2,1]);
 assert.deepEqual([...b.slice(-12)],[6,2,6,3,7,2,7,3,8,2,8,3]);
 assert.throws(()=>packRegion(tiles.slice(1),2));
 assert.throws(()=>packRegion(tiles,3));
});
test('regional inspection reads the source cell at the antimeridian and rejects points outside the patch',()=>{
 const r=regionAt(0,179.9),bytes=new Uint8Array(tileSize**2*18);
 const offset=2*(900*2700+1800);
 new DataView(bytes.buffer).setUint16(offset,12000-7100,true);
 const sample=regionSample(r,bytes,0,-180);
 assert.equal(sample.elevationM,-7100);
 assert.ok(Math.abs(sample.lon-(-180+1/120))<1e-8);
 assert.ok(Math.abs(sample.lat-1/120)<1e-8);
 assert.deepEqual(sample,regionSample(r,bytes,0,180));
 assert.equal(regionSample(r,bytes,0,0),null);
 assert.equal(regionSample(r,bytes,65,-180),null);
 assert.ok(regionSample(regionAt(90,0),bytes,90,0).lat<90);
});
test('tile decoding rejects corrupt checksums, incomplete and oversized data',async()=>{
 const raw=Buffer.alloc(tileSize**2*2,37);
 const hash=createHash('sha256').update(raw).digest('hex');
 const response=b=>new Response(gzipSync(b));
 const tile=await decodeTile(response(raw),hash);
 assert.equal(tile.byteLength,raw.length);
 assert.equal(tile.at(-1),37);
 await assert.rejects(decodeTile(response(raw),'wrong'),/checksum/);
 await assert.rejects(decodeTile(response(raw.subarray(2)),hash),/Incomplete/);
 await assert.rejects(decodeTile(response(Buffer.alloc(raw.length+1)),hash),/Oversized/);
});
