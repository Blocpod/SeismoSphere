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
 const page=await browser.newPage(phone?
  {viewport:{width:320,height:690},deviceScaleFactor:2,isMobile:true,hasTouch:true}:
  {viewport:{width:1440,height:960}});
 const errors=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
   Earth.prototype.animate=function(...args){
    window.earth=this;Earth.prototype.animate=animate;return animate.apply(this,args);
   };
  });
  await page.waitForFunction(()=>window.earth?.points&&earth.cinematicMaterial.map.image&&earth.oceanDepth.value&&
    !document.querySelector('#refresh').disabled,null,{timeout:60000});
  if(phone)await page.click('[data-mobile=watches]');
  await page.locator('.forecast-row').filter({hasText:/midpoint/i}).first().click();

  const d=page.locator('#watch-film');
  const snapshot=()=>page.evaluate(()=>({
    forecast:earth.watchInspection.forecast.key,asOf:earth.watchInspection.forecast.asOf,
    position:earth.camera.position.toArray(),visible:earth.points.visible,events:earth.events.map(e=>e.id),
    paths:earth.pathGroup.visible,volumes:earth.forecastGroup.visible
  }));
  await page.waitForFunction(()=>earth.watchInspection&&!earth.targetCamera);
  if(!phone){
    await page.evaluate(()=>{
      // Exercise the Web Audio graph at zero gain, without changing system audio.
      const volume=document.querySelector('#sound-volume');
      volume.value=0;volume.dispatchEvent(new Event('input'));
      document.querySelector('#sound-toggle').click();
    });
    await page.waitForFunction(()=>earth.sonification.evidence().enabled);
  }
  const before=await snapshot();
  if(phone)await page.click('#watch-film-open');
  else{
   await page.fill('#command-input','Explain in 3D');
   await page.press('#command-input','Enter');
  }
  await d.waitFor({timeout:8000});
  await d.locator('.film-play').filter({hasText:'Pause'}).waitFor({timeout:8000});
  await d.locator('.film-play').click();
  const title=d.locator('.film-narration h3'),value=d.locator('input[type=range]');
  const watch=await page.evaluate(()=>earth.watchInspection.forecast);
  const sources=watch.sourceEvents.toSorted((a,b)=>a.time-b.time||a.id.localeCompare(b.id));
  assert.equal(await title.textContent(),sources[0].place||sources[0].id);
  if(!phone){
    const chapters=d.locator('.film-chapters button');
    assert.equal(await chapters.count(),watch.factors.length+sources.length+1);
    await chapters.last().click();
    assert.equal(await d.getAttribute('data-stage'),'target');
    assert.equal(await chapters.last().getAttribute('aria-current'),'step');
    await chapters.first().click();
    await d.locator('.film-play').click();
    await page.waitForFunction(()=>document.querySelector('#watch-film output')?.textContent.startsWith('2 /'),null,{timeout:12000});
    await d.locator('.film-play').click();
    await value.press('Home');
  }
  await d.locator('.film-next').click();
  assert.equal(await title.textContent(),sources[1].place||sources[1].id);
  const sound=await page.evaluate(()=>earth.sonification.evidence());
  if(!phone){
    assert.equal(sound.last.asOf,watch.asOf);
    assert.equal(sound.last.eventId,sources[1].id);
    assert.equal(sound.last.depthKm,sources[1].depth);
    assert.equal(sound.last.volume,0);
  }else assert.equal(sound.enabled,false);
  await d.locator('canvas[data-terrain]').waitFor({timeout:10000});
  await page.screenshot({path:'artifacts/film-source-'+name+'.png',scale:'css'});
  await d.locator('.film-next').click();
  assert.equal(await title.textContent(),'Source activity');
  const seek=async n=>value.evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},n);
  for(const [i,f] of watch.factors.entries()){
   await seek(sources.length+i);
   assert.equal(await title.textContent(),f.rule);
   if(/fulcrum/i.test(f.rule))await page.screenshot({path:'artifacts/film-route-'+name+'.png',scale:'css'});
   if(f.rule==='Boundary proximity')assert.match(await d.locator('.film-key').textContent(),/PB2002/);
  }
  await value.press('End');
  assert.equal(await d.getAttribute('data-stage'),'target');
  await page.waitForFunction(()=>earth.sonification.evidence().activeVoices===0);
  await page.screenshot({path:'artifacts/film-target-'+name+'.png',scale:'css'});
  assert.ok((await d.locator('.film-narration b').textContent()).includes(watch.modelMatch+'/100'));
  await d.locator('.film-counter').click();
  assert.deepEqual(await d.locator('li').allTextContents(),watch.objections);
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await d.locator('.film-against button').click();
  await d.waitFor({state:'detached'});
  const review=page.locator('#watch-challenge-view');
  await review.locator('.review-lead h3').waitFor({timeout:8000});
  assert.ok(await review.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.equal(await review.locator('.review-for summary').count(),watch.factors.filter(f=>f.points>0).length);
  assert.ok(await review.locator('.review-against summary').count());
  await page.screenshot({path:'artifacts/watch-review-'+name+'.png',scale:'css'});
  if(!phone&&process.env.SEISMO_REVIEW_AI){
    const brain=process.env.SEISMO_REVIEW_AI==='astra'?'astra':'local';
    const response=page.waitForResponse(r=>r.url().endsWith('/api/chat'),{timeout:190000});
    await review.locator('[data-review='+brain+']').click();
    const result=await (await response).json();
    assert.equal(result.challengeReference?.key,watch.key,result.error);
    assert.equal(result.provider,brain==='astra'?'codex':'ollama',result.notice);
    console.log('Watch review',result.model,result.challengeReference.objection);
    await review.locator('.review-outcome').filter({hasText:'chose'}).waitFor();
  }
  await review.locator('.review-close').click();
  await review.waitFor({state:'detached'});
  if(!phone){
    await page.fill('#command-input','What says we’re wrong?');
    await page.press('#command-input','Enter');
    await review.locator('.review-lead h3').waitFor({timeout:8000});
    await page.keyboard.press('Escape');
  }
  const restored=await snapshot();
  for(const key of ['forecast','asOf','visible','paths','volumes','events'])assert.deepEqual(restored[key],before[key],key);
  assert.ok(restored.position.every((p,i)=>Math.abs(p-before.position[i])<1e-6),JSON.stringify([before.position,restored.position]));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>earth.reduced);
  await page.click('#watch-film-open');
  await d.locator('[aria-label="Next step"]:enabled').waitFor({timeout:8000});
  assert.equal(await d.locator('.film-play').textContent(),'Play');
  await d.locator('.film-history').click();
  await page.locator('#pair-history[open]').waitFor({timeout:8000});
  await page.keyboard.press('Escape');
  assert.deepEqual(errors,[]);
  console.log(name,'retained sources, all rules, objections, camera restore, reduced motion, history OK');
 }catch(e){
  console.error(errors.slice(0,2).map(x=>x.slice(0,280)));
  await page.screenshot({path:'artifacts/film-error-'+name+'.png',scale:'css'});
  throw e;
 }finally{await browser.close();}
}
