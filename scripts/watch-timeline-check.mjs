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
  const queries=[];
  page.on('request',r=>{if(/\/api\/(analysis|events)\?/.test(r.url()))queries.push(r.url());});
  await page.locator('[data-watch-bands]').waitFor({state:'attached'});
  const panel=page.locator('#time-panel'),toggle=page.locator('#time-windows');
  const range=page.locator('#window-hour'),rows=panel.locator('li button');
  const start=await page.evaluate(()=>earth.asOf);
  await page.screenshot({path:'artifacts/watch-time-launch-'+name+'.png',scale:'css'});
  await page.click('#timeline-open');
  await toggle.click();
  await page.waitForFunction(()=>!document.querySelector('#window-view small').textContent.includes('unavailable'));
  await rows.first().waitFor();
  await range.fill('36');
  const id=await rows.first().getAttribute('data-window-id'),count=await rows.count();
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.screenshot({path:'artifacts/watch-windows-'+name+'.png',scale:'css'});
  console.log(name,count,'windows',id,errors);
  await rows.first().click();
  await page.locator('.watch-inspection').waitFor();
  const inspect=()=>page.evaluate(()=>({
    time:document.querySelector('#timeline-slider').value,observations:earth.events.length,
    cutoff:earth.asOf,ids:earth.forecasts.map(f=>f.id??f.key),selected:earth.watchInspection?.forecast.id??earth.watchInspection?.forecast.key,
    mayIssue:!document.querySelector('#issue-all').disabled,gl:earth.renderer.getContext().getError()
  }));
  const actual=await inspect();
  assert.equal(actual.selected,id);
  assert.equal(actual.ids.length,count);
  assert.equal(actual.time,'36');assert.equal(actual.observations,0);assert.equal(actual.mayIssue,false);
  assert.equal(actual.cutoff,start);
  assert.equal(actual.gl,0);
  await page.click('.close-selection');
  await page.click('#timeline-open');
  await toggle.click();
  await range.fill('240');
  assert.equal(await rows.count(),0);
  await panel.locator('[data-show-hour]').click();
  assert.equal((await inspect()).ids.length,0);
  assert.equal((await inspect()).observations,0);
  assert.equal(queries.length,0);
  await page.locator('#timeline-slider').fill('72');
  await page.waitForFunction(()=>earth.forecasts.length>0);
  assert.equal((await inspect()).cutoff,start);
  assert.equal(queries.length,0);
  if(phone)await page.click('[data-mobile="events"]');
  const summary=page.locator('#window-summary');
  await summary.waitFor();
  assert.equal(await summary.locator('li').count(),(await inspect()).ids.length);
  assert.match(await summary.innerText(),/left ·/);
  assert.ok(await summary.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.evaluate(()=>earth.forecastGroup.children.filter(o=>o.userData.forecast).every(o=>{
    const u=o.material.uniforms;
    return u.remaining.value>0&&u.remaining.value<1&&u.tint.value.getHex()===(o.userData.forecast.id?0xffac4c:0xb399ff);
  })));
  if(phone){
    await page.screenshot({path:'artifacts/watch-summary-mobile.png',scale:'css'});
    await page.click('[data-mobile="earth"]');
  }
  await page.screenshot({path:'artifacts/watch-future-'+name+'.png',scale:'css'});
  if(phone)await page.click('[data-mobile="events"]');
  await summary.locator('li button').first().click();
  await page.locator('.watch-inspection').waitFor();
  await page.click('.close-selection');
  if(phone)await page.click('[data-mobile="events"]');
  await summary.locator('[data-return-live]').click();
  await summary.waitFor({state:'hidden'});
  await page.waitForFunction(()=>earth.events.length>0&&!document.body.classList.contains('replaying'));
  assert.ok(queries.length>=2);
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
