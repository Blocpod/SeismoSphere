import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
const edge=process.env['ProgramFiles(x86)'];
const channel=edge&&existsSync(join(edge,'Microsoft/Edge/Application/msedge.exe'))?'msedge':'chrome';
const root='http://127.0.0.1:4318',browser=await chromium.launch({channel,headless:true});
try {
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 let calculations=0;
 page.on('request',r=>{if(r.url().startsWith(root+'/api/analysis?'))calculations++;});
 const started=Date.now();const refreshed=page.waitForResponse(r=>r.url()===root+'/api/refresh'&&r.request().method()==='POST',{timeout:120000});
 await page.goto(root);const feed=await(await refreshed).json();assert.equal(feed.status,'live');assert.ok(feed.fetchedAt>=started);
 await page.waitForFunction(()=>!document.querySelector('#refresh').disabled,null,{timeout:60000});
 assert.equal(calculations,1);
 assert.ok(await page.locator('#activity-open').isVisible());
 assert.match(await page.locator('#feed-status').innerText(),/LIVE DATA/);assert.ok(await page.locator('.event-row').count()>0);
 await page.route('**/api/refresh',r=>r.fulfill({json:{status:'stale',error:'Controlled offline test'}}));
 await page.reload();await page.locator('#feed-status').filter({hasText:'SYNC FAILED'}).waitFor({timeout:60000});assert.ok(await page.locator('.event-row').count()>0);assert.deepEqual(errors,[]);
 assert.equal(await page.locator('#timeline-mode').innerText(),'SAVED CATALOG');
 assert.ok(await page.locator('#activity-open').isHidden());
 await page.locator('#feed-status').click();
 const dialog=page.locator('#catalog-details');
 assert.match(await dialog.innerText(),/Controlled offline test/);
 assert.match(await dialog.innerText(),/Latest earthquake/);
 let release,entered,requests=0;const gate=new Promise(resolve=>release=resolve),handled=new Promise(resolve=>entered=resolve);
 await page.unroute('**/api/refresh');await page.route('**/api/refresh',async r=>{requests++;entered();await gate;await r.fulfill({json:feed});});
 const reconnect=page.waitForRequest(r=>r.url()===root+'/api/refresh');
 await dialog.locator('.primary').click();
 await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});await reconnect;await handled;
 assert.equal(requests,1);release();await page.waitForFunction(()=>!document.querySelector('#refresh').disabled);
 assert.match(await page.locator('#feed-status').innerText(),/LIVE DATA/);
 assert.equal(await dialog.locator('h2').textContent(),'LIVE DATA');
 assert.equal(await page.locator('#timeline-mode').innerText(),'LIVE CATALOG');
 assert.ok(await page.locator('#activity-open').isVisible());
 assert.equal(await page.locator('#activity-open span').textContent(),'');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({channel,launchRefresh:true,fetchedAt:new Date(feed.fetchedAt),events:feed.count,offlineSavedCatalog:true,reconnectRefresh:true,overlappingRequests:requests,errors}));
} finally {await browser.close();}
