import test from 'node:test';import assert from 'node:assert/strict';import {forecastSources,forecastRoutes,replaySources,watchLayout,watchDiagram} from '../public/forecast-sources.js';
import {flightStops,flightTrack,flightPosition} from '../public/flight.js';
import {regionAt,watchLocation} from '../public/watch-map.js';
import {measureWatch} from '../public/watch-geometry.js';

test('watch map taps round-trip through the retained source projection at the dateline and poles',()=>{
 for(const center of [{lat:0,lon:179.95},{lat:90,lon:-90},{lat:-88.5,lon:-179},{lat:-90,lon:0}]){
  const at=watchLocation(center);
  assert.deepEqual(at(0,0),center);
  assert.equal(at(20100,0),null);
  for(const [x,y] of [[0,-400],[320,240],[-300,-400],[-7300,4100]]){
   const point=at(x,y);
   const layout=watchLayout({center,radiusKm:400,sources:['a'],sourceEvents:[{...point,time:0,id:'a'}],asOf:1});
   const projected=layout.sources[0].point;
   assert.ok(Math.abs(projected.x-x)<1e-6&&Math.abs(projected.y-y)<1e-6);
   assert.ok(Math.abs(measureWatch({center,radiusKm:400},point).marginKm-(400-Math.hypot(x,y)))<1e-6);
  }
 }
});
test('regional labels use absolute degree bands with correct quadrant and dateline convention',()=>{
 const data={bands:Array.from({length:364},()=>[0,1]),names:['DEFAULT','NORTH OF FIJI ISLANDS','WEST','SOUTHWEST']};
 data.bands[182+20]=[0,1,174,2];
 data.bands[273+20]=[0,4];
 data.bands[91]=[0,3];
 assert.equal(regionAt(data,{lat:-20.99,lon:173.99}).number,1);
 assert.equal(regionAt(data,{lat:-20,lon:174}).name,'North of Fiji Islands');
 assert.equal(regionAt(data,{lat:-20.5,lon:-180}).number,2);
 assert.equal(regionAt(data,{lat:-20.5,lon:-179.99}).number,4);
 assert.equal(regionAt(data,{lat:0,lon:-.1}).number,3);
 assert.equal(regionAt(null,{lat:0,lon:0}),undefined);
});

test('route flight measures the dateline crossing by true leg distance and retraces a reflection',()=>{
 const stops=[170,170,-170,-165,-170].map(lon=>({lon,lat:0}));
 const track=flightTrack(stops),degree=Math.PI*6371.0088/180;
 assert.equal(track.legs.length,3);
 assert.ok(Math.abs(track.total-30*degree)<1e-6);
 const mid=flightPosition(track,10*degree);
 assert.ok(Math.abs(Math.abs(mid.lon)-180)<1e-6);
 assert.equal(flightPosition(track,track.offsets[1]).leg,1);
 assert.ok(Math.abs(flightPosition(track,27*degree).lon+167)<1e-6);
 assert.equal(flightPosition(track,-100).distance,0);
 assert.equal(flightPosition(track,1e5).fraction,1);
 assert.equal(flightTrack([stops[0],stops[1]]),null);
 assert.equal(flightTrack([stops[0],{lat:0,lon:-10}]),null);
});
test('a high latitude flight follows the sphere and preserves the coordinate at each bend',()=>{
 const stops=[{lat:65,lon:150},{lat:65,lon:-150},{lat:40,lon:-122}];
 const track=flightTrack(stops);
 assert.ok(flightPosition(track,track.offsets[1]/2).lat>65);
 for(const [i,km] of track.offsets.entries()){
   const p=flightPosition(track,km);
   assert.ok(Math.abs(p.lat-stops[i].lat)<1e-8&&Math.abs(p.lon-stops[i].lon)<1e-8);
   assert.ok(Math.abs(Math.hypot(...p.vector)-1)<1e-9);
 }
});
test('target diagram and route flight retain source order and handle the dateline',()=>{
 const a={id:'a',time:20,lat:0,lon:179,mag:4.7,depth:35},b={id:'b',time:10,lat:0,lon:-179,mag:4.5,depth:505};
 const center={lat:0,lon:180};
 const watch={sources:['a','b','c'],sourceEvents:[a,b,{...a,id:'c',time:21}],path:[a,center,b],center,radiusKm:100,asOf:20};
 const original=structuredClone(watch),layout=watchLayout(watch);
 assert.deepEqual(layout.sources.map(s=>s.event.id),['b','a']);
 assert.ok(Math.abs(layout.extent-111.195)<.001);
 assert.ok(layout.sources[0].point.x>0&&layout.sources[1].point.x<0);
 assert.equal(layout.traces.length,2);
 assert.ok(layout.traces.every(trace=>trace.every(p=>p.km<112)));
 assert.deepEqual(flightStops(watch).map(p=>p.label),['Source 2 · M4.7 · 35 km deep','Watch center','Source 1 · M4.5 · 505 km deep']);
 assert.equal((watchDiagram(watch,layout).match(/data-source=/g)??[]).length,2);
 assert.deepEqual(watch,original);
 for(const engine of ['Recent-rate','Null']){
  const control={...watch,engine};
  assert.deepEqual(flightStops(control),[]);
  assert.equal(watchDiagram(control,watchLayout(control)),'');
 }
});

test('projection handles north, coincident points and ambiguous antipodes without false connecting lines',()=>{
 const center={lat:0,lon:0},a={lat:1,lon:0,id:'a',time:1},b={...center,id:'b',time:2},c={...center,lon:180,id:'c',time:3};
 const f={center,sources:['a','b','c'],sourceEvents:[a,b,c],asOf:3,radiusKm:300,path:[{lat:0,lon:179},{lat:0,lon:-179}]};
 const layout=watchLayout(f);
 assert.ok(layout.sources[0].point.y<0);
 assert.equal(layout.sources[1].point.km,0);
 assert.equal(layout.sources[2].point,null);
 assert.ok(layout.traces.every(trace=>trace.every(p=>p.x>0)||trace.every(p=>p.x<0)));
 assert.doesNotMatch(watchDiagram(f,layout),/Infinity|undefined|NaN/);
 assert.deepEqual(flightStops({...f,path:[a,{lat:null},c]}),[]);
});
test('watch source inspection uses retained inputs only, preserves missing snapshots and escapes catalog text',()=>{
 const f={sources:['a','missing','a'],sourceEvents:[{id:'a',mag:5,depth:550,lat:-20,lon:179,time:0,observedAt:1000,place:'<script>bad</script>',url:'javascript:alert(1)'},{id:'not-a-source',mag:9,place:'must not appear'}]},before=structuredClone(f),html=forecastSources(f);
 assert.match(html,/550 km/);assert.match(html,/1970-01-01T00:00:00.000Z/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>|javascript:|must not appear/);assert.match(html,/individual observation values are unavailable/);assert.equal((html.match(/Retained catalog observation/g)??[]).length,1);assert.deepEqual(f,before);
 assert.match(forecastSources({sources:[]}),/No individual source/);
 assert.match(forecastSources({sources:['a'],sourceEvents:[{id:'a',url:'https://earthquake.usgs.gov/earthquakes/eventpage/example'}]}),/Current USGS record/);
});

test('route inspection preserves ordered ancestry and never upgrades missing or unsafe provenance',()=>{
 const f={routeIds:['A','B'],routeProvenance:[{id:'A',status:'illustrative',notes:'<unsafe>',sourceUrl:'javascript:bad()'},{id:'B',status:'source-traced',sourceUrl:'https://example.com/map',locator:'frame 3'}],path:[{lat:10,lon:179},{lat:12,lon:-179}]},before=structuredClone(f),html=forecastRoutes(f);
 assert.match(html,/2 routes \/ 2 vertices/);assert.match(html,/illustrative/);assert.match(html,/not independent validation/);assert.match(html,/frame 3/);assert.match(html,/&lt;unsafe&gt;/);assert.doesNotMatch(html,/javascript:/);assert.ok(html.indexOf('179°')<html.indexOf('-179°'));assert.deepEqual(f,before);
 assert.match(forecastRoutes({routeId:'legacy'}),/provenance not retained/);assert.equal(forecastRoutes({}),'');
 assert.doesNotMatch(forecastRoutes({routeIds:['A'],routeProvenance:[{id:'A',sourceUrl:'https://user:secret@example.com/'}]}),/href=/);
});


test('legacy controls do not present inherited routes as their own reasoning',()=>{
 const f={engine:'Recent-rate',routeId:'inherited-route',path:[{lat:10,lon:20},{lat:15,lon:25}]},before=structuredClone(f),html=forecastRoutes(f);
 assert.match(html,/Matched control/);assert.doesNotMatch(html,/inherited-route|Vertex/);assert.deepEqual(f,before);
});

test('watch replay orders retained source IDs by origin, excludes future inputs and skips matched controls',()=>{
 const later={id:'b',time:12},earlier={id:'a',time:10};
 const f={engine:'DS',asOf:12,sources:['b','future','missing','a','b'],sourceEvents:[later,{id:'future',time:13},earlier,{id:'unrelated',time:9}]};
 const original=structuredClone(f);
 assert.deepEqual(replaySources(f),[earlier,later]);
 assert.deepEqual(replaySources({...f,asOf:undefined}),[]);
 assert.deepEqual(replaySources({...f,engine:'Null'}),[]);
 assert.deepEqual(f,original);
});
