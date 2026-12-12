import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadOriginErrors,originErrors,originAxes} from '../public/origin-errors.js';

const event={id:'USGS:test',provider:'USGS',time:1000,lat:3,lon:170,depth:22,updated:4000,observedAt:5000};
const context={mode:'strict',cutoff:7000};
function record(change={},extra={}){
 const properties={latitude:'3',longitude:'170',depth:'22',eventtime:'1970-01-01T00:00:01Z',
  'horizontal-error':'4.7','vertical-error':'3.2','error-ellipse-major':'9200',
  'error-ellipse-intermediate':'5700','error-ellipse-minor':'4700','error-ellipse-azimuth':'91',
  'error-ellipse-plunge':'0','error-ellipse-rotation':'243',...change};
 const origin={id:'product',status:'UPDATE',type:'origin',updateTime:3000,properties,...extra};
 const detail={id:'test',geometry:{coordinates:[170,3,22]},properties:{time:1000,updated:4000,products:{origin:[origin]}}};
 return {id:'receipt',createdAt:6000,event,raw:JSON.stringify(detail)};
}
test('origin errors use separate units and require six valid ellipsoid fields',()=>{
 const source=record(),copy=structuredClone(source);
 const {horizontal,vertical,ellipsoid}=originErrors(source,event,context);
 assert.deepEqual([horizontal,vertical],[4.7,3.2]);
 assert.deepEqual(ellipsoid,{major:9.2,minor:4.7,intermediate:5.7,azimuth:91,plunge:0,rotation:243});
 assert.deepEqual(source,copy);
 for(const [key,value] of [['major',null],['minor',0],['minor',7500],['plunge',91],['rotation',false],['azimuth',' '],['intermediate','NaN']]){
  const errors=originErrors(record({['error-ellipse-'+key]:value}),event,context);
  assert.equal(errors.ellipsoid,null);
  assert.equal(errors.vertical,3.2);
 }
 const missing=originErrors(record({'horizontal-error':-1,'vertical-error':null}),event,context);
 assert.equal(missing.horizontal,null);assert.equal(missing.vertical,null);
});
test('USGS origin must match the selected revision, provider, time and cutoff',()=>{
 for(const e of [{provider:'EMSC'},{id:'USGS:other'},{updated:4100},{depth:21},{time:1100},{observedAt:8000}])
  assert.throws(()=>originErrors(record(),{...event,...e},context));
 for(const source of [record({depth:'23'}),record({longitude:0}),record({eventtime:null}),
   record({},{status:'DELETE'}),record({},{updateTime:6500}),{...record(),createdAt:8000}])
  assert.throws(()=>originErrors(source,event,context));
 const revised=record();
 const detail=JSON.parse(revised.raw);
 detail.properties.updated++;
 revised.raw=JSON.stringify(detail);
 assert.throws(()=>originErrors(revised,event,context),/different origin/);
 assert.throws(()=>originErrors(record(),event,{mode:'future',cutoff:9000}));
 assert.throws(()=>originErrors(record(),event,{mode:'catalog-replay',cutoff:2999}));
 assert.equal(originErrors(record(),event,{mode:'catalog-replay',cutoff:3000}).received,6000);
});
test('QuakeML body rotations preserve orthogonal axes in east/up/south terrain coordinates',()=>{
 const shape=originErrors(record(),event,context).ellipsoid;
 const axes=(azimuth,plunge,rotation)=>originAxes({...shape,azimuth,plunge,rotation});
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
 const [north,east,down]=axes(0,0,0);
 near(north[2],-9.2);near(east[0],4.7);near(down[1],-5.7);
 near(axes(90,0,0)[0][0],9.2);near(axes(0,0,90)[1][1],-4.7);
 const tilted=axes(32,29,145);
 for(const [i,v] of tilted.entries()){
  near(Math.hypot(...v),[9.2,4.7,5.7][i]);
  near(v.reduce((sum,n,k)=>sum+n*tilted[(i+1)%3][k],0),0);
 }
});
test('paired viewers only read verified matching receipts and skip post-cutoff records',async()=>{
 const requests=[];
 const api=async(url,body)=>{
  assert.equal(body,undefined);requests.push(url);
  if(url==='mechanisms')return {records:[{event_id:event.id,id:'late',created_at:8000},{event_id:event.id,id:'ok',created_at:6000}]};
  return {record:record(),integrity:{recordValid:true,sourceValid:true}};
 };
 const result=await loadOriginErrors(api,event,{...context,viewer:true});
 assert.equal(result.product,'product');
 assert.deepEqual(requests,['mechanisms','mechanism-export?id=ok']);
 await assert.rejects(loadOriginErrors(async url=>url==='mechanisms'?api(url):{integrity:{}},event,{...context,viewer:true}),/verification/);
});
test('owner queries verify the original bytes and preserve strict and revised inspection modes',async()=>{
 const r=record(),requests=[];
 r.receipt={sha256:createHash('sha256').update(r.raw).digest('hex')};
 const api=async(url,input)=>{assert.equal(url,'mechanism-query');requests.push(input);return r;};
 for(const mode of ['live','strict','catalog-replay']){
  const result=await loadOriginErrors(api,event,{...context,mode});
  assert.equal(result.recordId,r.id);
  assert.deepEqual(requests.at(-1),{eventId:event.id,asOf:7000,mode:mode==='live'?'catalog-replay':mode});
 }
 await assert.rejects(loadOriginErrors(api,event,{...context,mode:'future'}));
 assert.equal(requests.length,3);
 r.raw+=' ';
 await assert.rejects(loadOriginErrors(api,event,context),/verification/);
});
