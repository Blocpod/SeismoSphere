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
   {viewport:{width:320,height:690},reducedMotion:"reduce",deviceScaleFactor:2,isMobile:true,hasTouch:true}:
   {viewport:{width:1440,height:960}});
  page.setDefaultTimeout(11000);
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
  await page.locator('#branch-sources').waitFor();
  const source=await page.evaluate(()=>{
    const id=document.querySelector('#branch-sources').options[1].value;
    return {id};
  });
  await page.screenshot({path:'artifacts/branch-start-'+name+'.png',scale:'css'});
  await page.selectOption('#branch-sources',source.id);
  const ready=()=>page.waitForFunction(()=>earth.branchView&&!earth.targetCamera&&!earth.routeHighlights.length&&document.querySelector('.branch-map button:not([hidden])'));
  await ready();
  if(!phone)await page.waitForFunction(()=>earth.forecastGroup.children.some(c=>c.material.uniforms?.arrivalLight?.value>.3));
  const pins=page.locator('.branch-map button:visible');
  const rows=page.locator('.branch-rows button');
  await page.screenshot({path:'artifacts/branch-'+name+'.png',scale:'css'});
  const {targets,keys}=await page.evaluate(id=>({
    targets:earth.presentationEvidence().branchComparison.targets,
    keys:earth.forecasts.filter(f=>f.sources.includes(id)&&!['Null','Recent-rate'].includes(f.engine)).map(f=>f.key)
  }),source.id);
  console.log(name,targets.length,await pins.count(),'pins',errors);
  assert.deepEqual(targets.map(t=>t.key).sort(),keys.sort());
  assert.equal(await rows.count(),targets.length);
  assert.equal(await pins.count(),targets.length);
  assert.ok(await page.locator('#selection').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const positions=await pins.evaluateAll(els=>els.map(el=>{
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return [x,y,document.elementFromPoint(x,y)===el];
  }));
  for(const [i,[x,y,visible]] of positions.entries()){
    assert.ok(visible,JSON.stringify(positions));
    for(const [u,v] of positions.slice(i+1))assert.ok(Math.hypot(x-u,y-v)>=43.9);
  }
  assert.equal(await page.evaluate(()=>earth.points.material.uniforms.branchMode.value),true);
  const tour=page.locator('.branch-tour');
  const start=tour.locator('[data-play]');
  await start.click();
  const deep=await page.evaluate(()=>earth.branchView.stop===0);
  if(deep){
    await page.waitForFunction(()=>!earth.targetCamera&&earth.probeFraction>.48);
    if(!phone)await start.click();
    await page.locator('.branch-depth').waitFor();
    assert.equal(await page.evaluate(()=>earth.branchView.playing),false);
    await page.screenshot({path:'artifacts/tour-source-'+name+'.png',scale:'css'});
    if(phone)await tour.locator('[data-next]').click();
    else await start.click();
  }
  await page.waitForFunction(()=>earth.branchView.stop===1&&!earth.targetCamera&&!earth.routeHighlights.length);
  if(!phone)await start.click();
  assert.equal(await pins.count(),1);
  assert.equal(await pins.first().textContent(),'1');
  await page.screenshot({path:'artifacts/tour-target-'+name+'.png',scale:'css'});
  await tour.locator('[data-next]').click();
  await page.waitForFunction(()=>earth.branchView.stop===2&&document.querySelector('.branch-map button:not([hidden])')?.textContent==='2');
  assert.equal(await pins.first().textContent(),'2');
  assert.equal(await page.evaluate(()=>earth.branchView.playing),false);
  assert.deepEqual(await page.evaluate(()=>earth.branchView.watches.map(f=>earth.branchView.pickable(f))),targets.map(t=>t.number===2));
  assert.ok(await page.locator('#selection').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(phone)await page.click('.branch-list [data-fit]');
  else{
    await tour.locator('[data-prev]').click();
    if(deep)await tour.locator('[data-prev]').click();
    await tour.locator('[data-prev]').click();
    assert.equal(await page.evaluate(()=>earth.branchView.stop),targets.length);
    await start.click();
    await page.waitForFunction(()=>earth.branchView?.stop===null);
  }
  await ready();
  await page.waitForFunction(n=>document.querySelectorAll('.branch-map button:not([hidden])').length===n,targets.length);
  assert.equal(await pins.count(),targets.length);
  if(phone){
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>earth.container.clientWidth===844&&earth.branchView);
    await page.click('.branch-list [data-fit]');
    await ready();
    await page.screenshot({path:'artifacts/branch-landscape.png',scale:'css'});
    assert.ok(await pins.count()>=2);
    await page.setViewportSize({width:320,height:690});
    await page.waitForFunction(()=>earth.container.clientWidth===320&&earth.branchView);
    await page.click('.branch-list [data-fit]');
    await ready();
  }
  const table=page.locator('.branch-factors');
  await table.waitFor({state:'attached'});
  assert.equal(await table.locator('thead th').count(),targets.length+1);
  if(await table.locator('button').isVisible()){
    const count=await table.locator('tbody tr').count();
    await table.locator('button').click();
    assert.ok(await table.locator('tbody tr').count()>count);
    await table.locator('button').click();
  }
  const helper=page.locator('.branch-copilot');
  await helper.locator('summary').click();
  const brain=phone?'rules':process.argv.includes('--local')?'local':process.argv.includes('--astra')?'astra':'rules';
  await helper.locator('select').selectOption(brain);
  const response=page.waitForResponse(r=>r.url().endsWith('/api/chat'),{timeout:195000});
  await helper.locator(brain==='rules'?'[type=submit]':'[data-prompt-kind=compare]').click();
  const r=await response,result=await r.json();
  assert.equal(r.status(),200,result.error);
  assert.equal(result.provider,({rules:'deterministic',astra:'codex',local:'ollama'})[brain],result.answer);
  assert.deepEqual(result.actions,[]);
  assert.equal(result.branchReference.sourceId,source.id);
  const sent=r.request().postDataJSON();
  assert.deepEqual(result.branchReference.targets.map(t=>t.key),sent.branchKeys);
  assert.equal(sent.branchKeys.length,targets.length);
  await helper.locator('section span').last().waitFor();
  assert.equal(await helper.locator('section span').count(),targets.length);
  assert.ok(await helper.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(brain!=='rules')assert.match(result.scoreSummary,/#1 vs #/);
  if(await page.evaluate(()=>earth.branchView.request.analysisId)!==result.branchReference.analysisId)
    assert.match(await helper.locator('section strong').textContent(),/Earlier comparison/);
  console.log(name,result.model,result.answer);
  await page.screenshot({path:'artifacts/branch-ai-'+name+'-'+brain+'.png',scale:'css'});
  if(!phone&&brain==='rules'){
    const previous=await page.evaluate(()=>earth.branchView.request.analysisId);
    await page.click('#refresh');
    await page.waitForFunction(id=>earth.branchView?.request.analysisId!==id&&earth.branchView&&!document.querySelector('#refresh').disabled,previous,{timeout:90000});
    assert.match(await helper.locator('section strong').textContent(),/Earlier comparison/);
    const now=await page.evaluate(()=>earth.branchView.request);
    const post=body=>page.request.post('http://127.0.0.1:4318/api/chat',{data:{...now,brain:'rules',message:'Compare #1 with #3',...body}});
    const pair=await (await post({})).json();
    assert.deepEqual(pair.actions,[]);
    assert.match(pair.answer,/#1 vs #3/);
    for(const invalid of [{mode:'catalog-replay'},{asOf:now.asOf-1},{forecastId:'other'},{branchKeys:now.branchKeys.toReversed()}]){
      assert.equal((await post(invalid)).status(),400);
    }
  }
  await helper.locator('summary').click();
  await rows.first().focus();
  assert.equal(await page.evaluate(()=>earth.branchView.evidence().highlight),1);
  await page.click('.branch-list [data-back]');
  await page.waitForFunction(()=>!earth.branchView&&earth.selected&&earth.depthFrame?.event===earth.selected);
  await page.click('#source-paths [data-compare]');
  await ready();
  const active=await page.evaluate(()=>earth.branchView.evidence().targets);
  const index=Number(await pins.first().textContent())-1;
  await pins.first().click();
  await page.locator('.watch-inspection').waitFor();
  assert.equal(await page.evaluate(()=>earth.watchInspection.forecast.key),active[index].key);
  assert.equal(await page.locator('.branch-map,.branch-list').count(),0);
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
