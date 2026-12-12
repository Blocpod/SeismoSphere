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
  await page.waitForFunction(()=>[earth.volcanoActivity,earth.weeklyVolcanoes,earth.nasaVolcanoes].every(l=>l.eligible()&&l.group.visible));
  const match=await page.evaluate(()=>{
    const site=earth.volcanoActivity.displayed.find(v=>v.number&&earth.weeklyVolcanoes.displayed.some(w=>w.number===v.number&&w.lat===v.lat&&w.lon===v.lon));
    if(!site)throw Error('Need coincident USGS and weekly volcano markers.');
    earth.focus(site,1.55,false,{regional:true});return site;
  });
  await page.waitForFunction(()=>!earth.targetCamera);
  const point=await page.evaluate(v=>{
    const e=earth,p=e.camera.position.clone().setFromSphericalCoords(1.015,(90-v.lat)*Math.PI/180,(90+v.lon)*Math.PI/180).project(e.camera);
    const rect=e.renderer.domElement.getBoundingClientRect();
    return {x:rect.left+(1+p.x)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2};
  },match);
  await page.screenshot({path:'artifacts/volcano-site-'+name+'.png',scale:'css'});
  if(phone)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
  const d=page.locator('#volcano-directory');
  console.log(name,match.name,await page.locator('dialog[open]').evaluateAll(arr=>arr.map(d=>d.id)),errors);
  await d.waitFor({timeout:6000});
  async function loaded(){
    await page.waitForFunction(()=>document.querySelector('.vd-block small').textContent.includes('104 km'),null,{timeout:12000});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  }
  await loaded();
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const chosen=d.locator('.vd-card[aria-pressed=true]');
  assert.equal(await chosen.getAttribute('data-kind'),'status');
  assert.ok((await chosen.textContent()).includes(match.alertLevel));
  const sample=async()=>page.evaluate(async url=>{
    const image=new Image();image.src=url;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=40;canvas.height=20;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,40,20);
    const px=ctx.getImageData(0,0,40,20).data;
    return Array.from(px).filter((_,i)=>i%4===0&&i>640&&i<2560);
  },'data:image/png;base64,'+(await d.locator('.vd-block').screenshot()).toString('base64'));
  const initial=await sample();
  await page.screenshot({path:'artifacts/volcano-directory-'+name+'.png',scale:'css'});
  await d.locator('.vd-card[data-kind=weekly]').click();
  await loaded();
  assert.equal(await chosen.getAttribute('data-kind'),'weekly');
  await d.locator('.vd-block canvas').first().press('ArrowLeft');
  if(phone)await d.locator('[data-sites]').click();
  const number=await page.evaluate(()=>earth.nasaVolcanoes.displayed.find(v=>v.number&&earth.weeklyVolcanoes.displayed.some(w=>w.number===v.number))?.number);
  assert.ok(number,'Need NASA and weekly records sharing a GVP number');
  await d.locator('input').fill(String(number));
  await d.locator('.vd-row').first().click();
  await loaded();
  await page.screenshot({path:'artifacts/volcano-nasa-'+name+'.png',scale:'css'});
  const changed=await sample();
  assert.ok(changed.filter((x,i)=>Math.abs(x-initial[i])>20).length>45,'Terrain did not visibly change');
  await d.locator('.vd-card[data-kind=nasa]').click();
  await d.locator('.vd-actions .secondary').click();
  await page.locator('#nasa-volcanoes-dialog[open]').waitFor();
  assert.equal(await page.evaluate(()=>earth.nasaVolcanoes.selected.number),number);
  await page.keyboard.press('Escape');
  if(phone)await page.click('[data-mobile="events"]');
  await page.click('#volcano-directory-open');
  await d.locator('input').fill(String(match.number));
  await d.locator('.vd-row').first().click();
  await d.locator('.vd-actions .primary').click();
  await page.waitForFunction(()=>earth.volcanoFocus&&!earth.targetCamera);
  assert.equal(await page.evaluate(()=>earth.volcanoFocus.record.id),match.id);
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
