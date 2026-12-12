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
  if(phone)await page.click('[data-mobile=watches]');
  await page.locator('.forecast-row').first().click();
  const panel=page.locator('#selection'),tree=panel.locator('.rule-tree');
  await tree.locator('summary').click();
  await tree.locator('.rule-location').first().click();
  await page.waitForFunction(()=>earth.watchInspection.source&&!earth.targetCamera);
  const checkFit=async()=>{
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   if(!phone||!await page.evaluate(()=>earth.watchInspection.probe!=null))return;
   const visible=await panel.evaluate(el=>{
    const scene=earth.container.getBoundingClientRect(),bottom=el.getBoundingClientRect().top;
    const vertices=earth.watchInspection.rim.geometry.attributes.position;
    const p=earth.camera.position.clone();
    for(let i=0;i<vertices.count;i++){
     p.fromBufferAttribute(vertices,i).project(earth.camera);
     const y=scene.top+(1-p.y)*scene.height/2;
     if(Math.abs(p.x)>1||y<scene.top+52||y>bottom)return {x:p.x,y,bottom};
    }
    return true;
   });
   assert.equal(visible,true,JSON.stringify(visible));
  };
  await checkFit();
  const choose=async rule=>{
   const row=tree.locator('.rule-row').filter({hasText:rule});
   await row.click();
   assert.equal(await row.getAttribute('aria-expanded'),'true');
   return tree.locator('.rule-evidence:visible');
  };
  const boundary=await choose('Boundary proximity');
  await boundary.locator('.rule-location').click();
  await page.waitForFunction(()=>earth.watchInspection.probe&&!earth.targetCamera);
  const km=await page.evaluate(()=>Math.abs(earth.watchInspection.probe.km-earth.watchInspection.forecast.boundaryKm));
  assert.ok(km<.001);
  await checkFit();
  await page.screenshot({path:'artifacts/watch-score-'+name+'.png',scale:'css'});
  await tree.locator('.rule-steps button').first().click();
  assert.match(await tree.locator('.rule-row[aria-expanded=true]').textContent(),/Local release/);
  await panel.locator('.close-selection').click();
  if(!phone){
   await page.fill('#command-input','Explain.');
   await page.press('#command-input','Enter');
   await page.locator('#watch-film .film-rules').click();
   await tree.locator('.rule-row[aria-expanded=true]').first().waitFor();
   assert.match(await tree.locator('.rule-row[aria-expanded=true]').textContent(),/Source activity/);
   await panel.locator('.close-selection').click();
   await page.click('[data-view=ledger]');
  }else{
   await page.click('[data-mobile=research]');
   await page.click('#research-ledger-open');
  }
  const frozen=await page.evaluate(async()=>{
   const {forecasts}=await (await fetch('/api/ledger')).json();
   return forecasts.find(f=>f.engine==='DS'&&f.factors.some(x=>x.rule==='Local release contrast'&&x.evidence?.length));
  });
  await page.locator('[data-ledger-id="'+frozen.id+'"]').click();
  await tree.locator('summary').click();
  const local=await choose('Local release');
  await local.locator('.rule-location').first().click();
  await page.waitForFunction(()=>earth.watchInspection.probe&&!earth.targetCamera);
  const data=await page.evaluate(()=>({id:earth.watchInspection.forecast.id,km:earth.watchInspection.probe.km}));
  assert.equal(data.id,frozen.id);
  assert.ok(data.km<=frozen.radiusKm);
  await checkFit();
  await page.screenshot({path:'artifacts/frozen-score-'+name+'.png',scale:'css'});
  await panel.locator('#watch-film-open').click();
  const film=page.locator('#watch-film');
  await film.locator('.film-next:enabled').waitFor();
  assert.equal(await film.getAttribute('data-watch'),frozen.key);
  assert.equal(await film.getAttribute('data-cutoff'),String(frozen.asOf));
  await film.locator('input').press('End');
  assert.equal(await film.getAttribute('data-stage'),'target');
  await film.locator('.film-counter').click();
  await film.locator('.film-against button').click();
  const challenge=page.locator('#watch-challenge-view');
  await challenge.locator('.review-lead h3').waitFor();
  assert.ok((await challenge.locator('.review-status').textContent()).includes(frozen.id));
  await challenge.locator('.review-close').click();
  assert.deepEqual(errors,[]);
  console.log(name,'verified draft PB2002 sample and frozen local observation',data);
 }catch(error){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:'artifacts/watch-score-error-'+name+'.png',scale:'css'});
  throw error;
 }finally{await browser.close();}
}
