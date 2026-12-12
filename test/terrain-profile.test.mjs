import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainFrame,terrainPlan,terrainObservations,fillTerrain} from '../public/terrain-profile.js';
import {tileSize} from '../public/regional-grid.js';

const quake={id:'center',lat:0,lon:0,depth:3,type:'earthquake',time:100};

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
