import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium,webkit}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
await mkdir('artifacts',{recursive:true});
const host='http://127.0.0.1:4318';
const api=async path=>{
 const response=await fetch(host+'/api/'+path);
 assert.equal(response.status,200,path);
 return response.json();
};
const {rows}=await api('eonet');
const solo=rows.find(e=>!e.number);
assert.ok(solo,'Need a NASA-only record for this local archive check');
const soloHistory=await api('volcano-history?eventId='+solo.id);
assert.ok(soloHistory.entries.length&&soloHistory.entries.every(e=>e.eventId===solo.id));
for(const phone of [false,true]){
 const name=phone?'mobile':'desktop';
 const browser=await (phone?webkit.launch():chromium.launch({channel:'msedge'}));
 try{
  const page=await browser.newPage(phone?
   {viewport:{width:320,height:690},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'}:
   {viewport:{width:1440,height:960}});
  page.setDefaultTimeout(16000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(host,{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
   Earth.prototype.animate=function(...args){
    window.earth=this;Earth.prototype.animate=animate;return animate.apply(this,args);
   };
  });
  await page.waitForFunction(()=>window.earth?.points&&earth.nasaVolcanoes.eligible()&&!document.querySelector('#refresh').disabled,null,{timeout:90000});
  if(process.argv.includes('--kilauea'))await page.evaluate(()=>{
   const select=earth.nasaVolcanoes.period;select.value='0';select.dispatchEvent(new Event('change'));
  });
  const site=await page.evaluate(kilauea=>earth.nasaVolcanoes.displayed.find(v=>kilauea?v.number==='332010':v.number),process.argv.includes('--kilauea'));
  assert.ok(site);
  const history=await api('volcano-history?number='+site.number);
  const item=history.entries.find(e=>e.source==='NASA'&&e.eventId===site.id);
  assert.ok(item&&history.entries.some(e=>e.source!=='NASA'));
  const digest=createHash('sha256').update(Buffer.from(await (await fetch(host+'/api/eonet-export?id='+item.id)).arrayBuffer())).digest('hex');
  assert.equal(digest,item.id);
  if(phone)await page.click('[data-mobile=events]');
  await page.click('#volcano-directory-open');
  const directory=page.locator('#volcano-directory');
  await directory.locator('input').fill(site.number);
  await directory.locator('.vd-row').first().click();
  await directory.locator('[data-kind=nasa]').first().click();
  await directory.locator('[data-history]').click();
  const d=page.locator('#volcano-history'),card=d.locator('[data-kind=point]').filter({hasText:site.id}).first();
  await card.waitFor({timeout:45000});
  await d.locator('[data-filter=point]').click();
  assert.equal(await d.locator('[data-kind=report]').count(),0);
  await d.locator('[data-filter=all]').click();
  await card.locator('summary').click();
  assert.ok((await card.locator('a[download]').getAttribute('href')).includes('eonet-export?id='+digest));
  await card.getByRole('button',{name:'Replay on Earth'}).click();
  const panel=page.locator('#volcano-replay');
  await panel.waitFor({timeout:60000});
  await page.waitForFunction(()=>!earth.targetCamera);
  await page.waitForFunction(()=>earth.relief.regional.uniforms.regionalMix.value>.95||earth.relief.regional.failed);
  assert.ok(await page.evaluate(()=>!earth.relief.regional.failed));
  const observation=()=>page.evaluate(()=>earth.selectionGroup.children.find(c=>c.userData.volcanoObservation)?.userData.volcanoObservation);
  assert.deepEqual(await observation(),item);
  assert.equal(await page.evaluate(()=>earth.asOf),item.at);
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.locator('#selection').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const fit=await page.evaluate(async()=>{
   const {terrainFrame}=await import('/terrain-profile.js');
   const marker=earth.depthFrame.receipt,screen=earth.container.getBoundingClientRect();
   const square=marker.children.find(c=>c.isLineLoop).geometry.attributes.position;
   const point=earth.camera.position.clone(),frame=terrainFrame(marker.userData.volcanoObservation);
   let extent=0,bottom=0;
   for(let i=0;i<square.count;i++){
     point.fromBufferAttribute(square,i).normalize();
     const local=frame.project({lat:Math.asin(point.y)*180/Math.PI,lon:Math.atan2(-point.z,point.x)*180/Math.PI});
     extent=Math.max(extent,Math.abs(Math.max(Math.abs(local.x),Math.abs(local.z))-52));
   }
   const ring=marker.geometry.attributes.position;
   for(let i=0;i<ring.count;i++){
     point.fromBufferAttribute(ring,i).project(earth.camera);
     bottom=Math.max(bottom,screen.top+(1-point.y)*screen.height/2);
   }
   return {extent,bottom,sheet:document.querySelector('#selection').getBoundingClientRect().top};
  });
  assert.ok(fit.extent<.001&&(!phone||fit.bottom<fit.sheet),JSON.stringify(fit));
  await page.screenshot({path:'artifacts/volcano-history-'+name+'.png',scale:'css'});
  if(!phone){
   // Exercise the global question bar without invoking either paid or local inference.
   await page.route('**/api/chat',async route=>{
    const body=route.request().postDataJSON();
    await route.continue({postData:JSON.stringify({...body,brain:'rules'})});
   },{times:1});
   await page.fill('#command-input','Which observation is selected here?');
   await page.press('#command-input','Enter');
   await page.locator('#chat-messages .chat-message').last().filter({hasText:item.name}).waitFor();
   await page.click('#chat-close');
  }
  const copilot=panel.locator('.receipt-copilot');
  await copilot.locator('summary').click();
  await copilot.locator('select').selectOption('rules');
  const response=page.waitForResponse(r=>r.url().endsWith('/api/chat'));
  await copilot.locator('button[type=submit]').click();
  const facts=await (await response).json();
  assert.equal(facts.volcanoReference?.asOf,item.at,JSON.stringify(facts));
  assert.deepEqual(facts.actions,[]);
  if(process.argv.includes('--kilauea'))assert.ok(facts.strongestId);
  await copilot.locator('section strong').waitFor();
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(facts.strongestId)await copilot.locator('section button').click();
  else await page.locator('#selection .receipt-depth').click();
  const terrain=page.locator('#terrain-inspector');
  await terrain.locator('.terrain-loading[hidden]').waitFor({state:'attached',timeout:30000});
  assert.match(await terrain.locator('.terrain-report').textContent(),/NASA/);
  if(facts.strongestId){
   assert.ok((await terrain.locator('.terrain-picked').textContent()).includes(facts.strongestId));
   await terrain.locator('.site-offset').waitFor();
   await page.waitForTimeout(800);
   console.log(name,facts.strongestId,'3D offset',await terrain.locator('.site-offset').textContent());
  }
  await page.screenshot({path:'artifacts/volcano-receipt-terrain-'+name+'.png',scale:'css'});
  assert.ok((await terrain.locator('.terrain-summary').textContent()).includes(new Date(item.at).toISOString().slice(0,16).replace('T',' ')));
  await page.keyboard.press('Escape');
  const seek=panel.locator('input[type=range]');
  await seek.press('Home');
  await page.waitForFunction(at=>earth.asOf!==at&&document.querySelector('#volcano-replay')&&!earth.targetCamera,item.at,{timeout:45000});
  const previous=await observation();
  assert.ok(previous.at<item.at&&previous.source!=='NASA');
  await panel.locator('[data-play]').press('Escape');
  await page.waitForFunction(()=>document.querySelector('#selection').hidden&&!earth.depthFrame);
  await page.click('#go-live');
  await page.waitForFunction(()=>!document.body.classList.contains('replaying')&&earth.nasaVolcanoes.eligible()&&!earth.selectionGroup.children.some(c=>c.userData.volcanoObservation));
  assert.deepEqual(errors,[]);
  console.log(name,item.eventId,'verified download, replay, terrain and rewind to',previous.source,previous.at);
 }catch(error){
  const page=browser.contexts()[0]?.pages()[0];
  if(page)await page.screenshot({path:'artifacts/volcano-check-error-'+name+'.png',scale:'css'});
  console.log(name,error.message);throw error;
 }
 finally{await browser.close();}
}
