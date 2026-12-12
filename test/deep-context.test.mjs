import test from 'node:test';import assert from 'node:assert/strict';import {showDeepContext,sourceWatches,refreshedTarget} from '../public/deep-context.js';
test('a refresh follows the selected branch only while the same path remains visible',()=>{
 const a={sources:['a','b'],key:'old',center:{lat:1,lon:2},kind:'midpoint',path:[{lat:0,lon:1}]};
 const b={...a,key:'new',modelMatch:86};
 const changed={...b,path:[{lat:0,lon:2}]};
 assert.equal(refreshedTarget([changed,b],{id:'a'},a),b);
 assert.equal(refreshedTarget([changed],{id:'a'},a),null);
 assert.equal(refreshedTarget([b],{id:'c'},a),null);
 assert.equal(refreshedTarget([],{id:'a'},a),null);
});
test('linked choices exclude inherited control metadata and preserve the original watch order',()=>{
 const a={sources:['a'],modelMatch:30},b={sources:['b','a'],modelMatch:80};
 const rows=Object.freeze([a,{...a,engine:'Null'},{...b,engine:'Recent-rate'},b,{sources:['c']}]);
 assert.deepEqual(sourceWatches(rows,{id:'a'}),[b,a]);
 assert.deepEqual(sourceWatches(rows,{id:'b'}),[b]);
 assert.deepEqual(sourceWatches(rows,null),[]);
});
test('deep inspection enables sourced context, links only source watches and discards stale loads',async()=>{
 const elements=[],element=()=>{const e={children:[],isConnected:true,append(...nodes){this.children.push(...nodes);},setAttribute(){}};elements.push(e);return e;},selection=element();
 const previous=globalThis.document;globalThis.document={createElement:element,querySelector:()=>selection};
 try{
  let finish,drawn=0,chosen;const event={id:'deep',depth:500},watch={sources:['deep'],region:'linked',magnitude:{min:5,max:6},modelMatch:70},state={asOf:1000,selectedEvent:event,analysis:{candidates:[watch,{...watch,region:'unrelated',sources:['other']}]}};
  const earth={geology:{load:()=>new Promise(r=>finish=r),drawSlabs(){drawn++;},updateCaption(){}}},options={earth,getState:()=>state,selectForecast:f=>chosen=f};
  const pending=showDeepContext(event,options);assert.equal(drawn,0);finish();await pending;assert.equal(drawn,1);assert.equal(earth.geology.slabsEnabled,true);
  const buttons=elements.filter(e=>e.onclick);assert.equal(buttons.length,1);buttons[0].onclick();assert.equal(chosen,watch);
  const late=showDeepContext(event,options);state.selectedEvent={id:'another'};finish();await late;assert.equal(drawn,1);
  state.selectedEvent=event;const replay=showDeepContext(event,options);state.asOf++;finish();await replay;assert.equal(drawn,1);
  const dismissed=showDeepContext(event,options);selection.hidden=true;finish();await dismissed;assert.equal(drawn,1);
  selection.hidden=false;earth.geology.slabsEnabled=false;
  const surface=showDeepContext(event,options);earth.xray=false;finish();await surface;
  assert.equal(earth.geology.slabsEnabled,false);
  earth.xray=true;
  const manual=showDeepContext(event,{...options,autoSlabs:false});finish();await manual;
  assert.equal(earth.geology.slabsEnabled,false);
  await showDeepContext({...event,depth:20},options);assert.equal(drawn,1);
 }finally{globalThis.document=previous;}
});
