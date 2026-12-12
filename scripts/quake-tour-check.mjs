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
  const tour=page.locator('#quake-tour');
  const begin=async()=>{
   await page.selectOption('#camera-destination','tour');
   await tour.waitFor({timeout:5000});
  };
  const settled=()=>page.waitForFunction(()=>earth.selected&&!earth.targetCamera&&!earth.deepFocus);
  const button=id=>tour.locator('[data-'+id+']');
  const expected=await page.evaluate(async()=>{
    const {earthquakeStops}=await import('/quake-tour.js');
    return earthquakeStops(earth.events,earth.asOf).map(s=>s.event);
  });
  assert.ok(expected.length>=3);
  const initial=await page.evaluate(()=>{
    window.opacitySamples=[];
    const e=earth,render=e.renderer.render;
    e.renderer.render=function(scene,...args){
      if(scene===e.scene&&e.deepFocus?.revealSurface)opacitySamples.push(e.surfaceMaterial.opacity);
      return render.call(this,scene,...args);
    };
    return e.camera.position.toArray();
  });
  await begin();
  await settled();
  assert.equal(await page.evaluate(()=>earth.selected.id),expected[0].id);
  await page.screenshot({path:'artifacts/tour-'+name+'.png',scale:'css'});
  await page.waitForFunction(id=>earth.selected?.id===id,expected[1].id,{timeout:13000});
  await button('play').click();
  await settled();
  assert.equal(await page.evaluate(()=>earth.xray),expected[1].depth>300);
  assert.equal(await page.evaluate(()=>earth.focusAnnotation.sample()?.event?.id),expected[1].id);
  if(expected[1].depth>300)await page.waitForFunction(()=>earth.geology.slabGroup.visible&&!earth.geology.slabFade&&earth.geology.slabGroup.children.length);
  if(expected[1].depth>300&&expected[0].depth<=300){
    const fade=await page.evaluate(()=>[Math.max(...opacitySamples),Math.min(...opacitySamples),earth.surfaceMaterial.opacity]);
    assert.ok(fade[0]>.9&&fade[1]<.4&&fade[2]===.36);
  }
  await page.screenshot({path:'artifacts/tour-depth-'+name+'.png',scale:'css'});
  await button('next').click();
  await settled();
  assert.equal(await page.evaluate(()=>earth.selected.id),expected[2].id);
  if(expected[2].depth<=300)assert.ok(!await page.evaluate(()=>earth.geology.slabsEnabled));
  await button('close').click();
  await page.waitForFunction(()=>!earth.targetCamera);
  const restored=await page.evaluate(()=>earth.camera.position.toArray());
  assert.ok(Math.hypot(...restored.map((v,i)=>v-initial[i]))<.001);
  await begin();
  await button('next').click();
  await button('next').click();
  await button('inspect').click();
  assert.ok(await tour.isHidden());
  await page.locator('.close-selection').click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>earth.reduced,null,{timeout:4000});
  await begin();
  assert.ok(await button('play').isDisabled());
  await button('next').click();
  assert.equal(await page.evaluate(()=>earth.selected.id),expected[1].id);
  await page.keyboard.press('Escape');
  assert.ok(await tour.isHidden());
  await page.click('#expand-earth');
  await begin();
  await page.screenshot({path:'artifacts/tour-expanded-'+name+'.png',scale:'css'});
  await button('close').click();
  assert.ok(await tour.isHidden());
  await page.click('#expand-earth');
  await begin();
  await page.selectOption('#camera-destination',{label:'Americas'});
  assert.ok(await tour.isHidden());
  assert.equal(await page.evaluate(()=>earth.renderer.getContext().getError()),0);
  await begin();
  await page.evaluate(()=>earth.quakeTour.reconcile(earth.events.filter(e=>e.id!==earth.selected.id)));
  assert.ok(await tour.isHidden());
  assert.ok(!await page.evaluate(()=>earth.selected));
  if(phone){
    await page.setViewportSize({width:690,height:320});
    await begin();
    await page.screenshot({path:'artifacts/tour-landscape.png',scale:'css'});
    await button('next').click();
    await button('close').click();
  }
  assert.deepEqual(errors,[]);
  console.log(name,'tour passed');
 }finally{await browser.close();}
}
