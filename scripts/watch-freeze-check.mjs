import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {prospectiveFixture} from './prospective-fixture.mjs';

const require=createRequire(import.meta.url);
const {chromium,webkit}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
const directory=await mkdtemp(join(tmpdir(),'seismo-watch-freeze-'));
const file=join(directory,'fixture.sqlite');
prospectiveFixture(file);
const listener=createServer().listen(0,'127.0.0.1');
await once(listener,'listening');
const {port}=listener.address();
await new Promise(r=>listener.close(r));
const root='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['server/index.mjs'],{windowsHide:true,
 env:{...process.env,PORT:String(port),SEISMO_TEST_MODE:'1',SEISMO_DB:file},stdio:['ignore','pipe','inherit']});
try{
 await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Test server startup timed out')),12000);
   child.stdout.on('data',chunk=>{
     if(String(chunk).includes('SeismoSphere running')){clearTimeout(timer);resolve();}
   });
 });
 const ledger=()=>fetch(root+'/api/ledger').then(r=>r.json());
 for(const phone of [false,true]){
   const browser=await (phone?webkit.launch():chromium.launch({channel:'msedge'}));
   try{
     const before=await ledger(),errors=[];
     const page=await browser.newPage(phone?{viewport:{width:320,height:690},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:960}});
     page.setDefaultTimeout(15000);
     page.on('pageerror',e=>errors.push(e.message));
     await page.route('**/api/refresh',route=>route.fulfill({json:{status:'live',fetchedAt:Date.now()}}));
     await page.goto(root);
     if(phone)await page.click('[data-mobile=watches]');
     const row=page.locator('.forecast-row').first();
     await row.click();
     const key=await row.getAttribute('data-forecast');
     await page.click('#watch-review');
     const lock=page.locator('.review-lock button');
     const response=page.waitForResponse(r=>r.url()===root+'/api/issue');
     await lock.click();
     const {issued,error}=await (await response).json();
     assert.equal(error,undefined);
     assert.equal(issued.length,3);
     const ds=issued.find(f=>f.engine==='DS');
     assert.equal(ds.key,key);
     assert.equal(ds.validFrom,ds.issuedAt);
     assert.ok(issued.every(f=>f.snapshotId===ds.snapshotId&&f.validFrom===ds.validFrom&&f.validUntil===ds.validUntil));
     const button=page.locator('#issue-selected');
     await button.filter({hasText:ds.id}).waitFor({state:'attached'});
     assert.ok(await button.isDisabled());
     await page.click('#watch-review');
     await page.locator('.review-status').filter({hasText:ds.id}).waitFor();
     assert.ok(await lock.isHidden());
     await page.click('.review-close');
     await page.click('.close-selection');
     if(phone)await page.click('[data-mobile=watches]');
     assert.equal(await row.getAttribute('data-forecast'),ds.id);
     await row.click();
     assert.ok(await button.isDisabled());
     const retry=await page.evaluate(async body=>(await fetch('/api/issue',{
       method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
     })).json(),(await response).request().postDataJSON());
     assert.deepEqual(retry.issued,[]);
     await button.filter({hasText:ds.id}).waitFor({state:'attached'});
     const after=await ledger();
     assert.equal(after.forecasts.length,before.forecasts.length+3);
     assert.ok(after.integrity.valid);
     assert.deepEqual(errors,[]);
     console.log(phone?'WebKit 320px':'Edge desktop',ds.id,'matched controls, exact window, duplicate recovery and chain OK');
   }finally{await browser.close();}
 }
}finally{
 if(child.exitCode===null){const exit=once(child,'exit');child.kill();await exit;}
 await rm(directory,{recursive:true,force:true});
}
