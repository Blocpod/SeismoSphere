import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';

const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
await mkdir('artifacts',{recursive:true});
const browser=await chromium.launch({channel:'msedge'});
try{
 const page=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2});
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
 await page.waitForFunction(()=>window.earth?.surfaceMarkers?.rings?.length&&!document.querySelector('#refresh').disabled);
 const session=await page.context().newCDPSession(page);
 const hit=await page.evaluate(()=>{
   const e=earth,rect=e.renderer.domElement.getBoundingClientRect();
   for(const p of e.surfaceMarkers.rings){
     const x=Math.round(rect.left+p.x),y=Math.round(rect.top+p.y);
     if(document.elementFromPoint(x,y)!==e.renderer.domElement)continue;
     const tap={clientX:x,clientY:y,pointerType:'touch'};
     const hit=e.nearestEarthquake(tap,rect);
     if(!hit||e.nearestVolcano(tap,hit.distance))continue;
     return {x,y,id:hit.event.id,place:hit.event.place,camera:e.camera.position.toArray()};
   }
   throw Error('Need one unobstructed event in the Pacific');
 });
 const tip=page.locator('.globe-readout');
 const touch=(type,dx=0)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:hit.x+dx,y:hit.y}]});
 await touch('touchStart');
 await tip.waitFor({timeout:4500});
 assert.equal(await tip.locator('strong').textContent(),hit.place);
 await touch('touchEnd');
 await page.waitForTimeout(150);
 await page.screenshot({path:'artifacts/globe-touch.png',scale:'css'});
 assert.deepEqual(await page.evaluate(()=>earth.camera.position.toArray()),hit.camera);
 assert.ok(await page.evaluate(()=>!earth.selected));
 assert.ok(await tip.isVisible());
 const box=await tip.boundingBox();
 assert.ok(box.x>=0&&box.x+box.width<=360&&box.y>60&&box.y+box.height<hit.y+240);
 await page.touchscreen.tap(hit.x,hit.y);
 await page.waitForFunction(id=>earth.selected?.id===id,hit.id,{timeout:5000});
 assert.ok(await tip.isHidden());
 assert.deepEqual(errors,[]);
 console.log('Hold, release and tap passed',hit.place);
}finally{await browser.close();}
