import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';

const require=createRequire(import.meta.url);
const {chromium,webkit}=require(require.resolve('playwright',{paths:[
 process.cwd(),join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
await mkdir('artifacts',{recursive:true});
for(const phone of [false,true]){
 const name=phone?'webkit-mobile':'edge-desktop';
 const browser=phone?await webkit.launch():await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage(phone?
   {viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:
   {viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
  await page.evaluate(async()=>{
   const {Earth}=await import('/globe.js'),animate=Earth.prototype.animate;
   Earth.prototype.animate=function(...args){
    window.globeCheck=this;Earth.prototype.animate=animate;
    return animate.apply(this,args);
   };
  });
  await page.waitForFunction(()=>{
   const e=window.globeCheck;
   return e?.points&&e.oceanDepth.value&&e.night.image&&e.surfaceMaterial.map.image&&
    e.clouds.material.uniforms.cloudMap.value.image&&!document.querySelector('#refresh').disabled;
  },null,{timeout:60000});
  for(const [view,lat,lon] of [['pacific',4,151],['americas',12,-95]]){
   await page.evaluate(({lat,lon})=>{
    const e=window.globeCheck;
    e.setSunlight(null,false,true);
    e.focus({lat,lon},e.baseDistance);
   },{lat,lon});
   await page.waitForFunction(()=>!window.globeCheck.targetCamera);
   await page.screenshot({path:`artifacts/${name}-${view}.png`,scale:'css'});
  }
  const result=await page.evaluate(async()=>{
   const T=await import('/vendor/three.module.js'),e=window.globeCheck,r=e.renderer;
   const checks=[];
   function draw(){
    e.needsFrame=true;e.animate(performance.now());
    checks.push([e.clouds.visible,!!e.relief.evidence()?.display.terrainLighting,r.getContext().getError()]);
   }
   e.setSunlight(Date.now(),true,false);draw();
   e.cloudsEnabled=false;e.syncPresentation();draw();
   e.setScientific(true);draw();
   e.relief.enabled=true;e.relief.colors=true;e.relief.sync();draw();
   e.setScientific(false);draw();
   e.relief.colors=false;e.relief.sync();draw();
   e.relief.enabled=false;e.relief.sync();e.cloudsEnabled=true;e.syncPresentation();draw();
   const capture=e.captureFigure(640,480).image.startsWith('data:image/png;base64,');
   // Render the production materials without a depth occluder. Both probes
   // project inside the frame. Only the second lies behind the tangent plane.
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.01,100);
   camera.position.z=4;
   const target=new T.WebGLRenderTarget(256,256),previous=r.getRenderTarget();
   const pixels=new Uint8Array(256*256*4);
   const count=object=>{
    scene.add(object);
    r.render(scene,camera);
    r.readRenderTargetPixels(target,0,0,256,256,pixels);
    scene.remove(object);
    object.material.dispose();
    return pixels.filter((v,i)=>i%4===3&&v>8).length;
   };
   const samples=[];
   try{
    r.setRenderTarget(target);
    for(const z of [.35,.22]){
     const p=[Math.sqrt(1.009**2-z*z),0,z],events=[{time:e.asOf,mag:6,type:'earthquake'}];
     const surface=e.eventPoints(events,p,true),depth=e.eventPoints(events,p,false);
     const volcano=e.surfacePoints(surface.geometry,{color:0xffffff,size:18,sizeAttenuation:false});
     samples.push([count(surface),count(volcano),count(depth)]);
     surface.geometry.dispose();depth.geometry.dispose();
    }
   }finally{r.setRenderTarget(previous);target.dispose();}
   return {checks,capture,samples,error:r.getContext().getError()};
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(result.checks,[[true,true,0],[false,true,0],[false,false,0],[false,false,0],
   [false,false,0],[false,true,0],[true,true,0]]);
  assert.equal(result.error,0);
  assert.ok(result.capture);
  assert.deepEqual(result.samples.map(row=>row.map(Boolean)),[[true,true,true],[false,false,true]]);
  console.log(name,result);
 }finally{await browser.close();}
}
