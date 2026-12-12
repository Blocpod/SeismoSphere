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
 try{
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
  await page.waitForFunction(()=>window.earth?.points&&earth.cinematicMaterial.map.image&&earth.oceanDepth.value&&
    !document.querySelector('#refresh').disabled,null,{timeout:60000});
  if(phone)await page.click('[data-mobile=watches]');
  await page.locator('.forecast-row').filter({hasText:/midpoint/i}).first().click();
  const d=page.locator('#pair-history');
  const result=page.waitForResponse(r=>r.url().includes('/api/watch-analogues?'));
  if(phone)await page.click('#watch-history');
  else{
   await page.fill('#command-input','Has this configuration happened before?');
   await page.press('#command-input','Enter');
  }
  const data=await (await result).json();
  assert.ok(data.matches?.length>1,data.error??'Load a catalog with at least two analogues');
  await d.locator('canvas').first().waitFor();
  const bitmap=()=>d.locator('canvas').last().evaluate(el=>el.toDataURL().slice(0,3000));
  const before=await bitmap();
  await d.locator('.pair-tilt').click();
  assert.notEqual(before,await bitmap());
  await d.locator('.pair-next').click();
  assert.equal(await d.locator('select').inputValue(),'1');
  await d.locator('.pair-play').click();
  await d.locator('output').filter({hasText:'Day 1 /'}).waitFor();
  await d.locator('.pair-play').click();
  await d.locator('[type=range]').press('End');
  const band=data.matches[1].days.reduce((s,x)=>s+x.inBand,0);
  assert.ok((await d.locator('.pair-days').textContent()).includes(band+' in M'));
  await d.locator('.pair-compare').click();
  const row=data.matches[1];
  assert.equal(row.atLaterSource,row.days.reduce((s,x)=>s+x.sourceCount,0));
  assert.ok((await d.locator('.pair-days').textContent()).includes(row.atLaterSource+' in band near B'));
  await d.evaluate(el=>{document.activeElement.blur();el.scrollTop=0;});
  await page.screenshot({path:'artifacts/watch-history-'+name+'.png',scale:'css'});
  await d.locator('.pair-log summary').click();
  assert.equal(await d.locator('ol li').count(),data.windowDays);
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await d.locator('.pair-head button').click();
  await d.waitFor({state:'detached'});
  if(!phone){
    await page.fill('#command-input','Replay this configuration through every historical analogue');
    await page.press('#command-input','Enter');
    await d.locator('.pair-play').filter({hasText:'Pause'}).waitFor();
    assert.ok(await d.locator('input[type=checkbox]').isChecked());
    await page.waitForFunction(()=>document.querySelector('#pair-history select').selectedIndex===1);
    await d.locator('.pair-play').click();
    await d.locator('.pair-head button').click();
  }
  assert.deepEqual(errors,[]);
  console.log(name,data.examined,data.matches.length,band);
 }catch(e){
  await page.screenshot({path:'artifacts/watch-history-error-'+name+'.png',scale:'css'});
  throw e;
 }finally{await browser.close();}
}
