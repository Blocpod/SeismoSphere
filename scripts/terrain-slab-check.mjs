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
  const info=await page.evaluate(async()=>{
    const src=earth.slabSurfaces, {regions}=await src.manifest();
    const {compareSlabDepth,slabGridPoint}=await import('/slab-surface-geometry.js');
    const cache={};
    for(const e of earth.events.filter(e=>e.type==='earthquake'&&e.depth>60).sort((a,b)=>b.depth-a.depth)){
     for(const r of regions.filter(r=>slabGridPoint(r,e))){
      const grid=cache[r.id]??=await src.readGrid(r);
      const result=compareSlabDepth(r,grid,e);
      if(result&&result.depthKm<e.depth+20){
       earth.onSelect(e);return {event:e.id,place:e.place,depth:e.depth,expected:result.depthKm.toFixed(1),within:result.withinEnvelope,id:r.id};
      }
     }
    }
  });
  console.log(name,info);
  assert.ok(info,'Need an earthquake with a regular Slab2 cell');
  await page.click('#terrain-block');
  const d=page.locator('#terrain-inspector'),button=d.locator('[data-slab]'),note=d.locator('.local-slab output');
  await button.click();
  const region=d.locator('.local-slab select');
  await page.waitForFunction(()=>!!document.querySelector('.local-slab select')?.length);
  if(await region.inputValue()!==info.id)await region.selectOption(info.id);
  await page.waitForFunction(n=>document.querySelector('.local-slab output')?.textContent.includes('Slab '+n+' km'),info.expected);
  console.log(await note.textContent(),errors);
  await page.screenshot({path:'artifacts/terrain-slab-'+name+'.png'});
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const bounds=d.locator('[data-slab-bounds]');
  await bounds.click();
  assert.ok((await note.textContent()).includes(info.within?'Within ±1 SD':'Outside ±1 SD'));
  await page.screenshot({path:'artifacts/terrain-slab-bounds-'+name+'.png'});
  const source=await d.locator('.terrain-source').boundingBox(),pickerBox=await d.locator('.terrain-picker').boundingBox();
  if(pickerBox)assert.ok(source.y+source.height<=pickerBox.y||source.x+source.width<=pickerBox.x);
  await d.locator('.terrain-slice input').press('Home');
  assert.match(await note.textContent(),/Outside cut/);
  await d.locator('.terrain-slice input').press('End');
  assert.doesNotMatch(await note.textContent(),/Outside cut/);
  await page.screenshot({path:'artifacts/terrain-slab-full-'+name+'.png'});
  const picker=d.locator('.terrain-picker');
  if(await picker.isVisible()){
   await picker.selectOption({index:1});
   assert.match(await note.textContent(),/Picked quake/);
  }
  await d.locator('[data-home]').click();
  assert.ok(await note.isHidden());
  await button.click();
  await button.click();
  assert.ok(await note.isHidden());
  await d.locator('header button').click();
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
