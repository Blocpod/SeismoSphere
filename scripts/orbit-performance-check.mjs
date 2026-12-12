import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';

const require=createRequire(import.meta.url);
const {chromium,webkit}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
await mkdir('artifacts',{recursive:true});
for(const phone of [false,true]){
 const name=phone?'webkit-mobile':'edge-desktop';
 const browser=phone?await webkit.launch():await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage(phone?
   {viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:
   {viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
   Earth.prototype.animate=function(...args){
    window.globeCheck=this;Earth.prototype.animate=animate;
    return animate.apply(this,args);
   };
  });
  await page.waitForFunction(()=>{
   const e=window.globeCheck;
   return e?.points&&e.oceanDepth.value&&e.night.image&&e.surfaceMaterial.map.image&&
    e.clouds.material.uniforms.cloudMap.value.image&&!document.querySelector('#refresh').disabled;
  },null,{timeout:60000});
  const result=await page.evaluate(async()=>{
   const e=window.globeCheck,r=e.renderer;
   const dimensions=()=>[r.domElement.width,r.domElement.height];
   const original=dimensions();
   e.controls.autoRotate=true;e.controls.autoRotateSpeed=3;
   async function measure(adaptive){
    e.adaptiveMotion=adaptive;
    const times=[];
    for(let i=0;i<30;i++){
     await new Promise(requestAnimationFrame);
     if(i>=8)times.push(performance.now());
    }
    const intervals=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b);
    return {ms:Math.round(intervals[10]*10)/10,light:e.lightGlass??false,
     buffer:dimensions(),calls:r.info.render.calls,triangles:r.info.render.triangles};
   }
   const full=await measure(false),adaptive=await measure(true);
   e.controls.autoRotate=false;
   return {original,full,adaptive,events:e.events.length};
  });
  assert.deepEqual(result.full.buffer,result.original);
  assert.deepEqual(result.adaptive.buffer,result.original);
  assert.equal(result.full.light,false);
  await page.waitForFunction(()=>!document.body.classList.contains('orbit-glass'),null,{timeout:5000});
  await page.screenshot({path:'artifacts/orbit-'+name+'.png'});
  await page.locator('#layers-open').click();
  for(const enabled of [false,true]){
   await page.locator('#clouds-toggle').click();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   const state=await page.evaluate(()=>{
    const e=window.globeCheck,u=e.halo.material.uniforms;
    return {visible:e.clouds.visible,shadow:u.cloudShadow.value,
      map:u.cloudMap.value===e.clouds.material.uniforms.cloudMap.value,
      sun:u.sunDirection.value===e.localSun.value};
   });
   assert.deepEqual(state,{visible:enabled,shadow:Number(enabled),map:true,sun:true});
  }
  const toggle=page.locator('#adaptive-toggle');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>localStorage.getItem('seismosphere-adaptive')),'off');
  await page.waitForFunction(()=>document.querySelector('#adaptive-toggle').parentElement.textContent.includes(' fps'));
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>window.globeCheck.renderer.getContext().getError()),0);
  assert.deepEqual(errors,[]);
  console.log(name,JSON.stringify(result));
 }finally{await browser.close();}
}
