import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {mkdirSync,readFileSync} from 'node:fs';
import {clickGlobeControl} from './browser-controls.mjs';

const require=createRequire(import.meta.url);
const {webkit,chromium}=require(process.env.PLAYWRIGHT_PATH??join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
mkdirSync('artifacts',{recursive:true});
for(const mobile of [true,false]){
 const browser=mobile?await webkit.launch():await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage(mobile?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(process.env.SEISMOSPHERE_URL??'http://127.0.0.1:4318/');
  await page.waitForSelector('.event-row',{state:'attached'});
  await page.evaluate(async()=>{
   const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
   Earth.prototype.animate=function(...args){window.earth=this;Earth.prototype.animate=animate;return animate.apply(this,args);};
  });
  await page.waitForFunction(()=>window.earth?.points&&!document.querySelector('#refresh').disabled);
  await clickGlobeControl(page,'depth-shell-open');
  await page.locator('#shell-depth').fill('555');
  await page.selectOption('#depth-shell select','100');
  const check=async()=>{
   const data=await page.evaluate(()=>{
    const {events}=earth.points.userData,weights=earth.points.geometry.attributes.depthFocus.array;
    const s=earth.depthShell.evidence;
    const expected=events.map(e=>s?(Math.abs(e.depth-s.center)<=s.halfWidth?1:-1):0);
    return {match:expected.every((v,i)=>v===weights[i]),expected:expected.filter(v=>v===1).length,band:s,error:earth.renderer.getContext().getError()};
   });
   assert.ok(data.match);assert.equal(data.band?.count??0,data.expected);assert.equal(data.error,0);
   return data.band;
  };
  const band=await check();
  assert.ok(band.total>0);
  for(const [width,height] of mobile?[[390,844],[320,658],[844,390],[390,844]]:[[1440,960]]){
   await page.setViewportSize({width,height});
   await page.waitForFunction(w=>earth.renderWidth===w,width);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const png=await page.screenshot({path:`artifacts/depth-shell-${width}.png`,scale:'css'});
   // Inspect the actual browser composite, not only the WebGL framebuffer.
   const lit=await page.evaluate(async src=>{
    const image=new Image();image.src=src;await image.decode();
    const {left,right,top,bottom}=earth.labelBounds;
    const rect=earth.container.getBoundingClientRect(),radius=Math.min(right-left,bottom-top)*.32;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,rect.left+(left+right)/2-radius,rect.top+(top+bottom)/2-radius,2*radius,2*radius,0,0,96,96);
    const data=ctx.getImageData(0,0,96,96).data;
    return data.filter((v,i)=>i%4===2&&v>85).length;
   },'data:image/png;base64,'+png.toString('base64'));
   assert.ok(lit>50,`Earth missing at ${width} px (${lit} bright pixels)`);
  }
  await page.evaluate(()=>earth.setDepth(25));
  assert.equal((await check()).clamped,true);
  await page.evaluate(()=>earth.setDepth(1));
  if(!mobile){
   await clickGlobeControl(page,'figure-open');
   await page.getByRole('button',{name:'Capture current Earth',exact:true}).click();
   await page.locator('.figure-downloads').waitFor({timeout:45000});
   for(const type of ['json','svg']){
    const pending=page.waitForEvent('download');
    await page.click('#figure-'+type);
    await (await pending).saveAs('artifacts/depth-shell.'+type);
   }
   const report=JSON.parse(readFileSync('artifacts/depth-shell.json','utf8'));
   assert.equal(report.evidence.layers.presentation.depthShell.center,555);
   assert.match(readFileSync('artifacts/depth-shell.svg','utf8'),/Depth 555 ± 100 km/);
   await page.keyboard.press('Escape');
  }
  await page.click('.shell-close');
  assert.equal(await check(),null);
  assert.deepEqual(errors,[]);
  console.log(mobile?'WebKit portrait and landscape':'Edge and publication export',band);
 }finally{await browser.close();}
}
