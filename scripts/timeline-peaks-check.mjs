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
 const page=await browser.newPage(phone?
  {viewport:{width:320,height:690},deviceScaleFactor:2,isMobile:true,hasTouch:true}:
  {viewport:{width:1440,height:960}});
 try{
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>{if(r.url().includes('/api/events?'))requests.push(new URL(r.url()).searchParams);});
  await page.goto('http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
   Earth.prototype.animate=function(...args){
    window.earth=this;Earth.prototype.animate=animate;return animate.apply(this,args);
   };
  });
  await page.waitForFunction(()=>window.earth?.points&&earth.relief?.grid&&
   !document.querySelector('#refresh').disabled&&!document.querySelector('#time-peaks').hidden,null,{timeout:90000});
  const d=page.locator('#peak-picker'),launch=page.locator('#time-peaks');
  const catalog=await page.evaluate(async()=>(
   await (await fetch('/api/events?mode=strict&asOf='+earth.asOf)).json()).events.filter(e=>e.type==='earthquake'));
  const strongest=catalog.toSorted((a,b)=>b.mag-a.mag||b.time-a.time)[0];
  const deepest=catalog.toSorted((a,b)=>b.depth-a.depth||b.time-a.time)[0];
  const selected=()=>d.locator('.peak-list [aria-pressed=true]').getAttribute('data-peak-id');
  const fit=async()=>assert.ok(await d.evaluate(node=>[node,...node.querySelectorAll('.peak-list,.peak-actions,.peak-focus')].every(el=>el.scrollWidth<=el.clientWidth+1)));
  await page.screenshot({path:'artifacts/peaks-globe-'+name+'.png',scale:'css'});
  if(!phone){
   const b=page.locator('#peak-rail button').first();
   const id=await b.getAttribute('data-peak-id');
   await b.click();assert.equal(await selected(),id);
   await page.keyboard.press('Escape');
  }
  await page.click('#timeline-open');await launch.click();
  assert.equal(await selected(),strongest.id);await fit();
  await page.screenshot({path:'artifacts/peaks-'+name+'.png',scale:'css'});
  await d.locator('.peak-tabs button').last().click();
  assert.equal(await selected(),deepest.id);await fit();
  assert.ok(deepest.depth>300);
  if(phone){
   await page.setViewportSize({width:844,height:390});await fit();
   await page.setViewportSize({width:320,height:690});await fit();
  }
  const event=phone?deepest:strongest;
  if(!phone)await d.locator('.peak-tabs button').first().click();
  await d.locator('.peak-actions button').nth(phone?2:1).click();
  const cutoff=phone?event.observedAt:event.time;
  await page.waitForFunction(t=>earth.asOf===t&&earth.selected&& !earth.targetCamera&&
    !document.querySelector('#workspace').hasAttribute('data-rewinding'),cutoff,{timeout:60000});
  const check=await page.evaluate(()=>({id:earth.selected.id,late:earth.events.some(e=>e.time>earth.asOf),
   xray:earth.xray,lateReceipt:earth.events.some(e=>e.observedAt>earth.asOf)}));
  assert.equal(check.id,event.id);assert.equal(check.late,false);
  assert.equal(requests.at(-1).get('mode'),phone?'strict':'catalog-replay');
  if(phone){assert.equal(check.lateReceipt,false);assert.equal(check.xray,true);}
  await page.screenshot({path:'artifacts/peaks-replay-'+name+'.png',scale:'css'});
  await page.locator(phone?'.selection-live':'#go-live').click();
  await page.waitForFunction(()=>document.querySelector('#timeline-mode').textContent.includes('LIVE')&&
    !document.querySelector('#workspace').hasAttribute('data-rewinding'));
  await page.locator('#timeline-slider').fill('24');
  await page.waitForFunction(()=>document.body.classList.contains('future-view'));
  assert.equal(await page.locator('#peak-rail button').count(),0);
  assert.equal(await launch.evaluate(el=>el.hidden),true);
  assert.deepEqual(errors,[]);
  console.log(name,check,cutoff);
 }catch(e){
  await page.screenshot({path:'artifacts/peaks-error-'+name+'.png',scale:'css'});
  throw e;
 }finally{await browser.close();}
}
