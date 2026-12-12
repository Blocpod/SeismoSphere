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
   await page.goto('http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
   await page.evaluate(async()=>{
     const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
     Earth.prototype.animate=function(...args){
       window.earth=this;Earth.prototype.animate=animate;return animate.apply(this,args);
     };
   });
   await page.waitForFunction(()=>window.earth?.points&&!document.querySelector('#refresh').disabled,null,{timeout:90000});
   page.setDefaultTimeout(15000);
   if(phone)await page.click('[data-mobile=watches]');
   await page.click('#field-preview');
   const dialog=page.locator('#field-explorer');
   await dialog.locator('[data-hours="24"]').click();
   await page.waitForFunction(()=>earth.fieldReference?.hours===24);
   assert.equal(await page.evaluate(()=>earth.presentationEvidence().hypothesisField.comparison.hours),24);
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert.match(await dialog.locator('.field-pair').innerText(),/Earlier .* → Current/);
   const shift=dialog.locator('[data-shift]:enabled').first();
   const number=(await shift.innerText()).split(' ').at(-1);
   await shift.click();
   assert.equal(await dialog.locator('.field-total strong').innerText(),number);
   await page.screenshot({path:'artifacts/field-history-'+name+'.png'});
   await dialog.locator('[data-show]').click();
   await page.waitForSelector('.field-pin:not([hidden])');
   await page.waitForTimeout(900);
   assert.match(await page.locator('.field-pin').innerText(),/Δ/);
   await page.screenshot({path:'artifacts/field-globe-'+name+'.png'});
   assert.equal(await page.evaluate(()=>earth.renderer.getContext().getError()),0);
   assert.equal(await page.evaluate(()=>earth.field.material.uniforms.shimmer.value),!phone);
   if(!phone){
     const before=await page.evaluate(()=>earth.fieldReference.analysisId);
     await page.click('#refresh');
     await page.waitForFunction(id=>earth.fieldReference?.hours===24&&earth.fieldReference.analysisId!==id&&
       !document.querySelector('#refresh').disabled,before,{timeout:90000});
     assert.match(await page.locator('.field-pin').innerText(),/24h Δ/);
   }
   await page.locator('.field-pin button').first().click();
   const at=await page.evaluate(()=>earth.fieldReference.asOf);
   await dialog.locator('[data-earlier]').click();
   await page.waitForFunction(at=>earth.watchDisplayTime===at&&!earth.fieldReference,at);
   assert.deepEqual(errors,[]);
   console.log(name,'OK',number,new Date(at).toISOString());
 }finally{await browser.close();}
}
