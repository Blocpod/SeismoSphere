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
  await page.waitForFunction(()=>!document.querySelector('#swarm-open').hidden);
  if(phone)await page.click('[data-mobile="events"]');
  await page.click('#swarm-open');
  const entries=page.locator('.cluster-list button');
  await entries.first().waitFor();
  await page.screenshot({path:'artifacts/cluster-list-'+name+'.png'});
  const response=page.waitForResponse(r=>r.url().includes('/api/swarm?'));
  await entries.first().click();
  const snapshot=await (await response).json();
  const count=snapshot.events.length;
  const d=page.locator('#terrain-inspector');
  await page.waitForFunction(()=>{const e=document.querySelector('.swarm-terrain .terrain-loading');return e&&(e.hidden||e.textContent.includes('unavailable'));});
  console.log(name,count,await d.locator('.terrain-loading').textContent(),errors);
  await page.screenshot({path:'artifacts/swarm-'+name+'.png'});
  const picker=d.locator('.terrain-picker option');
  assert.equal(await picker.count(),count+1);
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await d.locator('.terrain-source').isHidden());
  await d.locator('.terrain-picker').selectOption({index:1});
  assert.ok(await d.locator('.terrain-picked').isVisible());
  await d.locator('.terrain-picker').selectOption({index:0});
  await d.locator('[data-focus]').click();
  await page.screenshot({path:'artifacts/swarm-focus-'+name+'.png'});
  await d.locator('.cluster-chart canvas').click({position:{x:72,y:20}});
  assert.ok(await picker.count()<count+1);
  await d.locator('[data-all]').click();
  assert.equal(await picker.count(),count+1);
  const play=d.locator('[data-play]');
  if(await play.isVisible()){
   await play.click();
   await page.waitForFunction(()=>document.querySelector('.terrain-picker').length<10);
   await play.click();
  }
  const download=page.waitForEvent('download');
  await d.locator('.cluster-chart button').click();
  const file=await download;
  assert.deepEqual(JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(),'utf8')),snapshot);
  await d.locator('[data-cut]').click();
  assert.ok(await picker.count()<count+1);
  await d.locator('[data-home]').click();
  assert.equal(await picker.count(),count+1);
  await d.locator('header button').click();
  await page.click('#swarm-browser header button');
  assert.equal(await page.evaluate(()=>window.earth.terrainOpen),false);
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
