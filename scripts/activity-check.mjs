import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium,webkit}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
await mkdir('artifacts',{recursive:true});
for(const phone of [false,true]){
 const name=phone?'mobile':'desktop';
 const browser=await (phone?webkit.launch():chromium.launch({channel:'msedge'}));
 try{
  const page=await browser.newPage(phone?
   {viewport:{width:320,height:690},deviceScaleFactor:2,isMobile:true,hasTouch:true}:
   {viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
   Earth.prototype.animate=function(...args){
    window.earth=this;Earth.prototype.animate=animate;return animate.apply(this,args);
   };
  });
  await page.waitForFunction(()=>window.earth?.points&&!document.querySelector('#refresh').disabled,null,{timeout:90000});
  const launch=page.locator('#activity-open');
  if(phone)await page.click('[data-mobile="events"]');
  console.log(name,await page.locator('#feed-status').textContent(),errors);
  await launch.waitFor({timeout:6000});
  assert.equal(await launch.locator('span').textContent(),'');
  await page.screenshot({path:'artifacts/activity-launch-'+name+'.png',scale:'css'});
  await launch.click();
  const d=page.locator('#activity-panel');
  await d.locator('select').selectOption('1');
  assert.equal(await page.evaluate(()=>localStorage.getItem('seismosphere-activity-period')),'1');
  await d.locator('select').selectOption('24');
  await d.locator('[data-kind=increases]').click();
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.screenshot({path:'artifacts/activity-'+name+'.png',scale:'css'});
  const item=d.locator('article').first();
  if(!await item.count())throw Error('Need a qualifying 24-hour cell to verify 3D replay');
  const counts=await item.locator('b').textContent();
  await item.locator('.activity-actions button').first().click();
  const terrain=page.locator('#terrain-inspector');
  await terrain.locator('.cluster-chart').waitFor({timeout:15000});
  await page.screenshot({path:'artifacts/activity-replay-'+name+'.png',scale:'css'});
  assert.equal(await terrain.locator('.cluster-chart strong').textContent(),counts+' events');
  const toggle=terrain.locator('[data-period-color]');
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await toggle.click();
  assert.match(await terrain.locator('.terrain-key').textContent(),/300/);
  await toggle.click();
  assert.match(await terrain.locator('.terrain-key').textContent(),/Latest 24h/);
  assert.ok(await terrain.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const download=page.waitForEvent('download');
  await terrain.locator('.cluster-chart button').click();
  const file=await download;
  const data=JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(),'utf8'));
  assert.equal(data.schema,'seismosphere.activity.v1');
  assert.equal(data.events.length,data.activity.late+data.activity.early);
  assert.equal(data.events.length+1,await terrain.locator('.terrain-picker option').count());
  assert.ok(data.events.every(e=>e.time>data.start&&e.time<=data.asOf&&e.provider==='USGS'));
  assert.equal(data.activity.histogram.reduce((a,b)=>a+b),data.events.length);
  await terrain.locator('header button').click();
  await d.locator('[data-kind=significant]').click();
  const q=d.locator('.activity-quake').first(),id=await q.getAttribute('data-focus');
  await q.click();
  await page.waitForFunction(id=>earth.selected?.id===id,id,{timeout:4000});
  // Isolate synthetic updates in a blank page on the app origin.
  const fixture=await browser.newPage({viewport:{width:360,height:780}});
  fixture.on('pageerror',e=>errors.push(e.message));
  await fixture.route('**/isolated-activity',route=>route.fulfill({contentType:'text/html',body:
    '<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><button id="refresh"></button><button data-mobile="events">Events</button>'}));
  await fixture.goto('http://127.0.0.1:4318/isolated-activity');
  const checks=await fixture.evaluate(async()=>{
   const {setupActivityPanel}=await import('/activity-panel.js');
   const now=Date.now(),t=now-60000;
   const make=(id,time,mag=2)=>({id,time,provider:'USGS',type:'earthquake',mag,depth:4,lat:32,lon:-117,place:'Fixture'});
   const state={asOf:t,live:true,status:{config:{catalogProvider:'USGS'},feed:{generated:t,fetchedAt:t,status:'live'}},
     events:Array.from({length:4},(_,i)=>make('o'+i,t-3600000-i))};
   const update=setupActivityPanel({state,region:()=>null,selectEvent:()=>{}});
   const launch=document.querySelector('#activity-open'),badge=launch.querySelector('span');
   const nav=document.querySelector('[data-mobile]'),d=document.querySelector('#activity-panel');
   update('LIVE DATA');
   const result=[badge.textContent];
   state.asOf=now;state.events=[...state.events,make('new',now-10,4.6)];
   state.status.feed={...state.status.feed,generated:now,fetchedAt:now};
   update('LIVE DATA');
   result.push(badge.textContent,nav.hasAttribute('data-activity'));
   launch.click();
   result.push(d.open,badge.textContent,d.querySelector('article em')?.textContent);
   d.querySelector('[data-kind=significant]').click();
   result.push(d.querySelector('strong em')?.textContent);
   state.events=[...state.events.slice(0,4),make('new',now-10,4.9)];
   update('LIVE DATA');result.push(badge.textContent);
   update('REPLAY');result.push(d.open,launch.hidden,nav.hasAttribute('data-activity'));
   state.status.feed.generated-=900001;
   update('LIVE DATA');result.push(launch.hidden);
   return result;
  });
  assert.deepEqual(checks,['','2',true,true,'','New','New','',false,true,false,true]);
  await fixture.close();
  assert.deepEqual(errors,[]);
  console.log(name,counts,'passed');
 }finally{await browser.close();}
}
