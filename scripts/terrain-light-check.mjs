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
  const d=page.locator('#terrain-inspector'),sun=d.locator('[data-light]'),orbit=d.locator('[data-orbit-light]');
  const bearing=d.locator('[data-bearing]'),angle=d.locator('[data-angle]');
  async function open(mode){
   await page.evaluate(async mode=>{
     const {openTerrain}=await import('/terrain-inspector.js');
     const {volcanoTerrainCenter}=await import('/terrain-profile.js');
     const data=await (await fetch('/api/volcano-status')).json();
     const now=Date.now();
     const center=volcanoTerrainCenter('status',data.volcanoes.find(v=>v.name.includes('Rainier')),data,now);
     if(!center)throw Error('Missing USGS volcano record');
     earth.scientific=mode==='scientific';earth.reduced=mode==='reduced';
     openTerrain(earth,center,earth.events,now);
   },mode);
   await d.locator('.terrain-view canvas').first().waitFor();
   await d.locator('.terrain-loading').waitFor({state:'hidden'});
  }
  async function close(){
   await d.locator('header button').click();
   await d.waitFor({state:'detached'});
  }
  // A flat receiver isolates shadows from the normal-based slope shading.
  const samples=await page.evaluate(async()=>{
   const THREE=await import('three'),{terrainLight}=await import('/terrain-light.js');
   const plan={stride:33,steps:32,spacing:1},heights=new Float32Array(33**2);
   const terrain=new THREE.PlaneGeometry(32,32,32,32).rotateX(-Math.PI/2);
   terrain.setAttribute('color',new THREE.BufferAttribute(new Float32Array(heights.length*3).fill(.4),3));
   const root=document.createElement('div');
   root.innerHTML='<button data-light></button><section class="terrain-light"><input data-bearing type="range" max="359"><output></output><input data-angle type="range"><output></output><button data-orbit-light></button></section>';
   const controller=new AbortController();
   for(let i=0;i<33;i++){
     const index=i+22*33;
     heights[index]=4000;terrain.attributes.position.setY(index,4);
   }
   terrain.computeVertexNormals();
   const light=terrainLight({plan,heights,terrain,find:s=>root.querySelector(s),signal:controller.signal,render(){}});
   const renderer=new THREE.WebGLRenderer(),target=new THREE.WebGLRenderTarget(65,65);
   const camera=new THREE.OrthographicCamera(-16,16,16,-16,.1,50);
   camera.position.set(0,25,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);
   const scene=new THREE.Scene();scene.add(new THREE.Mesh(terrain,light.material));
   renderer.setRenderTarget(target);
   const read=(end,angle)=>{
     const input=root.querySelector('[data-bearing]');input.value=angle;input.oninput();
     light.cut(end,1);terrain.setDrawRange(0,32*end*6);
     renderer.render(scene,camera);
     const pixel=new Uint8Array(4);
     renderer.readRenderTargetPixels(target,32,32,1,1,pixel);
     return pixel[1];
   };
   const values=[read(32,180),read(19,180),read(32,0)];
   controller.abort();terrain.dispose();light.material.dispose();target.dispose();renderer.dispose();
   return values;
  });
  console.log(name,'shadow, after cut, reversed light',samples);
  assert.ok(samples[1]>samples[0]+25&&Math.abs(samples[1]-samples[2])<3);
  await open('cinematic');
  await sun.click();
  assert.ok(await orbit.isVisible());
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const source=await d.locator('.terrain-source').textContent();
  const snapshot=async()=> 'data:image/png;base64,'+(await d.locator('.terrain-view').screenshot({scale:'css'})).toString('base64');
  const first=await snapshot();
  await page.screenshot({path:'artifacts/terrain-light-'+name+'.png'});
  await bearing.fill('130');
  const second=await snapshot();
  const changed=await page.evaluate(async urls=>{
    const canvas=document.createElement('canvas');
    canvas.width=160;canvas.height=90;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const pixels=[];
    for(const src of urls){
      const image=new Image();image.src=src;await image.decode();
      ctx.drawImage(image,0,0,160,90);
      pixels.push(ctx.getImageData(0,0,160,90).data);
    }
    return pixels[0].filter((v,i)=>i%4===1&&Math.abs(v-pixels[1][i])>12).length;
  },[first,second]);
  console.log(name,changed,'changed samples',errors);
  assert.ok(changed>180);
  assert.equal(await d.locator('.terrain-source').textContent(),source);
  await angle.fill('4');
  await orbit.click();
  await page.waitForFunction(()=>document.querySelector('[data-bearing]').valueAsNumber>=134);
  await orbit.click();
  assert.equal(await orbit.getAttribute('aria-pressed'),'false');
  await d.locator('[data-home]').click();
  assert.equal(await bearing.inputValue(),'310');
  assert.equal(await angle.inputValue(),'16');
  await orbit.click();
  await sun.click();
  assert.equal(await orbit.getAttribute('aria-pressed'),'false');
  await close();
  await open('reduced');
  await sun.click();
  assert.ok(await orbit.isHidden());
  await angle.fill('42');
  await close();
  await open('scientific');
  assert.ok(await sun.isHidden());
  assert.match(await d.locator('.terrain-count').textContent(),/True scale/);
  await close();
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
