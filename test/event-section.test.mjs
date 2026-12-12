import test from 'node:test';
import assert from 'node:assert/strict';
import {drawEventSection,eventSection} from '../public/event-section.js';
import {SECTION_EARTH_KM as R,sectionVector} from '../public/section-geometry.js';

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
