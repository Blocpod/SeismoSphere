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
  page.setDefaultTimeout(12000);
  const picker=page.locator('#sequence-picker'),hud=page.locator('#sequence-hud');
  const open=async()=>{
    await page.click('#timeline-open');
    await page.click('#time-sequences');
    await picker.waitFor();
    assert.equal(await picker.locator('.sequence-grid button').count(),6);
    assert.ok(await page.locator('#time-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  await open();
  await page.screenshot({path:'artifacts/sequence-picker-'+name+'.png',scale:'css'});
  const step=await page.locator('#time-step').inputValue();
  const queryStart=queries.length;
  await page.click('#sequence-play');
  await hud.waitFor();
  const t=Date.parse('2011-03-04T00:00Z');
  const frame=async time=>{
    await page.waitForFunction(time=>earth.asOf===time&&!earth.targetCamera&&document.querySelector('#frame-cover').hidden,time,{timeout:30000});
    const result=await page.evaluate(()=>({
      last:Math.max(...earth.events.map(e=>e.time)),source:Math.max(...earth.fieldDrafts.flatMap(f=>f.sourceEvents.map(s=>s.time))),
      now:earth.watchDisplayTime,peak:document.querySelector('#sequence-hud [data-peak]').innerText,
      error:earth.renderer.getContext().getError()
    }));
    assert.equal(result.now,time);
    assert.ok(result.last<=time&&result.source<=time);
    assert.equal(result.error,0);
    return result;
  };
  assert.equal((await frame(t)).peak,'M —');
  assert.equal(await page.locator('#play').getAttribute('aria-label'),'Pause timeline');
  await page.click('#play');
  assert.ok(queries.slice(queryStart).every(url=>Number(new URL(url).searchParams.get('asOf'))<=t));
  assert.equal(await page.locator('#time-step').inputValue(),'24');
  await page.locator('#timeline-slider').fill('168');
  assert.doesNotMatch((await frame(t+7*86400000)).peak,/9\.1/);
  await page.click('#play');
  await page.waitForFunction(()=>earth.asOf===Date.parse('2011-03-12T00:00Z'),null,{timeout:20000});
  await page.click('#play');
  const main=await frame(t+8*86400000);
  assert.match(main.peak,/9\.1/);
  const crowd=await page.evaluate(()=>[...earth.points.geometry.attributes.compact.array]);
  assert.ok(crowd.some(v=>v<.5)&&crowd.every(v=>v>0&&v<=1));
  await page.screenshot({path:'artifacts/sequence-earth-'+name+'.png',scale:'css'});
  await hud.locator('[data-peak]').click();
  await page.waitForFunction(()=>earth.selected?.mag===9.1);
  await page.click('.close-selection');
  let resume;
  const gate=new Promise(resolve=>{resume=resolve;});
  await page.route('**/api/analysis?*',async route=>{await gate;await route.continue();},{times:1});
  await page.locator('#timeline-slider').fill('0');
  await page.locator('#frame-cover').waitFor();
  assert.equal(await page.locator('#globe').evaluate(el=>getComputedStyle(el).visibility),'hidden');
  resume();
  assert.equal((await frame(t)).peak,'M —');
  if(!phone){
    const presets=await page.evaluate(async()=>(await import('/sequences.js')).sequences);
    for(const [i,s] of presets.entries()){
      if(!i)continue;
      await open();
      await picker.locator('.sequence-grid button').nth(i).click();
      await page.click('#sequence-start');
      await frame(s.start);
      await page.locator('#timeline-slider').fill('192');
      assert.match((await frame(s.start+8*86400000)).peak,/^M[789]\./);
    }
  }
  await open();
  await picker.locator('.sequence-grid button').nth(1).click();
  await page.check('#sequence-strict');
  await page.click('#sequence-start');
  const strict=await frame(Date.parse('2004-12-19T00:00Z'));
  assert.equal(strict.last,-Infinity);
  assert.equal(strict.peak,'M —');
  await page.click('#go-live');
  await page.waitForFunction(()=>document.querySelector('#sequence-hud').hidden&&earth.asOf>Date.now()-3600000&&!document.querySelector('#workspace').hasAttribute('data-rewinding'));
  assert.equal(await page.locator('#time-step').inputValue(),step);
  assert.deepEqual(errors,[]);
  console.log(name,'replay, rewind, strict and live passed');
 }finally{await browser.close();}
}
