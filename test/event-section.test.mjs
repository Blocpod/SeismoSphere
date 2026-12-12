import test from 'node:test';
import assert from 'node:assert/strict';
import {drawEventSection,eventSection,profileBearing} from '../public/event-section.js';
import {SECTION_EARTH_KM as R,sectionVector,sectionCoordinates} from '../public/section-geometry.js';
import {sectionLocation,sectionRelief,crustBands} from '../public/section-relief.js';

const focus={id:'hypo',lat:0,lon:179.8,depth:601.711,mag:4.6};
const east={...focus,id:'east',lon:-179,depth:335};
const north={...focus,id:'north',lat:2,depth:10};
const outside={...focus,id:'outside',lon:-167};
const rows=[focus,east,north,outside];
const features=[{
  properties:{depth:300,region:'test'},
  geometry:{type:'MultiLineString',coordinates:[
    [[179.6,-3],[179.6,3]],[[179.9,-4],[179.9,-2]],[[170,0],[-170,0]]
  ]}
}];
test('inspector and 3D corridor share the dateline crossing frame and preserve true depths',()=>{
 const section=eventSection(focus,rows,90,features);
 assert.deepEqual(section.points.map(p=>p.row.id),['hypo','east']);
 assert.equal(section.frame.lengthKm,1600);
 assert.equal(section.frame.halfWidthKm,100);
 assert.equal(section.slabs.length,2);
 assert.equal(section.slabs[0].region,'test');
 assert.ok(Math.abs(Math.abs(section.slabs[0].a.crossKm)-100)<1e-7);
 assert.ok(Math.abs(Math.abs(section.slabs[0].b.crossKm)-100)<1e-7);
 assert.ok(Math.abs(section.slabs[1].a.alongKm+800)<1e-7);
 assert.ok(Math.abs(section.slabs[1].b.alongKm-800)<1e-7);
 for(const {row,alongKm} of section.points){
   const radius=Math.hypot(...sectionVector(alongKm,row.depth,section.frame));
   assert.ok(Math.abs((1-radius)*R-row.depth)<1e-7);
 }
 const graph=drawEventSection(section,focus);
 assert.match(graph,/601.7 km/);assert.match(graph,/2 in corridor/);
 assert.match(graph,/data-neighbor="1"/);assert.doesNotMatch(graph,/NaN|undefined|Infinity/);
});
test('turning the inspector swaps nearby observations and excludes unfiltered rows',()=>{
 const section=eventSection(focus,rows,0,null);
 assert.deepEqual(section.points.map(p=>p.row.id),['hypo','north']);
 assert.equal(section.slabs.length,0);
 const filtered=eventSection(focus,[focus],0,null);
 assert.equal(filtered.points.length,1);
 assert.doesNotMatch(drawEventSection(filtered,focus),/data-neighbor/);
});

test('shaded relief follows the centerline and far edge at the dateline and pole',()=>{
 for(const anchor of [focus,{...focus,lat:89.9}]){
   for(const bearing of [0,90]){
     const {frame}=eventSection(anchor,[anchor],bearing);
     for(const [along,cross] of [[-800,0],[0,0],[800,100],[-50,85]]){
       const p=sectionCoordinates(sectionLocation(frame,along,cross),frame);
       assert.ok(Math.abs(p.alongKm-along)<1e-6&&Math.abs(p.crossKm-cross)<1e-6);
     }
     const heights=sectionRelief(frame,{heightAt:(lat,lon)=>sectionCoordinates({lat,lon},frame).crossKm});
     assert.equal(heights.length,271*21);
     assert.ok(heights.slice(0,271).every(m=>Math.abs(m-100)<1e-4));
     assert.ok(heights.slice(-271).every(m=>Math.abs(m)<1e-4));
   }
 }
});

test('shallow zoom clips the profile without dropping deeper catalog neighbors or changing the wedge',()=>{
 const section=eventSection(north,[focus,north],0,features);
 const detail=drawEventSection(section,north,{shallow:true});
 assert.match(detail,/data-low="-10" data-high="80"/);
 assert.match(detail,/1 of 2 in corridor/);
 assert.doesNotMatch(detail,/data-neighbor/);
 assert.match(drawEventSection(section,north),/data-neighbor="0"/);
 assert.equal(section.points.length,2);
 assert.match(drawEventSection(section,focus,{shallow:true}),/data-high="700"/);
});

test('crust colors respect measured boundaries and do not bridge absent strata',()=>{
 const samples=[-50,0,50].map(alongKm=>({alongKm,layers:[{topDepthKm:-2,bottomDepthKm:4,present:alongKm!==0}]}));
 const bands=crustBands(samples,x=>x+50,y=>y*2);
 assert.match(bands,/M0 -4H25V8H0ZM75 -4H100V8H75Z/);
 assert.equal(crustBands([],x=>x,y=>y),'');
});

test('profile aiming follows great circles at the date line and near the poles',()=>{
 for(const origin of [focus,{lat:89.5,lon:-179.98},{lat:-88,lon:175}]){
   for(const bearing of [0,35,90,149,180,233,359]){
     const {frame}=eventSection(origin,[],bearing,null,80);
     assert.equal(profileBearing(origin,frame.end),bearing);
     assert.equal(profileBearing(origin,frame.start),(bearing+180)%360);
   }
 }
 assert.equal(profileBearing(focus,focus),null);
 assert.equal(profileBearing(focus,{lat:0,lon:-.2}),null);
});

test('oblique profile width controls both catalog membership and contour clipping',()=>{
 const {frame}=eventSection(focus,[],35,null,80);
 const point=(id,offset)=>({...focus,id,...sectionLocation(frame,400,offset)});
 const a=point('inside',80),b=point('outside',80.1),c=point('opposite',-80.1);
 const contour=[{properties:{depth:345},geometry:{type:'LineString',coordinates:[b,c].map(p=>[p.lon,p.lat])}}];
 const result=eventSection(focus,[focus,a,b,c],35,contour,80);
 assert.deepEqual(result.points.map(p=>p.row.id),['hypo','inside']);
 assert.equal(result.slabs.length,1);
 assert.ok(Math.abs(result.slabs[0].a.crossKm-80)<1e-7);
 assert.ok(Math.abs(result.slabs[0].b.crossKm+80)<1e-7);
 const svg=drawEventSection(result,focus);
 assert.match(svg,/SW −800/);assert.match(svg,/\+800 NE/);assert.match(svg,/215° to 35°/);
 assert.throws(()=>eventSection(focus,[],35,null,501));
});
