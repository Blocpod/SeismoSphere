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
   {viewport:{width:320,height:690},isMobile:true,hasTouch:true,deviceScaleFactor:2}:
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
  page.setDefaultTimeout(15000);
  const control=page.locator('#events-in-view');
  const focus=async(lat,lon,distance)=> {
    await page.evaluate(({lat,lon,distance})=>{
      const e=globeCheck;
      e.focus({lat,lon},distance??e.baseDistance,false,{regional:!!distance});
    },{lat,lon,distance});
    await page.waitForFunction(()=>!globeCheck.targetCamera);
    await page.waitForTimeout(360);
  };
  const check=async()=>{
    const result=await page.evaluate(()=>{
      const e=globeCheck,{left,right,top,bottom}=e.labelBounds;
      const projected=e.camera.position.clone(),rows=e.points.userData.events;
      const within=rows.filter((event,i)=>{
        projected.fromBufferAttribute(e.points.geometry.attributes.position,i);
        if(projected.dot(e.camera.position)<=projected.lengthSq())return false;
        projected.project(e.camera);
        const x=(1+projected.x)*e.renderWidth/2,y=(1-projected.y)*e.renderHeight/2;
        return x>=left&&x<=right&&y>=top&&y<=bottom;
      });
      const buttons=[...document.querySelectorAll('.event-row')];
      return {
        actual:buttons.map(b=>b.dataset.event),
        expected:within.sort((a,b)=>b.mag-a.mag||b.time-a.time||a.id.localeCompare(b.id)).slice(0,100).map(e=>e.id),
        count:within.length,displayed:document.querySelector('#event-count').textContent,
        total:rows.length,overflow:document.querySelector('#event-list').scrollWidth-document.querySelector('#event-list').clientWidth,
        error:e.renderer.getContext().getError()
      };
    });
    assert.deepEqual(result.actual,result.expected);
    assert.equal(result.count.toLocaleString(),result.displayed);
    assert.ok(result.overflow<=1);
    assert.equal(result.error,0);
    return result;
  };
  await focus(12,-95);
  if(phone)await page.click('[data-mobile=events]');
  await page.selectOption('#event-sort','mag');
  await control.click();
  const americas=await check();
  assert.ok(americas.count&&americas.count<americas.total);
  await page.screenshot({path:'artifacts/in-view-'+name+'.png',scale:'css'});
  if(phone)await page.click('[data-mobile=earth]');
  await focus(4,151);
  if(phone)await page.click('[data-mobile=events]');
  const pacific=await check();
  assert.notDeepEqual(pacific.actual,americas.actual);
  assert.equal(pacific.total,americas.total);
  await page.screenshot({path:'artifacts/in-view-pacific-'+name+'.png',scale:'css'});
  if(phone)await page.click('[data-mobile=earth]');
  await focus(38,-121,1.35);
  if(phone)await page.click('[data-mobile=events]');
  const regional=await check();
  assert.ok(Math.abs(await page.evaluate(()=>globeCheck.camera.position.length())-1.35)<.01);
  assert.ok(regional.count<americas.count);
  await page.click('#event-filters [data-filter=deep]');
  await check();
  await page.click('#event-filters [data-filter=all]');
  await page.evaluate(()=>globeCheck.setXray(true));
  await page.waitForFunction(()=>document.querySelector('#events-in-view').textContent==='Paused');
  await page.evaluate(()=>globeCheck.setXray(false));
  await page.waitForFunction(()=>document.querySelector('#events-in-view').textContent==='In view');
  await check();
  const row=page.locator('.event-row').first();
  const event=await row.getAttribute('data-event');
  await row.click();
  await page.waitForFunction(id=>globeCheck.selected?.id===id&&!globeCheck.targetCamera,event);
  assert.ok(await page.evaluate(()=>globeCheck.camera.position.length()<1.36));
  if(phone)await page.click('[data-mobile=events]');
  await control.click();
  assert.equal(await page.locator('#event-count').innerText(),regional.total.toLocaleString());
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('.event-row'));
  assert.equal(await page.locator('#event-sort').inputValue(),'mag');
  assert.equal(await control.getAttribute('aria-pressed'),'false');
  assert.deepEqual(errors,[]);
  console.log(name,americas.count,pacific.count,regional.count,regional.total);
 }finally{await browser.close();}
}
