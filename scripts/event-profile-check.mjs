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
  const requests=[];
  page.on('request',r=>{if(r.url().includes('/api/crust-profile?'))requests.push(r.url());});
  const event=await page.evaluate(phone=>{
    const row=earth.events.filter(e=>e.type==='earthquake'&&(phone?e.depth>=0&&e.depth<70:e.depth>300))
      .sort((a,b)=>phone?b.mag-a.mag:b.depth-a.depth)[0];
    if(!row)throw Error('Need both shallow and deep events in the visible catalog.');
    earth.onSelect(row);return row;
  },phone);
  const section=page.locator('#event-section');
  await section.locator('.section-plot canvas').waitFor();
  await section.locator('.crust-bands path').first().waitFor({state:'attached'});
  if(phone){
    const range=section.locator('[data-depth-range]');
    const graph=section.locator('svg');
    assert.equal(await graph.getAttribute('data-high'),'80');
    await range.click();
    assert.ok(Number(await graph.getAttribute('data-high'))>=700);
    await range.click();
  }else{
    await page.waitForFunction(()=>!earth.deepFocus&&!earth.targetCamera);
    await page.evaluate(()=>earth.seekDepth(250));
    const probe=section.locator('.section-probe');
    assert.ok(await probe.isVisible());
    assert.ok(Math.abs(await probe.evaluate(p=>{
     const {low,high}=p.ownerSVGElement.dataset;
     return Number(low)+(p.transform.baseVal.getItem(0).matrix.f-56)*(high-low)/138;
    })-250)<.01);
  }
  for(const bearing of [0,90]){
    await section.locator('[data-bearing="'+bearing+'"]').click();
    await section.locator('.crust-bands path').first().waitFor({state:'attached'});
  }
  await section.locator('.open-cutaway').click();
  const settled=()=>page.waitForFunction(()=>earth.geology.crustProfile&&!earth.targetCamera);
  await settled();
  const inspect=()=>page.evaluate(async()=>{
    const {sectionVector}=await import('/section-geometry.js'),{Vector3}=await import('three');
    const e=earth,g=e.geology,f=g.frame,{left,right,top,bottom}=e.labelBounds,points=[];
    for(const along of [-800,0,800])for(const depth of [0,700]){
      const p=new Vector3().fromArray(sectionVector(along,depth,f)).project(e.camera);
      const x=(1+p.x)*e.container.clientWidth/2,y=(1-p.y)*e.container.clientHeight/2;
      points.push({x,y});
    }
    return {inBounds:points.every(({x,y})=>x>=left&&x<=right&&y>=top&&y<=bottom),
      bearing:f.bearing,lat:g.crustProfile.frame.lat,columns:g.crustProfile.samples.length,
      fit:!!e.depthFrame?.section,gl:e.renderer.getContext().getError()};
  });
  const result=await inspect();
  assert.deepEqual(result,{inBounds:true,bearing:90,lat:event.lat,columns:33,fit:true,gl:0});
  await page.screenshot({path:'artifacts/event-profile-'+name+'.png',scale:'css'});
  const fit=page.locator('#section-fit');
  await fit.click();await settled();
  assert.equal(await page.evaluate(()=>earth.depthOffset),null);
  await fit.click();await settled();
  assert.deepEqual(await inspect(),result);
  if(phone){
    await page.setViewportSize({width:844,height:390});await page.waitForFunction(()=>earth.renderWidth===earth.container.clientWidth&&!earth.targetCamera);
    assert.deepEqual(await inspect(),result);
  }
  await page.getByRole('button',{name:'Exit cutaway',exact:true}).click();
  assert.ok(await page.evaluate(()=>!earth.geology.section&&!earth.geology.crustProfile&&!earth.depthFrame?.section));
  assert.equal(requests.length,2);
  assert.deepEqual(errors,[]);
  console.log(name,result);
 }finally{await browser.close();}
}
