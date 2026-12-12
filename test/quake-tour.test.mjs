import test from 'node:test';
import assert from 'node:assert/strict';
import {earthquakeStops} from '../public/quake-tour.js';

const quake=(id,lon,mag,time,depth=20)=>({id,type:'earthquake',lat:0,lon,mag,time,depth});
test('tour uses distinct observed quakes and respects cutoff, types and depth',()=>{
 const rows=[quake('first',170,6,1),quake('shallow',168,5,2),
  quake('deep',166,4,3,601),quake('new',165,3,4),
  quake('future',11,8,5),{...quake('mine',12,7,4),type:'explosion'},quake('invalid',null,9,2)];
 const stops=earthquakeStops(rows,4);
 assert.deepEqual(stops.map(s=>[s.event.id,s.reason]),[['first','Strongest'],['deep','Deepest'],['new','Newest']]);
 assert.deepEqual(earthquakeStops(rows,0),[]);
 assert.equal(earthquakeStops([rows[2]],4).length,1);
 assert.equal(rows[1].id,'shallow');
});
test('additional regions respect great-circle spacing across the date line and a six-stop limit',()=>{
 const rows=[quake('peak',179,8,8,510),quake('near',-179,7,5),
  ...[120,110,90,60,0,-90,-120].map((lon,i)=>quake(i,lon,6-i*.3,i))];
 const stops=earthquakeStops(rows,8);
 assert.deepEqual(stops.map(s=>s.event.id),['peak',0,1,2,3,4]);
 assert.deepEqual(stops,earthquakeStops(rows.reverse(),8));
});
