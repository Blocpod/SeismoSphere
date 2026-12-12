import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {homedir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const {chromium,webkit}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
await mkdir('artifacts',{recursive:true});
// Run the real import and review workflow against a disposable database.
const socket=createServer().listen(0,'127.0.0.1');
await once(socket,'listening');
const port=socket.address().port;
socket.close();await once(socket,'close');
const root='http://127.0.0.1:'+port;
const host=spawn(process.execPath,['server/index.mjs'],{
 windowsHide:true,env:{...process.env,PORT:String(port),SEISMO_TEST_MODE:'1',SEISMO_DB:':memory:'},
 stdio:['ignore','pipe','inherit']
});
try{
 await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(Error('Test host timed out')),15000);
  host.stdout.on('data',data=>{if(String(data).includes(root)){clearTimeout(timeout);resolve();}});
  host.on('error',reject);
 });
 for(const mobile of [false,true]){
  const name=mobile?'mobile':'desktop';
  const browser=await (mobile?webkit.launch():chromium.launch({channel:'msedge'}));
  try{
   const page=await browser.newPage(mobile?
    {viewport:{width:360,height:780},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'}:
    {viewport:{width:1440,height:960},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await page.goto(root,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!document.querySelector('#refresh').disabled&&document.querySelector('.event-row'),null,{timeout:120000});
   await page.selectOption('#camera-destination','strongest');
   await page.click('#event-reports');
   const dialog=page.locator('#catalog-links');
   const panel=dialog.locator('.link-workspace');
   await panel.waitFor();
   if(!mobile){
    await dialog.locator('[data-fetch]').click();
    await dialog.locator('[data-receipt]').waitFor({timeout:90000});
    await panel.waitFor();
   }
   console.log(name,await dialog.locator('[data-status]').textContent());
   assert.match(await dialog.locator('[data-coverage]').textContent(),/Retrieval recorded/);
   assert.equal(await dialog.locator('article').count(),2);
   assert.equal(await dialog.locator('article b').first().textContent(),'USGS');
   assert.equal(await dialog.locator('article b').last().textContent(),'EMSC');
   assert.match(await dialog.locator('.link-plot').getAttribute('aria-label'),/From EMSC to USGS/);
   assert.doesNotMatch(await dialog.locator('.link-plot').innerHTML(),/NaN|Infinity/);
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
   await dialog.evaluate(el=>el.scrollTop=0);
   await page.screenshot({path:'artifacts/compare-event-'+name+'.png',scale:'css'});
   await dialog.locator('[data-pair]').click();
   const terrain=page.locator('#terrain-inspector');
   await terrain.locator('[data-pair-zoom]').click();
   await terrain.locator('[data-pair-zoom]').filter({hasText:'Zoom out'}).waitFor();
   await page.screenshot({path:'artifacts/compare-origins-'+name+'.png',scale:'css'});
   await terrain.locator('header button').click();
   if(!mobile){
    const reason=dialog.locator('textarea');
    await reason.fill('Temporary browser test');
    await dialog.locator('[name=decision]').selectOption('unresolved');
    await dialog.locator('[data-check]').click();
    await panel.waitFor();
    assert.equal(await reason.inputValue(),'Temporary browser test');
    await dialog.locator('form button').click();
    await dialog.locator('[data-status]').filter({hasText:'Review saved'}).waitFor();
   }
   assert.match(await dialog.locator('[data-decision]').textContent(),/Unresolved/);
   await dialog.locator('[data-close]').click();
   await page.evaluate(()=>document.querySelector('#catalog-links-open').click());
   await panel.waitFor();
   assert.equal(await dialog.locator('article b').first().textContent(),'EMSC');
   assert.match(await dialog.locator('[data-decision]').textContent(),/Unresolved/);
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 }
}finally{host.kill();}
