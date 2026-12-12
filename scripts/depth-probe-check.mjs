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
  const offset=()=>page.evaluate(()=>[earth.camera.view.offsetX,earth.camera.view.offsetY]);
  const baseline=await offset();
  await page.selectOption('#camera-destination','deepest');
  await page.waitForFunction(()=>earth.selected&&!earth.targetCamera&&!earth.deepFocus);
  const probe=page.locator('#probe-depth');
  await probe.waitFor();
  await probe.press('Home');await probe.press('Shift+ArrowRight');
  assert.equal(Number(await probe.inputValue()),10);
  await probe.press('ArrowRight');assert.equal(Number(await probe.inputValue()),11);
  await probe.evaluate(el=>{el.value=250;el.dispatchEvent(new Event('input',{bubbles:true}));});
  const check=async expected=>{
   await page.waitForFunction(()=>!earth.targetCamera&&!earth.deepFocus);
   await page.waitForFunction(()=>!document.querySelector('.focus-annotation').hidden&&document.querySelector('.probe-guide line'));
   const data=await page.evaluate(()=>{
    const e=earth,c=e.selectionGroup.children.find(c=>c.userData.inspectionCursor);
    const p=e.focusAnnotation.project(),g=document.querySelector('.probe-guide'),s=g.querySelector('circle');
    const panel=document.querySelector('#selection');
    const trail=e.selectionGroup.children.find(o=>o.userData.inspectionDepthLine).children[0].material.uniforms;
    return {trailKm:trail.surface.value.distanceTo(trail.probe.value)*6371.0088/e.depthScale,
     km:(1-c.position.length())*6371.0088/e.depthScale,observed:(1-p.point.length())*6371.0088/e.depthScale,
     catalog:e.selected.depth,span:Math.hypot(s.cx.baseVal.value-p.x,s.cy.baseVal.value-p.y),
     overflow:panel.scrollWidth-panel.clientWidth,error:e.renderer.getContext().getError()};
   });
   assert.ok(Math.abs(data.km-expected)<.001);
   assert.ok(Math.abs(data.trailKm-expected)<.001);
   assert.ok(Math.abs(data.observed-data.catalog)<.001);
   assert.ok(data.span>(phone?75:160));
   assert.equal(data.overflow,0);assert.equal(data.error,0);
   return data;
  };
  const initial=await check(250);
  await page.locator('#probe-layers').click();
  const ref=page.locator('#probe-reference');
  await ref.waitFor();
  const boundary=ref.locator('button.secondary').first();
  await boundary.click();
  const target=Number((await boundary.textContent()).match(/([\d.]+) km/)[1]);
  const actual=Number(await probe.inputValue());
  assert.ok(Math.abs(target-actual)<=.051);
  await check(actual);
  await ref.locator('.probe-source').click();
  await page.locator('dialog[open] h3').filter({hasText:'Source node'}).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  await page.evaluate(()=>earth.seekDepth(250));
  await probe.scrollIntoViewIfNeeded();
  await page.evaluate(()=>{document.querySelector('#selection').scrollTop=0;document.activeElement.blur();});
  await check(250);
  await page.screenshot({path:'artifacts/depth-probe-'+name+'.png',scale:'css'});
  assert.ok(await probe.evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('#selection').getBoundingClientRect().bottom));
  await page.evaluate(()=>earth.camera.position.setLength(1.7));
  await page.waitForFunction(()=>Math.abs(earth.depthOffset?.distance-1.7)<.001);
  const drift=await page.evaluate(()=>{
   const p=earth.focusAnnotation.project(),s=document.querySelector('.probe-guide circle');
   const {left,right,top,bottom}=earth.labelBounds;
   return Math.hypot(p.x+s.cx.baseVal.value-left-right,p.y+s.cy.baseVal.value-top-bottom);
  });
  assert.ok(drift<1);
  await page.selectOption('#inspect-scale','5');
  await check(250);
  await page.selectOption('#inspect-scale','25');
  assert.ok(await probe.isHidden());
  await page.selectOption('#inspect-scale','1');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>earth.reduced);
  await page.locator('#replay-depth').click();
  await check(initial.catalog);
  await page.locator('#inspect-depth').click();
  assert.deepEqual(await offset(),baseline);
  assert.ok(await probe.isHidden());
  await page.locator('#inspect-depth').click();
  await check(initial.catalog);
  await page.selectOption('#camera-destination',{label:'Americas'});
  await page.waitForFunction(()=>!earth.targetCamera);
  assert.deepEqual(await offset(),baseline);
  assert.deepEqual(errors,[]);
  console.log(name,initial,{target,actual});
 }finally{await browser.close();}
}
