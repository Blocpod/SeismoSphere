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
  const event=await page.evaluate(phone=>{
   const e=earth.events.filter(e=>e.type==='earthquake'&&e.depth>=0&&e.depth<=800)
     .sort((a,b)=>phone?b.mag-a.mag:b.depth-a.depth)[0];
   earth.onSelect(e);return e;
  },phone);
  await page.click('#event-rays',{timeout:10000});
  const lab=page.locator('#ray-lab');
  const status=lab.locator('[role=status]');
  async function ready(){
   await page.waitForFunction(()=>document.querySelector('#ray-lab form button')?.disabled===false);
   assert.equal(await lab.locator('canvas[tabindex]').count(),1,await status.innerText());
   await page.waitForFunction(()=>document.querySelector('.ray-view canvas').width>300);
   assert.ok(await lab.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  }
  await ready();
  const slider=lab.locator('input[type=range]');
  await lab.locator('.ray-time button').click();
  await page.waitForFunction(()=>document.querySelector('.ray-time input').valueAsNumber>2);
  await lab.locator('.ray-time button').click();
  await slider.fill('525');
  assert.match(await lab.locator('.ray-readout').innerText(),/core/);
  await lab.locator('input[type=checkbox]').check();
  await lab.evaluate(d=>d.scrollTop=0);
  await page.screenshot({path:'artifacts/rays-'+name+'.png',scale:'css'});
  console.log(name,event.id,await status.innerText(),await lab.locator('.ray-depth').innerText());
  await lab.locator('.ray-jump').click();
  assert.equal(await lab.locator('.ray-depth').innerText(),'At receiver');
  const [file]=await Promise.all([page.waitForEvent('download'),lab.locator('.ray-save').click()]);
  const {readFile}=await import('node:fs/promises');
  const data=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(data.event.id,event.id);
  assert.ok(data.arrivals.some(a=>a.phase==='PKIKP'&&a.samples.length>20));
  if(phone)await lab.locator('.ray-edit').click();
  await lab.locator('select[name=preset]').selectOption('70');
  await lab.locator('select[name=model]').selectOption('ak135');
  await lab.locator('form button').click();
  await ready();
  assert.match(await status.innerText(),/ak135 · 70/);
  await lab.locator('input[type=checkbox]').uncheck();
  await slider.fill('415');
  await lab.evaluate(d=>d.scrollTop=0);
  await page.screenshot({path:'artifacts/rays-mantle-'+name+'.png',scale:'css'});
  await lab.locator('header button').click();
  await lab.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>earth.raySectionOpen),false);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}
