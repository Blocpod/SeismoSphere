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
  const lighting=await page.evaluate(async()=>{
   const T=await import('/vendor/three.module.js'),e=globeCheck,r=e.renderer;
   if(e.clouds.material.uniforms.cityMap.value!==e.night)throw Error('Cloud lighting map out of sync');
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.01,100);
   camera.position.z=4;
   const material=e.clouds.material.clone(),shell=new T.Mesh(e.clouds.geometry,material);
   scene.add(shell);
   const target=new T.WebGLRenderTarget(64,64),prior=r.getRenderTarget();
   const texture=value=>{
    const t=new T.DataTexture(new Uint8Array([value,value,value,255]),1,1);
    t.needsUpdate=true;return t;
   };
   const cloud=texture(145),dark=texture(0),bright=texture(90);
   material.uniforms.cloudMap.value=cloud;
   function sample(map,z){
    material.uniforms.cityMap.value=map;
    material.uniforms.sun.value.set(0,0,z);
    r.render(scene,camera);
    const pixel=new Uint8Array(4);
    r.readRenderTargetPixels(target,32,32,1,1,pixel);
    return [...pixel];
   }
   try{
    r.setRenderTarget(target);
    return [sample(dark,-1),sample(bright,-1),sample(dark,1),sample(bright,1)];
   }finally{
    r.setRenderTarget(prior);
    for(const item of [material,cloud,dark,bright,target])item.dispose();
   }
  });
  const [dark,city,day,dayCity]=lighting;
  assert.ok(city[0]>dark[0]+10&&city[3]===dark[3],JSON.stringify(lighting));
  assert.deepEqual(day,dayCity);
  console.log(name,'cloud night, city and daylight samples',dark,city,day);
  for(const [view,lat,lon] of [['pacific',4,151],['americas',12,-95]]){
   await page.evaluate(({lat,lon})=>{
    const e=window.globeCheck;
    e.setSunlight(e.sunTime,false,true);
    e.focus({lat,lon},e.baseDistance);
   },{lat,lon});
   await page.waitForFunction(()=>!window.globeCheck.targetCamera);
   const detail=await page.evaluate(()=>{
    const e=globeCheck,m=e.surfaceMarkers,attrs=e.points.geometry.attributes;
    const samples=m.visiblePoints.filter(p=>attrs.ringGain.getX(p.index)>.5);
    const toggle=document.getElementById('ring-detail-toggle');
    const ids=()=>m.visiblePoints.map(p=>p.index).join(',');
    const before=ids();
    toggle.click();m.update();
    const off=!attrs.ringGain.array.some(Boolean)&&toggle.getAttribute('aria-pressed')==='false'&&ids()===before;
    toggle.click();m.update();
    return {off,on:toggle.getAttribute('aria-pressed')==='true'&&ids()===before,
      small:samples.filter(p=>e.points.userData.events[p.index].mag<4).length,
      enhanced:samples.length,visible:m.visiblePoints.length};
   });
   assert.ok(detail.off&&detail.on&&detail.enhanced>0,JSON.stringify(detail));
   console.log(name,view,detail);
   await page.screenshot({path:`artifacts/${name}-${view}.png`,scale:'css'});
  }
  // Pin the display clock before testing that the camera alone preserves it.
  // A real catalog broadcast can advance Live Earth during a 3.4 s flight.
  const liveTime=await page.evaluate(()=>globeCheck.asOf);
  await page.locator('#timeline-slider').fill('-1');
  await page.waitForFunction(time=>globeCheck.asOf<=time-3500000&&globeCheck.sunTime===globeCheck.asOf&&globeCheck.points?.visible,liveTime,{timeout:45000});
  for(const mode of ['sunrise','sunset']){
   await page.emulateMedia({reducedMotion:mode==='sunset'?'reduce':'no-preference'});
   await page.waitForFunction(reduced=>globeCheck.reduced===reduced,mode==='sunset');
   const before=await page.evaluate(()=>[globeCheck.sunTime,globeCheck.events.length,localStorage.getItem('seismosphere-light')]);
   assert.ok(Number.isFinite(before[0]));
   await page.selectOption('#camera-destination',mode);
   if(mode==='sunrise'){
    await page.waitForFunction(()=>globeCheck.cameraMove?.duration===3400,null,{timeout:6000});
    await page.waitForFunction(()=>!globeCheck.targetCamera);
   }
   await page.waitForFunction(()=>globeCheck.followTime&&!globeCheck.needsFrame);
   const check=await page.evaluate(()=>{
     const e=globeCheck;
     const p=e.camera.position.clone().cross(e.localSun.value);
     return {time:e.sunTime,events:e.events.length,pref:localStorage.getItem('seismosphere-light'),
       night:e.camera.position.dot(e.localSun.value)<0,impact:p.length(),moving:!!e.targetCamera,
       layer:document.querySelector('#sunlight-toggle').getAttribute('aria-pressed')};
   });
   assert.deepEqual([check.time,check.events,check.pref],before);
   assert.ok(check.night&&!check.moving&&check.layer==='true'&&Math.abs(check.impact-(mode==='sunrise'?1.014:.999))<1e-6,JSON.stringify(check));
   await page.screenshot({path:'artifacts/'+name+'-'+mode+'.png',scale:'css'});
   console.log(name,mode,check.impact);
  }
  const disc=await page.evaluate(async()=>{
    const T=await import('/vendor/three.module.js'),e=globeCheck,r=e.renderer;
    const camera=new T.PerspectiveCamera(36,1,.01,100),scene=new T.Scene();
    const sky=e.sunDisc.clone(),sun=e.localSun.value;
    scene.add(sky);
    const target=new T.WebGLRenderTarget(320,320),prior=r.getRenderTarget();
    const pixels=new Uint8Array(320*320*4);
    function sample(clearance){
      const side=new T.Vector3(-sun.z,0,sun.x).normalize();
      camera.position.copy(sun).multiplyScalar(-Math.sqrt(16-clearance**2)).addScaledVector(side,clearance);
      camera.lookAt(0,0,0);
      r.render(scene,camera);
      r.readRenderTargetPixels(target,0,0,320,320,pixels);
      return pixels.filter((n,i)=>i%4===0&&n>140).length;
    }
    try{
      r.setRenderTarget(target);
      return [sample(.92),sample(1.045)];
    }finally{r.setRenderTarget(prior);target.dispose();}
  });
  assert.ok(disc[0]===0&&disc[1]>8,JSON.stringify(disc));
  console.log(name,'solar disc coverage behind Earth and above horizon',disc);
  await page.emulateMedia({reducedMotion:'no-preference'});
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
   if(e.sunDisc.visible)throw Error('Solar disc remained in scientific mode');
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
   const samples=[],footprints=[];
   try{
    r.setRenderTarget(target);
    // Measure the alpha coverage of the actual shader, with the same
    // event under the camera, at the horizon and in an unstyled capture.
    for(const [angle,adapt,mag=6,gain=0] of [[0,1],[64,1],[64,0],[0,1,2,0],[0,1,2,1],[0,0,2,1]]){
     const a=angle*Math.PI/180,x=1.009*Math.sin(a),z=1.009*Math.cos(a);
     camera.setViewOffset(256,256,128*x/(4-z)/Math.tan(Math.PI*35/360),0,256,256);
     const marker=e.eventPoints([{time:e.asOf,mag,type:'earthquake'}],[x,0,z],true);
     marker.geometry.attributes.ringGain.setX(0,gain);
     marker.material.uniforms.adaptRings.value=adapt;
     marker.material.uniforms.pixelScale.value=900;
     marker.onBeforeRender=()=>{marker.material.uniforms.density.value=1;};
     count(marker);
     marker.geometry.dispose();
     let minX=256,minY=256,maxX=0,maxY=0;
     for(let j=0;j<256*256;j++)if(pixels[j*4+3]>98){
       const px=j%256,py=Math.floor(j/256);
       minX=Math.min(px,minX);maxX=Math.max(px,maxX);
       minY=Math.min(py,minY);maxY=Math.max(py,maxY);
     }
     footprints.push([maxX-minX+1,maxY-minY+1,pixels[(128*256+128)*4+3]]);
    }
    camera.clearViewOffset();
    for(const z of [.35,.22]){
     const p=[Math.sqrt(1.009**2-z*z),0,z],events=[{time:e.asOf,mag:6,type:'earthquake'}];
     const surface=e.eventPoints(events,p,true),depth=e.eventPoints(events,p,false);
     const volcano=e.surfacePoints(surface.geometry,{color:0xffffff,size:18,sizeAttenuation:false});
     samples.push([count(surface),count(volcano),count(depth)]);
     surface.geometry.dispose();depth.geometry.dispose();
    }
   }finally{r.setRenderTarget(previous);target.dispose();}
   return {checks,capture,samples,footprints,error:r.getContext().getError()};
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(result.checks,[[true,true,0],[false,true,0],[false,false,0],[false,false,0],
   [false,false,0],[false,true,0],[true,true,0]]);
  assert.equal(result.error,0);
  assert.ok(result.capture);
  assert.deepEqual(result.samples.map(row=>row.map(Boolean)),[[true,true,true],[false,false,true]]);
  console.log(name,result);
  const [center,limb,plain,small,enhanced,captured]=result.footprints;
  for(const [w,h,alpha] of [center,limb,plain])assert.ok(w>12&&h>15&&alpha>180);
  assert.ok(enhanced[0]>small[0]*1.4&&enhanced[1]>small[1]*1.4&&enhanced[2]>180);
  assert.deepEqual(captured,small);
  assert.ok(Math.abs(center[0]-center[1])<=2);
  assert.ok(limb[0]<limb[1]*.86);
  assert.ok(Math.abs(plain[0]-plain[1])<=2);

  // Select a real event by its outer ring beyond the usual center hit area.
  const id=await page.evaluate(()=>globeCheck.points.userData.events.find(e=>e.type==='earthquake'&&e.mag>=5.1).id);
  await page.locator('#event-search').evaluate((input,id)=>{input.value=id;input.dispatchEvent(new Event('input'));},id);
  await page.evaluate(()=>{
   const e=globeCheck;
   e.focus(e.points.userData.events[0],1.42,false,{regional:true});
  });
  await page.waitForFunction(()=>!globeCheck.targetCamera&&globeCheck.surfaceMarkers.rings?.length===1);
  const hit=await page.evaluate(()=>{
    const e=globeCheck,p=e.surfaceMarkers.rings[0],rect=e.renderer.domElement.getBoundingClientRect();
    return {x:rect.left+p.x+.46*p.ring.diameter,y:rect.top+p.y,offset:.46*p.ring.diameter};
  });
  assert.ok(hit.offset>(phone?22:9));
  if(!phone){
   await page.mouse.move(hit.x,hit.y);
   const tip=page.locator('.globe-readout');
   await tip.waitFor({timeout:4000});
   assert.equal(await tip.locator('strong').textContent(),await page.evaluate(()=>globeCheck.points.userData.events[0].place));
   await page.screenshot({path:'artifacts/globe-hover.png'});
   await page.keyboard.press('Escape');
   assert.ok(await tip.isHidden());
  }
  if(phone)await page.touchscreen.tap(hit.x,hit.y);else await page.mouse.click(hit.x,hit.y);
  await page.waitForFunction(id=>globeCheck.selected?.id===id,id,{timeout:5000});
  assert.deepEqual(errors,[]);
  console.log(name,'outer ring picked at',hit.offset.toFixed(1),'CSS px');
 }finally{await browser.close();}
}
