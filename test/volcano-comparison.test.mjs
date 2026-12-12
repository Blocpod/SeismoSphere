import test from 'node:test';
import assert from 'node:assert/strict';
import {volcanoReports,elevated} from '../public/volcano-comparison.js';
import {terrainPlan} from '../public/terrain-profile.js';

const now=Date.UTC(2026,11,12),day=86400000,live={live:true};
const iso=days=>new Date(now-days*day).toISOString();
const base={lat:19,lon:-155,name:'Test',number:332010};
function layer(...displayed){
 return {eligible:()=>true,group:{visible:true},displayed,pulses:{enabled:true},
   data:{available:true,checkedAt:now,publication:{publishedAt:iso(2)},provenance:{retrievedAt:iso(20)}}};
}
function setup(){
 return {
   volcanoActivity:layer({...base,id:'a',alertLevel:'WATCH',aviationColor:'GREEN'}),
   weeklyVolcanoes:layer({...base,id:'w',name:'Different spelling',number:'332010',lat:19.1,publishedAt:iso(1)}),
   nasaVolcanoes:layer({...base,id:'n',date:now-day}),
   volcanoes:layer({...base,id:'r'})
 };
}
const items=e=>volcanoReports(e,live,now).sites[0].items;
test('joins only by supplied GVP number and preserves coordinates, independent alert scales and catalog provenance',()=>{
 const e=setup(),rows=items(e);
 assert.deepEqual(rows.map(i=>i.kind),['status','weekly','nasa']);
 assert.ok(rows.every(i=>i.pulse));
 assert.equal(rows[0].label,'Ground WATCH · Aviation GREEN');
 assert.ok(elevated({alertLevel:'NORMAL',aviationColor:'YELLOW'}));
 assert.equal(rows[1].center.lat,19.1);
 assert.equal(volcanoReports(e,live,now,'GVP:332010').sites[0].items.at(-1).warning,'Static reference');
 for(const i of rows){i.row.number=null;i.row.id='same';}
 assert.equal(volcanoReports(e,live,now).sites.length,3);
});
test('a new feed check cannot renew an older publication or point',()=>{
 const e=setup();
 e.weeklyVolcanoes.data.publication.publishedAt=iso(10);
 e.nasaVolcanoes.displayed[0].date=now-10*day;
 let rows=items(e);
 assert.deepEqual(rows.map(i=>i.pulse),[true,false,false]);
 assert.equal(rows[1].warning,'Older report');
 assert.equal(rows[2].warning,'Older point');
 delete e.weeklyVolcanoes.data.publication;
 rows=items(e);
 assert.equal(rows[1].warning,'Incomplete dates');
 assert.equal(rows[1].marked,false);
 assert.equal(rows[1].pulse,false);
});
test('replay rejects future receipts, invalid positions, hidden layers and future reports',()=>{
 const e=setup();
 assert.deepEqual(volcanoReports(e,{live:false,asOf:now-1},now).sites,[]);
 assert.deepEqual(volcanoReports(e,{future:true},now).sites,[]);
 assert.ok(volcanoReports(e,{live:false,asOf:now},now).sites[0].items.every(i=>!i.pulse));
 e.volcanoActivity.group.visible=false;
 e.weeklyVolcanoes.displayed[0].publishedAt=iso(-1);
 e.nasaVolcanoes.displayed[0].date=now+1;
 assert.deepEqual(volcanoReports(e,live,now).sites,[]);
 e.volcanoActivity.group.visible=true;e.volcanoActivity.displayed[0].lat=91;
 assert.deepEqual(volcanoReports(e,live,now).sites,[]);
});
test('source failures, stale checks and motion preferences suppress movement',()=>{
 const e=setup();
 for(const mode of ['reduced','scientific'])assert.ok(items({...e,[mode]:true}).every(i=>!i.pulse));
 e.volcanoActivity.data.checkedAt=now-1800001;
 e.nasaVolcanoes.lastError='Offline';
 e.weeklyVolcanoes.pulses.enabled=false;
 const rows=items(e);
 assert.ok(rows.every(i=>!i.pulse));
 assert.equal(rows[0].kind,'weekly');
 assert.equal(rows.find(i=>i.kind==='status').warning,'Stale check');
 assert.equal(rows.find(i=>i.kind==='nasa').warning,'Check failed');
});
test('volcano terrain samples across the dateline with the report at the mesh center',()=>{
 const p=terrainPlan({...base,lon:180,blockWidth:104,interpolate:true},104);
 assert.ok(p.interpolate);
 assert.ok(p.tiles.size>=2);
 assert.deepEqual(p.frame.location(0,0),{lat:19,lon:180});
});
