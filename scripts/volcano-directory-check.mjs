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
  await page.waitForFunction(()=>[earth.volcanoActivity,earth.weeklyVolcanoes,earth.nasaVolcanoes].every(l=>l.eligible()&&l.group.visible));
  const match=await page.evaluate(()=>{
    const site=earth.volcanoActivity.displayed.find(v=>v.number&&earth.weeklyVolcanoes.displayed.some(w=>w.number===v.number&&w.lat===v.lat&&w.lon===v.lon));
    if(!site)throw Error('Need coincident USGS and weekly volcano markers.');
    earth.focus(site,1.55,false,{regional:true});return site;
  });
  await page.waitForFunction(()=>!earth.targetCamera);
  const point=await page.evaluate(v=>{
    const e=earth,p=e.camera.position.clone().setFromSphericalCoords(1.015,(90-v.lat)*Math.PI/180,(90+v.lon)*Math.PI/180).project(e.camera);
    const rect=e.renderer.domElement.getBoundingClientRect();
    return {x:rect.left+(1+p.x)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2};
  },match);
  await page.screenshot({path:'artifacts/volcano-site-'+name+'.png',scale:'css'});
  if(phone)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
  const d=page.locator('#volcano-directory');
  console.log(name,match.name,await page.locator('dialog[open]').evaluateAll(arr=>arr.map(d=>d.id)),errors);
  await d.waitFor({timeout:6000});
  async function loaded(){
    await page.waitForFunction(()=>document.querySelector('.vd-block small').textContent.includes('104 km'),null,{timeout:12000});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  }
  await loaded();
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const epicenters=d.locator('.vd-quakes select');
  const verifyQuakes=async()=>{
    const expected=await page.evaluate(async()=>{
      const {terrainFrame}=await import('/terrain-profile.js');
      const site=document.querySelector('.vd-card[aria-pressed=true]').item.center;
      const frame=terrainFrame(site);
      return earth.events.filter(e=>{
        if(e.type!=='earthquake'||e.time>earth.asOf||!Number.isFinite(e.depth))return false;
        const p=frame.project(e);
        return p&&Math.abs(p.x)<=52&&Math.abs(p.z)<=52;
      }).sort((a,b)=>b.time-a.time);
    });
    assert.deepEqual(await epicenters.evaluate(s=>Array.from(s.options,o=>o.value).slice(1)),expected.map(e=>e.id));
    return expected;
  };
  const events=await verifyQuakes();
  const chosen=d.locator('.vd-card[aria-pressed=true]');
  assert.equal(await chosen.getAttribute('data-kind'),'status');
  assert.ok((await chosen.textContent()).includes(match.alertLevel));
  const sample=async()=>page.evaluate(async url=>{
    const image=new Image();image.src=url;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=40;canvas.height=20;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,40,20);
    const px=ctx.getImageData(0,0,40,20).data;
    return Array.from(px).filter((_,i)=>i%4===0&&i>640&&i<2560);
  },'data:image/png;base64,'+(await d.locator('.vd-block').screenshot()).toString('base64'));
  const initial=await sample();
  await page.screenshot({path:'artifacts/volcano-directory-'+name+'.png',scale:'css'});
  if(events.length){
    // Project an actual WebGL vertex after a keyboard rotation, then hit
    // it in CSS pixels using the same public input path as a user.
    await page.evaluate(async()=>{
      const {Scene,Vector3}=await import('three'),render=Scene.prototype.onAfterRender;
      Scene.prototype.onAfterRender=function(renderer,scene,camera,...args){
        const result=render.call(this,renderer,scene,camera,...args);
        const points=this.children.find(o=>o.isPoints&&o.geometry.attributes.diameter);
        if(renderer.domElement.closest('.vd-block')&&points){
          const r=renderer.domElement.getBoundingClientRect(),attr=points.geometry.attributes.position;
          const targets=Array.from({length:attr.count},(_,i)=>{
            const p=new Vector3().fromBufferAttribute(attr,i).project(camera);
            return {i,x:r.left+r.width*(1+p.x)/2,y:r.top+r.height*(1-p.y)/2};
          });
          const separation=p=>Math.min(...targets.filter(q=>q!==p).map(q=>Math.hypot(p.x-q.x,p.y-q.y)));
          window.quakePoint=targets.sort((a,b)=>separation(b)-separation(a))[0];
          Scene.prototype.onAfterRender=render;
        }
        return result;
      };
    });
    await d.locator('.vd-block canvas').first().press('ArrowRight');
    const p=await page.evaluate(()=>window.quakePoint);
    if(phone)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);
    assert.equal(await epicenters.inputValue(),events[p.i].id);
    const selected=events.at(-1);
    await epicenters.selectOption(selected.id);
    await d.locator('[data-depth]').click();
    const terrain=page.locator('#terrain-inspector');
    await terrain.locator('.terrain-picked').waitFor({timeout:15000});
    assert.equal(await terrain.locator('.terrain-picker option').count(),events.length+1);
    assert.ok((await terrain.locator('.terrain-picked').innerText()).includes(selected.id));
    assert.ok(await terrain.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&
      d.querySelector('.terrain-view').getBoundingClientRect().bottom<=d.querySelector('.terrain-picked').getBoundingClientRect().top));
    await page.screenshot({path:'artifacts/volcano-depths-'+name+'.png',scale:'css'});
    const cut=terrain.locator('[data-cut]'),full=terrain.locator('.terrain-slice input');
    const cuttable=await page.evaluate(async rows=>{
      const {terrainFrame}=await import('/terrain-profile.js');
      const origin=document.querySelector('.vd-card[aria-pressed=true]').item.center;
      const frame=terrainFrame(origin);
      return rows.find(e=>Math.abs(frame.project(e).z)<51&&e.depth>=5)??rows.find(e=>Math.abs(frame.project(e).z)<51);
    },events);
    if(cuttable){
      const pick=terrain.locator('.terrain-picker');
      const idx=await pick.evaluate((s,e)=>Array.from(s.options).findIndex(o=>o.text.includes(e)),new Date(cuttable.time).toISOString().slice(0,19).replace('T',' '));
      assert.ok(idx>0);
      await pick.selectOption({index:idx});
      assert.equal(await cut.innerText(),'Cut to quake');
      await cut.click();
      await page.waitForTimeout(820);
      assert.ok(await full.evaluate(el=>el.valueAsNumber<Number(el.max)));
      assert.ok((await terrain.locator('.terrain-picked').innerText()).includes(cuttable.id));
      assert.ok(!await terrain.locator('.terrain-picked').evaluate(el=>el.classList.contains('outside')));
      await page.screenshot({path:'artifacts/volcano-cut-'+name+'.png',scale:'css'});
      await cut.click();
      assert.equal(await terrain.locator('.terrain-picker option').count(),events.length+1);
    }
    if(selected.time<events[0].time){
      await terrain.locator('.terrain-sequence input').press('Home');
      const count=events.filter(e=>e.time===selected.time).length;
      assert.equal(await terrain.locator('.terrain-picker option').count(),count+1);
      await cut.click();
      assert.ok(await terrain.locator('.terrain-picker option').count()<=count+1);
      await cut.click();
      assert.equal(await terrain.locator('.terrain-picker option').count(),count+1);
    }
    await terrain.locator('header button').click();
    await terrain.waitFor({state:'detached'});
    assert.equal(await epicenters.inputValue(),cuttable?.id??selected.id);
    console.log(name,events.length,'epicenters, picking and depth inspection passed');
  }
  await d.locator('.vd-card[data-kind=weekly]').click();
  await loaded();
  await verifyQuakes();
  assert.equal(await chosen.getAttribute('data-kind'),'weekly');
  await d.locator('.vd-block canvas').first().press('ArrowLeft');
  if(phone)await d.locator('[data-sites]').click();
  const number=await page.evaluate(()=>earth.nasaVolcanoes.displayed.find(v=>v.number&&earth.weeklyVolcanoes.displayed.some(w=>w.number===v.number))?.number);
  assert.ok(number,'Need NASA and weekly records sharing a GVP number');
  await d.locator('input').fill(String(number));
  await d.locator('.vd-row').first().click();
  await loaded();
  await page.screenshot({path:'artifacts/volcano-nasa-'+name+'.png',scale:'css'});
  const changed=await sample();
  assert.ok(changed.filter((x,i)=>Math.abs(x-initial[i])>20).length>45,'Terrain did not visibly change');
  await d.locator('.vd-card[data-kind=nasa]').click();
  await verifyQuakes();
  await d.getByRole('button',{name:'Source details',exact:false}).click();
  await page.locator('#nasa-volcanoes-dialog[open]').waitFor();
  assert.equal(await page.evaluate(()=>earth.nasaVolcanoes.selected.number),number);
  await page.keyboard.press('Escape');
  if(phone)await page.click('[data-mobile="events"]');
  await page.click('#volcano-directory-open');
  await d.locator('input').fill(String(match.number));
  await d.locator('.vd-row').first().click();
  await d.locator('.vd-actions .primary').click();
  await page.waitForFunction(()=>earth.volcanoFocus&&!earth.targetCamera,null,{timeout:10000}).catch(async error=>{
    console.log(await page.evaluate(()=>({focus:earth.volcanoFocus?.record?.id,moving:!!earth.targetCamera,
      dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id),
      note:document.querySelector('.vd-note')?.textContent,terrain:earth.terrainOpen,paused:earth.paused})),errors);
    throw error;
  });
  assert.equal(await page.evaluate(()=>earth.volcanoFocus.record.id),match.id);
  // Fixed fixture at an actual site so this test also covers a deep origin
  // when the current catalog has only shallow nearby events.
  await page.evaluate(async site=>{
    const {openTerrain}=await import('/terrain-inspector.js');
    const {lat,lon}=site;
    const row={lat,lon,depth:601.7,time:earth.asOf,mag:4.5,type:'earthquake',id:'fixture-deep'};
    openTerrain(earth,{lat,lon,place:'Test terrain',volcano:true,blockWidth:104,interpolate:true,
      date:'Fixture',summary:'Test only'},[row,{...row,id:'fixture-later',time:row.time+1}],earth.asOf,{selectedId:row.id});
  },match);
  const deep=page.locator('#terrain-inspector');
  await deep.locator('.terrain-picked').waitFor({timeout:15000});
  assert.equal(await deep.locator('.terrain-picker option').count(),2);
  assert.ok((await deep.locator('.terrain-picked').innerText()).includes('fixture-deep'));
  assert.ok(!await deep.locator('.terrain-picked').evaluate(el=>el.classList.contains('outside')));
  await deep.locator('[data-cut]').click();
  await page.waitForTimeout(820);
  assert.equal(await deep.locator('.terrain-slice input').inputValue(),'90');
  assert.ok(!await deep.locator('.terrain-picked').evaluate(el=>el.classList.contains('outside')));
  await deep.locator('header button').click();
  assert.deepEqual(errors,[]);
  console.log(name,'passed');
 }finally{await browser.close();}
}
