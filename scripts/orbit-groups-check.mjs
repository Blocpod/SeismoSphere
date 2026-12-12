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
  const wait=()=>page.waitForFunction(()=>!window.earth.targetCamera);
  await page.waitForFunction(()=>earth.oceanDepth.value&&earth.night.image&&earth.cinematicMaterial.map.image&&earth.clouds.material.uniforms.cloudMap.value.image);
  await page.screenshot({path:'artifacts/launch-groups-'+name+'.png',scale:'css'});
  await page.evaluate(()=>earth.focus({lat:12,lon:-95},earth.baseDistance,false,{regional:true}));
  await wait();
  const groups=page.locator('.magnitude-labels button[data-group]:visible');
  console.log(name,await groups.allTextContents(),errors);
  await page.screenshot({path:'artifacts/groups-'+name+'.png',scale:'css'});
  assert.ok(await groups.count());
  const button=groups.first();
  const before=await button.evaluate(b=>({zoom:earth.camera.position.length(),ids:b.members.map(i=>earth.points.userData.events[i].id),time:earth.asOf}));
  await button.click();
  const panel=page.locator('.orbit-group');
  await panel.waitFor();
  await wait();
  const select=panel.locator('select');
  const after=await select.evaluate(s=>({zoom:earth.camera.position.length(),ids:[...s.options].map(o=>o.textContent.split(' · ').at(-1)),time:earth.asOf}));
  assert.ok(after.zoom<before.zoom);
  assert.equal(before.time,after.time);
  assert.deepEqual(before.ids.sort(),after.ids.sort());
  assert.ok(await page.locator('.orbit-target').isVisible());
  await page.waitForFunction(()=>earth.relief.regional.uniforms.regionalMix.value>.95||earth.relief.regional.failed||earth.camera.position.length()>1.5,null,{timeout:15000});
  await page.screenshot({path:'artifacts/group-zoom-'+name+'.png',scale:'css'});
  const strip=page.locator('#orbit-replay'),slider=strip.locator('input');
  await slider.press('Home');
  await page.waitForFunction(()=>earth.points.material.uniforms.groupThrough.value===1);
  const sample=await page.evaluate(()=>{
    const p=earth.points,group=p.groupReplay,rank=p.geometry.attributes.groupRank;
    const rows=p.userData.events,shown=earth.surfaceMarkers.visiblePoints;
    const first=rows[group.selected].time;
    const rect=earth.renderer.domElement.getBoundingClientRect();
    let hiddenPicks=0;
    for(let i=0;i<rows.length;i++){
      if(rank.getX(i)<=1)continue;
      const pos=earth.camera.position.clone().fromBufferAttribute(p.geometry.attributes.position,i).project(earth.camera);
      const hit=earth.nearestEarthquake({clientX:rect.left+(pos.x+1)*rect.width/2,clientY:rect.top+(1-pos.y)*rect.height/2},rect);
      if(hit?.ids.includes(rows[i].id))hiddenPicks++;
    }
    return {first,shown:shown.map(v=>rows[v.index].id),hiddenPicks,
      members:rows.filter((r,i)=>rank.getX(i)>0).map(r=>[r.id,r.time]),cutoff:earth.asOf};
  });
  assert.equal(sample.hiddenPicks,0);
  assert.equal(sample.first,Math.min(...sample.members.map(r=>r[1])));
  assert.deepEqual(sample.shown.sort(),sample.members.filter(r=>r[1]===sample.first).map(r=>r[0]).sort());
  assert.equal(sample.cutoff,before.time);
  await strip.locator('[data-run]').click();
  await page.waitForFunction(()=>earth.points.groupReplay.through>1);
  await strip.locator('[data-run]').click();
  assert.equal(await page.evaluate(()=>earth.surfaceMarkers.inspector.playing),false);
  await slider.evaluate(input=>{input.value=Math.round(input.max*.6);input.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>earth.points.groupReplay.through===earth.points.material.uniforms.groupThrough.value);
  await page.screenshot({path:'artifacts/group-time-'+name+'.png',scale:'css'});
  await slider.press('Home');
  await panel.locator('[data-volume]').click();
  const block=page.locator('#terrain-inspector');
  await block.locator('.terrain-picked').waitFor();
  assert.equal(await block.locator('.terrain-picker option').count(),sample.shown.length+1);
  await block.locator('[data-cut]').click();
  assert.ok(await block.locator('.terrain-picker option').count()<=sample.shown.length+1);
  await block.locator('[data-cut]').click();
  assert.equal(await block.locator('.terrain-picker option').count(),sample.shown.length+1);
  await block.locator('[data-all]').click();
  await block.locator('.terrain-picker').selectOption({index:3});
  const fromTerrain=(await block.locator('.terrain-picked').innerText()).split(' · ').at(-1);
  await block.locator('header button').click();
  assert.equal(await select.evaluate(s=>s.selectedOptions[0].textContent.split(' · ').at(-1)),fromTerrain);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>document.querySelector('#orbit-replay [data-run]').disabled);
  await slider.press('Home');
  await page.waitForFunction(()=>earth.points.material.uniforms.groupThrough.value===1);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await strip.locator('[data-all]').click();
  await page.waitForFunction(()=>earth.surfaceMarkers.visiblePoints.length===document.querySelector('.orbit-group select').length);
  const layout=await page.evaluate(()=>{
    const box=document.querySelector('.orbit-group').getBoundingClientRect();
    const strip=document.querySelector('#orbit-replay').getBoundingClientRect();
    const canvas=earth.container.getBoundingClientRect(),b=earth.labelBounds;
    return {inFrame:earth.surfaceMarkers.visiblePoints.every(p=>p.y+canvas.top>=box.bottom&&p.y<b.bottom&&p.x>=b.left&&p.x<=b.right),
      overflow:box.right>innerWidth+1||strip.right>innerWidth+1||strip.left<0||strip.bottom>innerHeight+1};
  });
  assert.deepEqual(layout,{inFrame:true,overflow:false});
  await panel.locator('[data-back]').click();
  await wait();
  assert.ok(await strip.isHidden());
  assert.ok(await page.evaluate(()=>!earth.points.groupReplay&&!earth.depthOffset&&!earth.depthFrame));
  assert.ok(Math.abs(await page.evaluate(()=>earth.camera.position.length())-before.zoom)<.00001);
  await groups.first().click();
  await wait();
  await select.selectOption({index:2});
  const id=await select.evaluate(s=>s.selectedOptions[0].textContent.split(' · ').at(-1));
  await page.evaluate(()=>{
   const e=earth;
   e.setEvents([...e.events].reverse(),e.asOf);
   e.surfaceMarkers.update();
  });
  assert.equal(await select.evaluate(s=>s.selectedOptions[0].textContent.split(' · ').at(-1)),id);
  // The second group can be opened across a live poll. Compare against
  // the catalog and membership at the actual instant of opening.
  await panel.locator('[data-volume]').evaluate(button=>{
    button.addEventListener('click',()=>{
      window.atOpen={time:earth.asOf,ids:[...document.querySelector('.orbit-group select').options]
        .map(o=>o.textContent.split(' · ').at(-1)).sort()};
    },{capture:true,once:true});
  });
  await panel.locator('[data-volume]').click();
  const atOpen=await page.evaluate(()=>window.atOpen);
  const terrain=page.locator('#terrain-inspector');
  await terrain.locator('.terrain-picked').waitFor();
  assert.ok((await terrain.locator('.terrain-picked').textContent()).includes(id));
  assert.equal(await terrain.locator('.terrain-picker option').count(),atOpen.ids.length+1);
  await page.evaluate(()=>{
    // Isolated browser update while the dialog holds its original snapshot.
    earth.setEvents(earth.events,earth.asOf+1000);
    earth.surfaceMarkers.update();
  });
  assert.ok(await page.evaluate(()=>earth.asOf!==window.atOpen.time));
  const download=page.waitForEvent('download');
  await terrain.locator('.cluster-chart button').click();
  const file=await download;
  const snapshot=JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(),'utf8'));
  assert.equal(snapshot.schema,'seismosphere.overlap.v1');
  assert.equal(snapshot.asOf,atOpen.time);
  assert.deepEqual(snapshot.events.map(e=>e.id).sort(),atOpen.ids);
  await terrain.locator('.terrain-sequence input').press('Home');
  assert.ok(await terrain.locator('.terrain-picker option').count()<atOpen.ids.length+1);
  await terrain.locator('[data-all]').click();
  await page.screenshot({path:'artifacts/overlap-replay-'+name+'.png',scale:'css'});
  await terrain.locator('header button').click();
  await panel.locator('[data-inspect]').click();
  await page.locator('#point-choices').waitFor({state:'attached'});
  assert.equal(await page.locator('#point-choices select').inputValue(),id);
  assert.ok(await panel.isHidden());
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
