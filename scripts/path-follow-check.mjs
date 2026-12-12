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
  await page.waitForFunction(()=>window.earth.corridors?.group.visible);
  const panel=page.locator('.flight-panel'),slider=panel.locator('input');
  await page.evaluate(()=>document.querySelector('#layers-panel').showPopover());
  await page.click('#corridors-open');
  await page.selectOption('#corridor-dialog select','ALEUT');
  await page.click('#corridor-fly');
  await panel.waitFor({timeout:5000});
  await page.waitForFunction(()=>earth.flight.evidence()?.km>1,null,{timeout:14000});
  await page.click('#flight-pause');
  const get=()=>page.evaluate(()=>earth.flight.evidence());
  const info=await get();
  assert.equal(info.corridor,'ALEUT');
  assert.ok(info.km>0&&info.km<info.totalKm);
  assert.ok(await page.evaluate(()=>earth.flight.moving===false));
  await slider.fill(String(Math.round(info.totalKm*.51)));
  const mid=await get();
  assert.ok(Math.abs(mid.km/info.totalKm-.51)<.002);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const geometry=await page.evaluate(()=>{
   const pos=earth.flightCursor.position.clone().project(earth.camera);
   const rect=earth.container.getBoundingClientRect();
   const x=(pos.x+1)*rect.width/2+rect.left,y=(1-pos.y)*rect.height/2+rect.top;
   return {x,y,top:document.querySelector('.flight-panel').getBoundingClientRect().top,
    visible:document.elementFromPoint(x,y)===earth.renderer.domElement,overflow:document.querySelector('.flight-panel').scrollWidth-document.querySelector('.flight-panel').clientWidth,
    angle:earth.camera.position.angleTo(earth.flightCursor.position),fraction:earth.flightLine.material.uniforms.travel.value};
  });
  console.log(name,mid,geometry);
  await page.screenshot({path:'artifacts/flight-'+name+'.png',scale:'css'});
  assert.ok(geometry.angle<.0001&&Math.abs(geometry.fraction-.51)<.002);
  assert.ok(geometry.visible&&geometry.overflow<=1);
  if(phone)assert.ok(geometry.top-geometry.y>45);
  await page.click('#flight-prev');
  assert.ok((await get()).km<mid.km);
  await page.click('#flight-next');
  assert.ok((await get()).km>mid.km);
  await page.click('#flight-stop');
  assert.equal(await get(),null);
  assert.equal(await page.evaluate(()=>earth.travelGroup.children.length),0);
  if(phone)await page.click('[data-mobile="watches"]');
  await page.locator('.forecast-row').first().click();
  await page.click('#watch-flight');
  assert.equal(await page.locator('#selection').isVisible(),false);
  await page.click('#flight-pause');
  await page.click('#flight-next');
  assert.match(await page.innerText('#flight-progress'),/Stop 2 of/);
  await page.click('#flight-stop');
  await page.locator('#selection .watch-inspection').waitFor({timeout:4000});
  await page.click('#watch-flight');
  await page.waitForFunction(()=>earth.flight.evidence()?.km>0);
  await page.selectOption('#flight-rate','2');
  await page.waitForFunction(()=>{
    const f=earth.flight.evidence();return f&&f.km===f.totalKm;
  },null,{timeout:30000});
  assert.equal(await page.innerText('#flight-next'),'Restart');
  await page.click('#flight-next');
  await page.click('#flight-pause');
  assert.equal((await get()).km,0);
  await page.click('#flight-stop');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}
