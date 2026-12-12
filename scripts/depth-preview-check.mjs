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
 const name=phone?'phone':'edge';
 const browser=await (phone?webkit.launch():chromium.launch({channel:'msedge'}));
 try{
   const page=await browser.newPage(phone?
    {viewport:{width:320,height:690},reducedMotion:'reduce',deviceScaleFactor:2,isMobile:true,hasTouch:true}:
    {viewport:{width:1440,height:960}});
   const errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,220));});
   page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,280));}});
   // Reproduce opening the detailed block before the preview knows its region.
   let release;
   const pending=new Promise(resolve=>{release=resolve;});
   if(!phone)await page.route('**/api/slab-surfaces',async route=>{
     await pending;
     await route.continue();
   });
   await page.goto('http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
   await page.evaluate(async()=>{
     const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
     Earth.prototype.animate=function(...args){
       window.earth=this;Earth.prototype.animate=animate;return animate.apply(this,args);
     };
   });
   await page.waitForFunction(()=>window.earth?.points&&!document.querySelector('#refresh').disabled,null,{timeout:90000});
   if(phone)await page.click('[data-mobile=events]');
   const preview=page.locator('.depth-preview'),terrain=preview.locator('.depth-open');
   await page.locator('.depth-preview.drawn:not([hidden])').waitFor({timeout:10000});
   const info=await page.evaluate(()=>{
     const rows=earth.points.userData.events.filter(e=>e.type==='earthquake').sort((a,b)=>b.depth-a.depth||b.time-a.time);
     const c=document.querySelector('.depth-open canvas'),data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     return {event:rows[0],shallow:rows.at(-1).id,opaque:data.filter((v,i)=>i%4===3&&v>64).length};
   });
   const {event,shallow,opaque}=info;
   assert.equal(await preview.locator('b').textContent(),event.depth.toFixed(1)+' km');
   await page.waitForFunction(()=>!earth.loadingMaps&&earth.surfaceMaterial.map.image&&earth.oceanDepth.value);
   await page.screenshot({path:'artifacts/preview-'+name+'.png',scale:'css'});
   const id=JSON.parse(await preview.getAttribute('data-key'))[0];
   assert.equal(id,event.id);
   console.log(name,id,opaque,await terrain.getAttribute('title'));
   assert.ok(opaque>25000);
   assert.ok(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   const visible=await page.evaluate(()=>{
     const row=document.querySelector('.event-row').getBoundingClientRect();
     const list=document.querySelector('#event-list').getBoundingClientRect();
     return Math.min(list.bottom,row.bottom)-Math.max(list.top,row.top);
   });
   assert.ok(visible>=44,'First catalog row shows '+visible+' px');
   await terrain.click();
   const inspector=page.locator('#terrain-inspector');
   await inspector.locator('.terrain-view canvas').first().waitFor({timeout:30000});
   assert.equal(await inspector.locator('h2').textContent(),event.place);
   if(!phone){
     assert.doesNotMatch(await terrain.getAttribute('title'),/Slab2/);
     release();
     const central=await page.evaluate(async event=>{
       const {slabOptions}=await import('/terrain-slab.js');
       const {terrainPlan}=await import('/terrain-profile.js');
       const meta=await earth.slabSurfaces.manifest();
       return slabOptions(meta,event,terrainPlan(event).width)[0]?.bounds.central&&Date.parse(meta.source.receivedAt)<=earth.asOf;
     },event);
     if(central){
       await page.waitForFunction(()=>document.querySelector('[data-slab]').getAttribute('aria-pressed')==='true');
       await page.waitForFunction(()=>document.querySelector('.local-slab small').textContent.includes('USGS Slab2'));
     }
   }
   if((await terrain.getAttribute('title')).includes('Slab2')){
     await page.waitForFunction(()=>document.querySelector('.local-slab small')?.textContent.includes('USGS Slab2'));
     assert.equal(await inspector.locator('[data-slab]').getAttribute('aria-pressed'),'true');
   }
   await inspector.locator('header button').click();
   await inspector.waitFor({state:'detached'});
   await page.setViewportSize(phone?{width:844,height:390}:{width:1366,height:768});
   await page.waitForFunction(()=>document.querySelector('#event-list .depth-preview.drawn'));
   assert.ok(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   if(!phone){
     const visible=await page.evaluate(()=>{
       function rows(host,selector){
         const el=document.querySelector(host),bounds=el.getBoundingClientRect();
         const top=el.querySelector('.event-navigation')?.getBoundingClientRect().bottom??bounds.top;
         return [...el.querySelectorAll(selector)].filter(row=>{
           const r=row.getBoundingClientRect();
           return r.top>=top-1&&r.bottom<=bounds.bottom+1;
         }).length;
       }
       return [rows('#event-list','.event-row'),rows('#forecast-list','.forecast-row')];
     });
     console.log('1366×768 fully visible events and watches',visible);
     assert.ok(visible[0]>=4&&visible[1]>=2);
   }
   await page.screenshot({path:'artifacts/preview-wide-'+name+'.png',scale:'css'});
   await page.setViewportSize(phone?{width:320,height:690}:{width:1440,height:960});
   if(!phone){
     await page.evaluate(()=>document.querySelector('#scientific-toggle').click());
     await page.waitForFunction(()=>document.querySelector('.depth-preview.drawn small')?.textContent.startsWith('ETOPO ·'));
     await page.evaluate(()=>document.querySelector('#scientific-toggle').click());
     await page.waitForFunction(()=>document.querySelector('.depth-preview.drawn small')?.textContent.startsWith('ETOPO 5×'));
   }
   await page.fill('#event-search',shallow);
   assert.ok(await preview.isHidden());
   await page.fill('#event-search',id);
   await preview.locator('.depth-locate').click();
   await page.waitForFunction(id=>earth.selected?.id===id&&earth.xray,id);
   assert.equal(await page.evaluate(()=>earth.renderer.getContext().getError()),0);
   assert.deepEqual(errors,[]);
   console.log(name,'passed');
 }finally{await browser.close();}
}
