import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pathDistanceKm,outcomeMetricsHtml,retainedInspector} from '../public/outcome-metrics.js';
test('retained result inspector keeps the evidence and only measures assigned events',()=>{
 const forecast={id:'saved',region:'Peru',engine:'DS',magnitude:{min:5,max:6},radiusKm:400};
 const render=result=>retainedInspector(forecast,{result,id:'review-1'},String);
 const miss=render({status:'MISS'});
 assert.match(miss,/watch-inspection result-inspection/);
 assert.match(miss,/No event assigned/);
 assert.match(miss,/data-resolution-history="saved"/);
 assert.doesNotMatch(miss,/Epicentral error|small ring/);
 const hit=render({status:'PARTIAL HIT',event:{id:'us1',mag:4.9},spatialErrorKm:271.123});
 assert.match(hit,/271.1 km from target center/);
 assert.match(hit,/271.123 km/);
 assert.match(hit,/Retained event us1/);
 assert.match(hit,/review-1/);
});
test('frozen path inspection handles dateline, endpoints and unavailable geometry',()=>{
 assert.ok(pathDistanceKm([{lat:0,lon:170},{lat:0,lon:-170}],{lat:0,lon:180})<1e-8);
 assert.ok(Math.abs(pathDistanceKm([{lat:0,lon:0},{lat:0,lon:10}],{lat:1,lon:5})-111.195)<.001);
 assert.ok(pathDistanceKm([{lat:0,lon:0},{lat:0,lon:10}],{lat:0,lon:20})>1111);
 assert.equal(pathDistanceKm([{lat:0,lon:0},{lat:0,lon:180}],{lat:1,lon:0}),null);
 assert.equal(pathDistanceKm([],{lat:0,lon:0}),null);
 assert.equal(pathDistanceKm([{lat:NaN,lon:0},{lat:0,lon:10}],{lat:0,lon:0}),null);
 assert.equal(outcomeMetricsHtml({},{}),'');
});
