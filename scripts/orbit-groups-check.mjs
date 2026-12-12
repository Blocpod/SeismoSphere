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
  const wait=()=>page.waitForFunction(()=>!window.earth.targetCamera);
  await page.waitForFunction(()=>earth.oceanDepth.value&&earth.night.image&&earth.cinematicMaterial.map.image&&earth.clouds.material.uniforms.cloudMap.value.image);
  await page.screenshot({path:'artifacts/launch-groups-'+name+'.png',scale:'css'});
  await page.evaluate(()=>earth.focus({lat:12,lon:-95},earth.baseDistance,false,{regional:true}));
  await wait();
  const groups=page.locator('.magnitude-labels button[data-group]:visible');
  console.log(name,await groups.allTextContents(),errors);
  await page.screenshot({path:'artifacts/groups-'+name+'.png',scale:'css'});
  assert.ok(await groups.count());
  const button=groups.first();
  const before=await button.evaluate(b=>({zoom:earth.camera.position.length(),ids:b.members.map(i=>earth.points.userData.events[i].id),time:earth.asOf}));
  await button.click();
  const panel=page.locator('.orbit-group');
  await panel.waitFor();
  await wait();
  const select=panel.locator('select');
  const after=await select.evaluate(s=>({zoom:earth.camera.position.length(),ids:[...s.options].map(o=>o.textContent.split(' · ').at(-1)),time:earth.asOf}));
  assert.ok(after.zoom<before.zoom);
  assert.equal(before.time,after.time);
  assert.deepEqual(before.ids.sort(),after.ids.sort());
  assert.ok(await page.locator('.orbit-target').isVisible());
  await page.waitForFunction(()=>earth.relief.regional.uniforms.regionalMix.value>.95||earth.relief.regional.failed||earth.camera.position.length()>1.5,null,{timeout:15000});
  await page.screenshot({path:'artifacts/group-zoom-'+name+'.png',scale:'css'});
  await panel.locator('[data-back]').click();
  await wait();
  assert.ok(Math.abs(await page.evaluate(()=>earth.camera.position.length())-before.zoom)<.00001);
  await groups.first().click();
  await wait();
  await select.selectOption({index:2});
  const id=await select.evaluate(s=>s.selectedOptions[0].textContent.split(' · ').at(-1));
  await page.evaluate(()=>{
   const e=earth;
   e.setEvents([...e.events].reverse(),e.asOf);
   e.surfaceMarkers.update();
  });
  assert.equal(await select.evaluate(s=>s.selectedOptions[0].textContent.split(' · ').at(-1)),id);
  await panel.locator('[data-volume]').click();
  const terrain=page.locator('#terrain-inspector');
  await terrain.locator('.terrain-picked').waitFor();
  assert.ok((await terrain.locator('.terrain-picked').textContent()).includes(id));
  assert.equal(await terrain.locator('.terrain-picker option').count(),before.ids.length+1);
  const download=page.waitForEvent('download');
  await terrain.locator('.cluster-chart button').click();
  const file=await download;
  const snapshot=JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(),'utf8'));
  assert.equal(snapshot.schema,'seismosphere.overlap.v1');
  assert.equal(snapshot.asOf,before.time);
  assert.deepEqual(snapshot.events.map(e=>e.id).sort(),before.ids);
  await terrain.locator('.terrain-sequence input').press('Home');
  assert.ok(await terrain.locator('.terrain-picker option').count()<before.ids.length+1);
  await terrain.locator('[data-all]').click();
  await page.screenshot({path:'artifacts/overlap-replay-'+name+'.png',scale:'css'});
  await terrain.locator('header button').click();
  await panel.locator('[data-inspect]').click();
  await page.locator('#point-choices').waitFor({state:'attached'});
  assert.equal(await page.locator('#point-choices select').inputValue(),id);
  assert.ok(await panel.isHidden());
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
