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
   {viewport:{width:320,height:690},reducedMotion:"reduce",deviceScaleFactor:2,isMobile:true,hasTouch:true}:
   {viewport:{width:1440,height:960}});
  page.setDefaultTimeout(11000);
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


  if(phone)await page.click('[data-mobile=watches]');
  await page.locator('#branch-sources').waitFor();
  const source=await page.evaluate(()=>{
    const id=document.querySelector('#branch-sources').options[1].value;
    return {id,keys:earth.forecasts.filter(f=>f.sources.includes(id)).map(f=>f.key)};
  });
  await page.screenshot({path:'artifacts/branch-start-'+name+'.png',scale:'css'});
  await page.selectOption('#branch-sources',source.id);
  const ready=()=>page.waitForFunction(()=>earth.branchView&&!earth.targetCamera&&!earth.routeHighlights.length&&document.querySelector('.branch-map button:not([hidden])'));
  await ready();
  if(!phone)await page.waitForFunction(()=>earth.forecastGroup.children.some(c=>c.material.uniforms?.arrivalLight?.value>.3));
  const pins=page.locator('.branch-map button:visible');
  const rows=page.locator('.branch-rows button');
  await page.screenshot({path:'artifacts/branch-'+name+'.png',scale:'css'});
  const targets=await page.evaluate(()=>earth.presentationEvidence().branchComparison.targets);
  console.log(name,targets.length,await pins.count(),'pins',errors);
  assert.deepEqual(targets.map(t=>t.key).sort(),source.keys.sort());
  assert.equal(await rows.count(),targets.length);
  assert.equal(await pins.count(),targets.length);
  assert.ok(await page.locator('#selection').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const positions=await pins.evaluateAll(els=>els.map(el=>{
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return [x,y,document.elementFromPoint(x,y)===el];
  }));
  for(const [i,[x,y,visible]] of positions.entries()){
    assert.ok(visible,JSON.stringify(positions));
    for(const [u,v] of positions.slice(i+1))assert.ok(Math.hypot(x-u,y-v)>=43.9);
  }
  assert.equal(await page.evaluate(()=>earth.points.material.uniforms.branchMode.value),true);
  if(phone){
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>earth.container.clientWidth===844&&earth.branchView);
    await page.click('.branch-list [data-fit]');
    await ready();
    await page.screenshot({path:'artifacts/branch-landscape.png',scale:'css'});
    assert.ok(await pins.count()>=2);
    await page.setViewportSize({width:320,height:690});
    await page.waitForFunction(()=>earth.container.clientWidth===320&&earth.branchView);
    await page.click('.branch-list [data-fit]');
    await ready();
  }
  const table=page.locator('.branch-factors');
  await table.waitFor({state:'attached'});
  assert.equal(await table.locator('thead th').count(),targets.length+1);
  if(await table.locator('button').isVisible()){
    const count=await table.locator('tbody tr').count();
    await table.locator('button').click();
    assert.ok(await table.locator('tbody tr').count()>count);
    await table.locator('button').click();
  }
  await rows.first().focus();
  assert.equal(await page.evaluate(()=>earth.branchView.evidence().highlight),1);
  await page.click('.branch-list [data-back]');
  await page.waitForFunction(()=>!earth.branchView&&earth.selected&&earth.depthFrame?.event===earth.selected);
  await page.click('#source-paths [data-compare]');
  await ready();
  const index=Number(await pins.first().textContent())-1;
  await pins.first().click();
  await page.locator('.watch-inspection').waitFor();
  assert.equal(await page.evaluate(()=>earth.watchInspection.forecast.key),targets[index].key);
  assert.equal(await page.locator('.branch-map,.branch-list').count(),0);
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
