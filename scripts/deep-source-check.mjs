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
  // Reuse the local live catalog. Simulated updates are confined to this page.
  const base='http://127.0.0.1:4318';
  const {feed}=await fetch(base+'/api/status').then(r=>r.json());
  assert.equal(feed.status,'live');
  await page.route('**/api/refresh',route=>route.fulfill({json:feed}));
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
    const {Earth}=await import('/globe.js'),original=Earth.prototype.animate;
    Earth.prototype.animate=function(...args){
      window.earth=this;Earth.prototype.animate=original;return original.apply(this,args);
    };
  });
  await page.waitForFunction(()=>window.earth?.points&&!document.querySelector('#refresh').disabled,null,{timeout:90000});
  const choice=await page.evaluate(()=>{
    const e=earth.events.filter(e=>e.depth>300&&e.type==='earthquake'&&earth.forecasts.some(f=>f.sources.includes(e.id)))
      .sort((a,b)=>b.time-a.time)[0];
    return e&&{id:e.id,place:e.place,count:earth.forecasts.filter(f=>f.sources.includes(e.id)).length};
  });
  assert.ok(choice?.count,'Need a current deep source with a model target for this end-to-end check');
  await page.selectOption('#camera-destination','deep-source');
  await page.waitForFunction(()=>earth.branchView?.stop===0&&!earth.targetCamera&&earth.geology.slabsEnabled);
  const read=()=>page.evaluate(()=>({id:earth.selected.id,count:earth.branchView.watches.length,
    xray:earth.xray,playing:earth.branchView.playing,stop:earth.branchView.stop}));
  assert.deepEqual(await read(),{id:choice.id,count:choice.count,xray:true,playing:!phone,stop:0});
  if(!phone){
    await page.waitForFunction(()=>earth.probeFraction>.35);
    await page.evaluate(()=>document.querySelector('.branch-tour [data-play]').click());
  }
  await page.waitForFunction(()=>earth.selectionGroup.children.find(c=>c.userData.inspectionDepthLine)
    ?.children[0]?.material.uniforms.enabled.value);
  const probe=await page.evaluate(()=>{
    const trail=earth.selectionGroup.children.find(c=>c.userData.inspectionDepthLine).children[0];
    const {surface,probe}=trail.material.uniforms;
    return {km:surface.value.distanceTo(probe.value)*6371.0088/earth.depthScale,
      expected:earth.probeFraction*earth.selected.depth,error:earth.renderer.getContext().getError()};
  });
  assert.ok(Math.abs(probe.km-probe.expected)<.001);
  assert.equal(probe.error,0);
  await page.screenshot({path:'artifacts/source-descent-'+name+'.png',scale:'css'});
  if(!phone)await page.click('.branch-tour [data-play]');
  if(phone)await page.click('.branch-tour [data-next]');
  await page.waitForFunction(()=>earth.branchView?.stop===1&&!earth.targetCamera);
  if(!phone)await page.click('.branch-tour [data-play]');
  await page.waitForFunction(()=>!earth.routeHighlights.length);
  await page.screenshot({path:'artifacts/deep-source-'+name+'.png',scale:'css'});
  console.log(name,choice,await read());
  await page.click('.branch-list [data-back]');
  await page.click('.close-selection');
  await page.click('#settings-open');
  await page.check('#live-event-notices');
  await page.click('#settings-dialog .dialog-close');
  const panel=page.locator('.live-event-notice');
  assert.ok(await panel.isHidden());
  let stage=1,when=Date.now();
  await page.route('**/api/events?*',async route=>{
    const data=await (await route.fetch()).json();
    const source=data.events.find(e=>e.id===choice.id);
    const id=stage===1?'USGS:fixtureA':'USGS:fixtureRevision';
    data.events.unshift({...source,id,place:'Test A',mag:6.1,time:when,aliases:['USGS:fixtureA']},
      {...source,id:'USGS:fixtureB',place:'Test B',mag:5,time:when,aliases:[]});
    await route.fulfill({json:data});
  });
  await page.route('**/api/analysis?*',async route=>{
    const data=await (await route.fetch()).json();
    const watch=data.candidates.find(f=>f.sources.includes(choice.id)&&!['Null','Recent-rate'].includes(f.engine));
    watch.sources=watch.sources.map(id=>id===choice.id?'USGS:fixtureB':id);
    await route.fulfill({json:data});
  });
  async function refresh(){
    if(phone)await page.click('[data-mobile=events]');
    await page.click('#refresh');
    await page.waitForFunction(()=>!document.querySelector('#refresh').disabled,null,{timeout:45000});
    if(phone)await page.click('[data-mobile=earth]');
  }
  await refresh();
  await panel.waitFor().catch(async error=>{
    console.log(errors,await page.evaluate(()=>[document.querySelector('#feed-status').textContent,
      document.querySelector('.live-source-count')?.textContent,document.querySelector('#toast').textContent,
      earth.events.filter(e=>e.id.includes('fixture')).length]));
    throw error;
  });
  assert.equal(await panel.locator('option').count(),2);
  await page.screenshot({path:'artifacts/source-notice-'+name+'.png',scale:'css'});
  assert.ok(await panel.locator('[data-tour]').isHidden());
  assert.ok(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth&&p.getBoundingClientRect().right<=innerWidth));
  await panel.locator('[data-hide]').click();
  stage=2;await refresh();
  assert.equal(await panel.locator('option').count(),1);
  assert.equal(await panel.locator('select').inputValue(),'USGS:fixtureB');
  await panel.locator('[data-tour]').click();
  await page.waitForFunction(()=>earth.branchView?.event.id==='USGS:fixtureB');
  assert.equal((await read()).count,1);
  assert.equal(await page.evaluate(()=>earth.branchView.request),null);
  assert.ok(await panel.isHidden());
  assert.deepEqual(errors,[]);
  console.log(name,'notices, aliases and source tour passed');
 }catch(error){console.log(name,error.message);throw error;}
 finally{await browser.close();}
}
