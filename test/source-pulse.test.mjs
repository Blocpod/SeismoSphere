import test from 'node:test';
import assert from 'node:assert/strict';
import {pulseGeometry,setupSourcePulse} from '../public/source-pulse.js';
import {Scene,PerspectiveCamera} from '../public/vendor/three.module.js';

function pair(overrides={}){
 const source={id:'s',lat:0,lon:179,mag:6.4,depth:571,time:80,observedAt:99,type:'earthquake',...overrides};
 return [{key:'k',asOf:100,center:{lat:0,lon:-179},sources:['s'],sourceEvents:[source]},source];
}
test('a source pulse crosses the date line by the 3D chord at catalog depth',()=>{
 const [draft,source]=pair(),copy=structuredClone([draft,source]),R=6371.0088;
 const {distanceKm,radius,target,origin}=pulseGeometry(draft,source,100,true);
 const expected=Math.sqrt(R**2+(R-571)**2-2*R*(R-571)*Math.cos(2*Math.PI/180));
 assert.ok(Math.abs(distanceKm-expected)<1e-8);
 assert.ok(Math.abs(origin.length()*R-(R-571))<1e-8);
 assert.ok(Math.abs(target.length()-1)<1e-12);
 assert.equal(origin.distanceTo(target),radius);
 assert.deepEqual([draft,source],copy);
 draft.center.lon=179;
 assert.ok(Math.abs(pulseGeometry(draft,source,100,true).distanceKm-571)<1e-8);
});
test('source membership, time, provider type and revision control pulse eligibility',()=>{
 const [draft,source]=pair();
 for(const patch of [{id:'issued'},{asOf:99},{sources:['other']},{center:{lat:91,lon:0}}])
   assert.equal(pulseGeometry({...draft,...patch},source,100,true),null);
 assert.equal(pulseGeometry(draft,{...source},100,true),null);
 for(const patch of [{time:101},{depth:-1},{depth:NaN},{mag:NaN},{type:'explosion'},{lon:181}]){
   assert.equal(pulseGeometry(...pair(patch),100,false),null);
 }
 const late=pair({observedAt:101});
 assert.equal(pulseGeometry(...late,100,true),null);
 assert.ok(pulseGeometry(...late,100,false));
});

test('shell playback waits for arrival, honors reduced motion and releases stale drafts',t=>{
 const previous=globalThis.document,controls=new Map();
 const element=selector=>{
   if(!controls.has(selector))controls.set(selector,{querySelector:element,setAttribute(){},append(){}});
   return controls.get(selector);
 };
 globalThis.document={createElement:element,querySelector:element,addEventListener(){}};
 t.after(()=>{globalThis.document=previous;});
 const [draft,source]=pair(),earth={
   asOf:100,fieldDrafts:[draft],scene:new Scene(),camera:new PerspectiveCamera(35),disc:null,xray:false,depthScale:5,
   controls:{maxDistance:6},labelBounds:{left:0,right:360,top:50,bottom:450},renderHeight:690,
   setXray(value){this.xray=value;},setDepth(value){this.depthScale=value;},
   focus(){this.targetCamera={};},reduced:false
 };
 let future=false;
 setupSourcePulse(earth,{prepare(){},strict:()=>true,isFuture:()=>future});
 const pulse=earth.sourcePulse;
 assert.ok(pulse.open(draft,source));
 assert.equal(earth.depthScale,1);assert.equal(earth.xray,true);
 pulse.sync(1500);pulse.sync(2900);assert.equal(pulse.radiusKm,0);
 earth.targetCamera=null;pulse.sync(3000);pulse.sync(6000);
 const total=pulse.evidence().chordKm;
 assert.equal(pulse.radiusKm,total/2);
 element('[data-play]').onclick();pulse.sync(12000);assert.equal(pulse.radiusKm,total/2);
 const input=element('input');input.valueAsNumber=750;input.oninput();
 assert.equal(pulse.radiusKm,total*.75);assert.equal(pulse.playing,false);
 element('[data-play]').onclick();pulse.sync(14000);pulse.sync(16000);
 assert.equal(pulse.radiusKm,total);assert.equal(pulse.playing,false);
 element('[data-play]').onclick();assert.equal(pulse.radiusKm,0);
 earth.fieldDrafts=[];pulse.sync(19000);
 assert.equal(pulse.evidence(),null);assert.equal(earth.depthScale,5);assert.equal(earth.xray,false);
 assert.equal(earth.scene.children[0].visible,false);
 earth.fieldDrafts=[draft];earth.reduced=true;
 assert.ok(pulse.open(draft,source));assert.equal(pulse.radiusKm,total);assert.equal(pulse.playing,false);
 future=true;pulse.sync(20000);assert.equal(pulse.evidence(),null);assert.ok(!pulse.open(draft,source));
 future=false;earth.scientific=true;assert.ok(!pulse.open(draft,source));
});
