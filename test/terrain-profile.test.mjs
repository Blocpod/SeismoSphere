import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainFrame,terrainPlan,terrainObservations,fillTerrain,volcanoTerrainCenter,previewTerrain,terrainFloor,terrainHeight,terrainSequence,terrainCutRow} from '../public/terrain-profile.js';
import {tileSize} from '../public/regional-grid.js';

const quake={id:'center',lat:0,lon:0,depth:3,type:'earthquake',time:100};

test('cut to quake keeps the selected origin immediately behind the exposed face',()=>{
 const plan={steps:180,spacing:104/180};
 for(const z of [-52,-37.32,-.005,0,1,49.56,52]){
   const row=terrainCutRow(plan,z),face=(row-90)*plan.spacing;
   assert.ok(row>=1&&row<=180&&face>=z-1e-7&&face-z<=plan.spacing+1e-7);
 }
});

test('a section that removes the replay event retains the cutoff even before its first event',()=>{
 const points=[80,20,50,5].map(time=>({row:{time}}));
 for(const time of [5,20,30,80,90]){
   const {frames,order}=terrainSequence(points,3,time);
   const cursor=frames.find(f=>f.time===time);
   assert.deepEqual(order.slice(0,cursor.end).map(i=>points[i].row.time),[20,50,80].filter(t=>t<=time));
   assert.equal(cursor.end-cursor.start,Number([20,50,80].includes(time)));
 }
});

test('volcano cutaway fits every eligible origin, including a deep quake across the date line',()=>{
 const center={lat:0,lon:179.9,volcano:true};
 const plan={frame:terrainFrame(center),width:104};
 const rows=[{...quake,depth:601,lon:-179.95},{...quake,depth:681,lon:178},{...quake,depth:700,time:101,lon:179.9}];
 const nearby=terrainObservations(plan,center,rows,100);
 assert.equal(nearby.length,1);
 assert.equal(terrainFloor(104,center,nearby,-2000),601+104*.09);
 assert.equal(terrainFloor(320,center,[],-9000),98);
 assert.equal(terrainFloor(320,quake,nearby,-100),320*.22);
 assert.equal(terrainFloor(320,quake,nearby,-100,100),100+320*.09);
});

test('epicenters follow the two rendered triangles, including the outer edge',()=>{
 const plan={steps:1,stride:2,spacing:2},heights=[100,0,0,-200];
 assert.equal(terrainHeight(plan,heights,{x:0,z:0}),0);
 assert.equal(terrainHeight(plan,heights,{x:-.5,z:-.5}),50);
 assert.equal(terrainHeight(plan,heights,{x:.5,z:.5}),-100);
 assert.equal(terrainHeight(plan,heights,{x:1,z:1}),-200);
});

test('the overview and the terrain viewer share the epicenter cut across the date line',()=>{
 const event={...quake,lat:-23.8559,lon:179.3795,depth:601.711};
 const full=terrainPlan(event);
 const grid={heightAt:(lat,lon)=>lat*100+lon};
 const {heights,frame,width,steps,stride,spacing,bottom}=previewTerrain(event,grid);
 assert.equal(width,full.width);
 assert.ok(bottom>event.depth);
 const mid=steps/2;
 for(const [col,row] of [[mid,mid],[steps,mid],[0,0],[steps,0]]){
   const p=full.frame.location((col-mid)*spacing,(row-mid)*spacing);
   assert.equal(heights[row*stride+col],Math.fround(grid.heightAt(p.lat,p.lon)));
   if(col===steps)assert.ok(p.lon<0);
   assert.ok(Math.abs(frame.project(p).z-(row-mid)*spacing)<1e-6);
 }
});

test('terrain coordinates preserve direction, distance and the date line',()=>{
  const frame=terrainFrame({lat:0,lon:179.9});
  assert.ok(frame.location(30,0).lon<0);
  assert.ok(frame.location(0,-30).lat>0);
  for(const lat of [-90,-56,0,85,90]){
    const local=terrainFrame({lat,lon:-179.95});
    for(const [x,z] of [[-20,5],[700,-700],[0,0]]){
      const point=local.project(local.location(x,z));
      assert.ok(Math.hypot(point.x-x,point.z-z)<1e-7);
    }
  }
  assert.equal(terrainFrame(quake).project({lat:0,lon:180}),null);
});

test('a tile corner maps to the expected ETOPO cell and decodes signed relief',()=>{
  const plan=terrainPlan(quake,4);
  assert.equal(plan.width,320);
  assert.deepEqual([...plan.tiles.keys()].sort((a,b)=>a-b),[131,132,155,156]);
  assert.deepEqual(plan.tiles.get(156).slice(-6,-4),[12,0]);
  const heights=new Int16Array(25),data=new Uint8Array(tileSize**2*2);
  new DataView(data.buffer).setUint16(0,12000-3014,true);
  fillTerrain(heights,plan.tiles.get(156),data);
  assert.equal(heights[12],-3014);
  fillTerrain(heights,[1,2],new Uint8Array([0,0,46,50]));
  assert.equal(heights[1],846);
});

test('deep polar footprints sample each vertex once within valid tile bounds',()=>{
  const plan=terrainPlan({...quake,lat:90,lon:180,depth:602},24);
  assert.equal(plan.width,1400);
  const seen=new Set();
  for(const [id,cells] of plan.tiles){
    assert.ok(id>=0&&id<288);
    for(let i=0;i<cells.length;i+=2){
      seen.add(cells[i]);
      assert.ok(cells[i+1]>=0&&cells[i+1]<tileSize**2*2&&cells[i+1]%2===0);
    }
  }
  assert.equal(seen.size,plan.stride**2);
});

test('nearby earthquakes respect the catalog cutoff, selected event and footprint',()=>{
  const catalog=[quake,{id:'near',lat:1,depth:-1},{id:'later',time:101},
    {id:'far',lon:2},{id:'other',type:'explosion'},{id:'unknown',time:null},
    {id:'missing',depth:null}].map(row=>({...quake,...row}));
  const results=terrainObservations(terrainPlan(quake,4),quake,catalog,100);
  assert.deepEqual(results.map(p=>p.row.id),['near']);
  assert.ok(results[0].z<0);
});

test('volcano terrain uses source coordinates without inventing quake measurements or excluding a shared ID',()=>{
  const t=Date.UTC(2026,5,17);
  const row={id:quake.id,name:'Reference',lat:0,lon:0,elevationM:800};
  const data={provenance:{retrievedAt:new Date(t).toISOString(),version:'5.4.0'}};
  const center=volcanoTerrainCenter('reference',row,data,t);
  assert.match(center.summary,/Catalog only/);
  assert.equal(center.depth,undefined);
  assert.equal(center.mag,undefined);
  const plan=terrainPlan(center,4);
  assert.equal(plan.width,320);
  assert.equal(terrainObservations(plan,center,[quake],t).length,1);
  assert.equal(volcanoTerrainCenter('reference',row,data,t-1),null);
  assert.equal(volcanoTerrainCenter('reference',{...row,lon:null},data,t),null);
});

test('terrain separates ground and aviation levels and flags old or failed observations',()=>{
  const t=Date.UTC(2026,5,17);
  const row={lat:1,lon:2,alertLevel:'WATCH',aviationColor:'ORANGE'};
  const data={available:true,checkedAt:t};
  assert.equal(volcanoTerrainCenter('status',row,data,t-1),null);
  assert.equal(volcanoTerrainCenter('status',row,{...data,available:false},t),null);
  assert.match(volcanoTerrainCenter('status',row,data,t).summary,/Ground WATCH · Aviation ORANGE/);
  assert.match(volcanoTerrainCenter('status',row,data,t+31*60000).summary,/Stale check/);
  assert.match(volcanoTerrainCenter('status',row,data,t,true).summary,/Check failed/);
});

test('weekly volcano terrain screens both publication dates independently of successful polls',()=>{
  const t=Date.UTC(2026,5,17),date=offset=>new Date(t+offset).toISOString();
  const report={lat:1,lon:2,category:'Continuing Unrest',publishedAt:date(0)};
  const data={available:true,checkedAt:t,publication:{publishedAt:date(0)}};
  assert.equal(volcanoTerrainCenter('weekly',{...report,publishedAt:date(1)},data,t),null);
  assert.equal(volcanoTerrainCenter('weekly',report,{...data,publication:{publishedAt:date(1)}},t),null);
  assert.match(volcanoTerrainCenter('weekly',{...report,publishedAt:null},data,t).summary,/Incomplete dates/);
  assert.match(volcanoTerrainCenter('weekly',{...report,publishedAt:date(-10*86400000)},data,t).summary,/Continuing Unrest · Older publication/);
});
