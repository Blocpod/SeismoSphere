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
  await page.waitForFunction(()=>window.earth.corridors?.group.visible,null,{timeout:15000});
  const info=await page.evaluate(()=>{
   const layer=earth.corridors;
   return [layer.version,layer.evidence().createdAt,layer.group.children.length,document.querySelector('#scene-layer-summary').textContent];
  });
  console.log(name,info);
  await page.screenshot({path:'artifacts/corridors-'+name+'.png'});
  await page.evaluate(()=>document.querySelector('#layers-panel').showPopover());
  const toggle=page.locator('#corridors-toggle');
  await toggle.click({timeout:4500});
  assert.equal(await page.evaluate(()=>earth.corridors.group.visible),false);
  await toggle.click();
  await page.click('#corridors-open',{timeout:4500});
  const dialog=page.locator('#corridor-dialog');
  await dialog.locator('select').selectOption({index:1});
  assert.ok((await dialog.innerText()).includes(info[0].slice(0,12)));
  assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  await page.screenshot({path:'artifacts/corridors-detail-'+name+'.png'});
  await dialog.locator('.primary').click();
  assert.ok(await page.evaluate(()=>earth.corridors.group.children[1].userData.inspection));
  const checks=await page.evaluate(async()=>{
   const layer=earth.corridors,network=layer.evidence();
   earth.scientific=true;layer.sync();const off=!layer.group.visible;
   earth.scientific=false;layer.sync();
   await layer.load(null,network);
   const blank=!layer.group.visible&&!layer.group.children.length&&!layer.evidence();
   await layer.load(network.version,network);
   return [off,blank,layer.group.visible];
  });
  assert.deepEqual(checks,[true,true,true]);
  await page.selectOption('#camera-destination',{label:'Americas'});
  await page.waitForFunction(()=>!earth.targetCamera);
  await page.screenshot({path:'artifacts/corridors-americas-'+name+'.png',scale:'css'});
  // Regional zoom separates the path from 44px observation targets.
  await page.evaluate(()=>earth.focus({lat:-35,lon:-72},1.55,false,{regional:true}));
  await page.waitForFunction(()=>!earth.targetCamera);
  const hit=await page.evaluate(async()=>{
   const {Vector3}=await import('/vendor/three.module.js'),e=earth;
   const rect=e.container.getBoundingClientRect(),v=new Vector3();
   const line=e.corridors.group.children.find(l=>l.userData.corridor.id==='ANDES');
   if(!line)return null;
   const pos=line.geometry.attributes.position;
   for(let i=pos.count-2;i>=0;i-=2){
    v.fromBufferAttribute(pos,i).project(e.camera);
    const clientX=Math.round(rect.left+(v.x+1)*rect.width/2),clientY=Math.round(rect.top+(1-v.y)*rect.height/2);
    if(document.elementFromPoint(clientX,clientY)!==e.renderer.domElement)continue;
    const pointer={clientX,clientY,pointerType:'touch'};
    if(!e.nearestEarthquake(pointer,rect)&&!e.nearestVolcano(pointer))return {clientX,clientY};
   }
  });
  assert.ok(hit,'A pickable Andes corridor is visible');
  await (phone?page.touchscreen.tap(hit.clientX,hit.clientY):page.mouse.click(hit.clientX,hit.clientY));

  await dialog.waitFor({state:'visible',timeout:4000});
  assert.equal(await dialog.locator('select').inputValue(),'ANDES');
  assert.equal(await page.evaluate(()=>earth.renderer.getContext().getError()),0);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}
