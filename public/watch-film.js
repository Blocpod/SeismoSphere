import * as THREE from 'three';
import {surfaceVector,SECTION_EARTH_KM as R} from './section-geometry.js';
import {watchSequence} from './watch-sequence.js';

const unit=p=>new THREE.Vector3(...surfaceVector(p));
const stamp=time=>new Date(time).toISOString().slice(0,19).replace('T',' ')+' UTC';
const ease=t=>THREE.MathUtils.smootherstep(t,0,1);
const signed=x=>(x>=0?'+':'')+x;

// Work in globe radii throughout. Published contours remain separate lines,
// with no interpolated joins across gaps or between slab branches.
function deepScene(event,features,earth){
 const group=new THREE.Group(),up=unit(event),lon=event.lon*Math.PI/180;
 const east=new THREE.Vector3(-Math.sin(lon),0,-Math.cos(lon));
 const north=up.clone().cross(east);
 const focus=up.clone().multiplyScalar(1-event.depth/R),ticks=[up,focus];
 for(let km=0;km<=event.depth;km+=100){
   const p=up.clone().multiplyScalar(1-km/R);
   ticks.push(p.clone().addScaledVector(north,-.002),p.clone().addScaledVector(north,.002));
 }
 const ruler=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks),
   new THREE.LineBasicMaterial({color:0xebfcff,transparent:true,depthWrite:false,depthTest:false}));
 ruler.renderOrder=6;group.add(ruler);
 const orb=new THREE.Mesh(new THREE.SphereGeometry(.003,32,16),
   new THREE.MeshPhongMaterial({color:0x8eefff,emissive:0x0fa8be,specular:0xffffff,shininess:25,
     transparent:true,depthWrite:false,depthTest:false}));
 orb.renderOrder=8;group.add(orb);
 const glow=new THREE.Sprite(new THREE.SpriteMaterial({color:0x62faff,map:earth.glow,
   blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false,transparent:true}));
 glow.renderOrder=7;glow.visible=!earth.scientific;group.add(glow);
 const vertices=[],colors=[];
 for(const {properties:{depth},geometry} of features??[]){
   const tint=new THREE.Color().setHSL(.48+Math.min(700,depth)/700*.3,.72,.67);
   for(const line of geometry.type==='LineString'?[geometry.coordinates]:geometry.coordinates){
     let prev;
     for(const [x,y] of line){
       if(Math.abs(y-event.lat)>10){prev=null;continue;}
       const v=unit({lat:y,lon:x});
       if(up.dot(v)<.986){prev=null;continue;}
       v.multiplyScalar(1-depth/R);
       if(prev){
         vertices.push(prev.x,prev.y,prev.z,v.x,v.y,v.z);
         colors.push(tint.r,tint.g,tint.b,tint.r,tint.g,tint.b);
       }
       prev=v;
     }
   }
 }
 const contours=new THREE.BufferGeometry();
 contours.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 contours.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const slab=new THREE.LineSegments(contours,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}));
 slab.renderOrder=3;group.add(slab);
 return {group,focus,up,east,slab,orb,glow,hasSlab:vertices.length>0};
}

// Render the retained inputs through the existing WebGL context. The live
// camera, mutable catalog buffers, overlays and layer preferences stay separate.
function filmScene(earth,watch,sequence,canvas){
 const {sources}=sequence,{renderer}=earth;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,.01,100);
 const graphics=new THREE.Group(),paths=new THREE.Group(),accents=new THREE.Group();
 scene.add(graphics);graphics.add(paths,accents);
 const ctx=canvas.getContext('2d',{alpha:false});
 const sun=earth.sun.clone();
 scene.add(sun);
 for(const light of earth.scene.children)if(light.isLight&&light!==earth.sun)scene.add(light.clone());
 const surface=new THREE.Mesh(earth.relief?.originalGeometry??earth.surface.geometry,earth.surfaceMaterial);
 const regional=earth.relief?.regional,controller=new AbortController();
 let grid;
 const shell=earth.surfaceMaterial.clone();
 shell.onBeforeCompile=earth.surfaceMaterial.onBeforeCompile;
 shell.transparent=true;shell.depthWrite=false;shell.opacity=.34;
 scene.add(surface);
 const clouds=!earth.scientific&&earth.clouds.visible?earth.clouds.clone():null;
 if(!earth.scientific){
   scene.add(earth.stars.clone(),earth.atmosphere.clone(),earth.halo.clone());
   // Keep the low approach clear of the orbital cloud layer.
   if(clouds)scene.add(clouds);
 }
 const plates=earth.plates.clone();
 scene.add(plates);
 const volume=earth.watchVolume(watch);
 volume.onBeforeRender=()=>{
   const uniforms=volume.material.uniforms;
   uniforms.selected.value=true;uniforms.cinematic.value=!earth.scientific;
   uniforms.remaining.value=-1;
 };
 graphics.add(volume);
 earth.drawForecastPath(paths,watch.path??[],0x38ebff,1,watch.kind);
 for(const part of paths.children)part.userData.inspection=true;
 const positions=sources.flatMap(e=>unit(e).multiplyScalar(1.011).toArray());
 const markers=earth.eventPoints(sources,positions,true);
 // The shader rejects the far hemisphere. A near-facing symbol should stay
 // whole when one edge of the billboard crosses the tilted surface.
 markers.material.depthTest=false;
 markers.onBeforeRender=()=>{
   uniforms.density.value=canvas.width/canvas.clientWidth*Math.min(1,canvas.clientWidth/465);
 };
 const attr=markers.geometry.attributes,uniforms=markers.material.uniforms;
 attr.alpha.array.fill(1);attr.ringGain.array.fill(.48);
 uniforms.adaptRings.value=earth.scientific?0:1;
 markers.renderOrder=5;graphics.add(markers);
 const center=unit(watch.center),focus=center.clone(),axis=center.clone();
 const anchors=[...sources,...watch.path??[]].map(unit);
 for(const v of anchors)axis.add(v);
 if(axis.lengthSq()<1e-7)axis.copy(center);
 axis.normalize();
 const radius=watch.radiusKm/R;
 const angle=anchors.reduce((extent,v)=>Math.max(extent,v.angleTo(axis)),center.angleTo(axis)+radius);
 let frame,from,to,deep,dirty=true,last=-Infinity;
 if(regional&&!earth.scientific)regional.replayGrid(watch.center,controller.signal).then(data=>{
   if(controller.signal.aborted){data?.texture.dispose();return;}
   if(data){grid=data;dirty=true;canvas.dataset.terrain='ETOPO 1′';}
 }).catch(()=>{ /* The global grid remains available offline. */ });
 const aim=new THREE.Vector3(),destination=new THREE.Vector3(),startAim=new THREE.Vector3();
 function resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   const dpr=Math.min(renderer.getPixelRatio(),renderer.domElement.width/w,renderer.domElement.height/h);
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   const source=renderer.domElement;
   camera.aspect=source.width/source.height;
   camera.updateProjectionMatrix();dirty=true;
   if(frame)targetCamera(true);
 }
 const resizeObserver=new ResizeObserver(resize);
 resizeObserver.observe(canvas);resizeObserver.observe(renderer.domElement);resize();
 function overview(span=angle){
   const source=renderer.domElement;
   const focal=source.height/(2*Math.tan(camera.fov*Math.PI/360));
   const extent=Math.min(canvas.width,canvas.height)*(canvas.clientWidth<450 ? .268 : .37);
   const ratio=focal/Math.max(1,extent);
   return Math.min(Math.hypot(1,ratio),Math.max(1.42,1.05+Math.sin(Math.min(span,Math.PI/2))*ratio));
 }
 function highlight(e,color,size){
   const ring=earth.ring(e,size,color,1.017,1);
   ring.renderOrder=4;accents.add(ring);
 }
 function select(next,snap){
   if(!frame)focus.copy(axis).multiplyScalar(Math.max(2.6,overview()));
   frame=next;dirty=true;
   const origin=frame.kind==='source';
   deep=origin&&frame.event.depth>300?deepScene(frame.event,earth.geology?.features,earth):null;
   const count=origin?frame.index+1:sources.length;
   markers.geometry.setDrawRange(0,count);
   earth.clear(accents);
   if(deep)accents.add(deep.group);
   surface.material=deep?shell:earth.surfaceMaterial;
   const active=origin?[frame.event]:frame.active??[];
   for(const e of active)highlight(e,0xa4efff,95);
   const evidence=frame.points??[];
   for(const p of evidence)highlight(p,p.sample?0xffce72:0x65ffdd,75);
   if(evidence.length){
     const lines=new THREE.Group();accents.add(lines);
     for(const p of evidence){
       const ref=frame.title==='Repeated spacing'?watch.sourceEvents[0]:watch.center;
       earth.drawForecastPath(lines,[ref,p],p.sample?0xffce72:0x65ffdd,.92);
     }
   }
   paths.visible=!origin;
   if(clouds)clouds.visible=!deep&&frame.kind!=='target';
   volume.visible=!origin;
   plates.visible=frame.title==='Boundary proximity';
   targetCamera(snap);
   return deep?.hasSlab;
 }
 function targetCamera(snap){
   const evidence=frame.points??[],origin=frame.kind==='source',final=frame.kind==='target';
   const target=origin?unit(frame.event):evidence.length===1?
     unit(evidence[0]).add(center).normalize():final?center:axis;
   const distance=overview();
   from=focus.clone();
   startAim.copy(aim);
   destination.set(0,0,0);
   to=target.clone().multiplyScalar(origin?Math.min(distance,1.95):final?overview(radius):distance);
   if(final&&!earth.scientific){
     // A low approach reveals the wall and the ellipse inside the fixed
     // radius. Aim at the target itself to keep the center registered.
     const longitude=watch.center.lon*Math.PI/180;
     const east=new THREE.Vector3(-Math.sin(longitude),0,-Math.cos(longitude));
     const north=center.clone().cross(east);
     let distance=Math.max(.25,overview(radius)-1);
     destination.copy(center).multiplyScalar(1.015);
     const view=center.clone().multiplyScalar(.85).addScaledVector(north,-.65).addScaledVector(east,.28).normalize();
     // Fit the endpoints of a nearby pair in the cropped projection.
     // At large spans retain the close-up of the volume.
     if(sources.length===2&&angle<.35){
       const right=new THREE.Vector3(view.z,0,-view.x).normalize();
       const vertical=view.clone().cross(right);
       const focal=renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360));
     const margin=Math.min(canvas.width,canvas.height)*(canvas.clientWidth<450 ? .245 : .14);
       for(const e of sources){
         const v=unit(e).multiplyScalar(1.011).sub(destination);
         const spread=Math.max(Math.abs(v.dot(right))/(canvas.width/2-margin),Math.abs(v.dot(vertical))/(canvas.height/2-margin));
         distance=Math.max(distance,v.dot(view)+focal*spread);
       }
     }
     to.copy(destination).addScaledVector(view,distance);
   }
   if(deep){
     destination.copy(deep.up).lerp(deep.focus,.5);
     const aspect=renderer.domElement.height/Math.min(canvas.width,canvas.height);
     const scale=Math.max(1,frame.event.depth/500*aspect*.95);
     to.copy(deep.up).multiplyScalar(1+.115*scale).addScaledVector(deep.east,.245*scale);
   }
   if(evidence.length){
     const span=Math.max(...evidence.map(p=>target.angleTo(unit(p))),target.angleTo(center)+radius,
       frame.title==='Repeated spacing'?target.angleTo(unit(watch.sourceEvents[0])):0);
     to.setLength(overview(span));
   }
   if(snap){from.copy(to);startAim.copy(destination);}
 }
 function draw(time,elapsed,motion){
   if(!dirty&&(!motion||time-last<1000/36))return;
   last=time;dirty=false;
   const source=renderer.domElement;
   const t=motion?ease(elapsed/1250):1;
   const a=from.clone().normalize(),b=to.clone().normalize();
   const rotation=new THREE.Quaternion().setFromUnitVectors(a,b);
   const lift=Math.sin(t*Math.PI)*Math.min(2,a.angleTo(b)*1.2);
   focus.copy(a).applyQuaternion(new THREE.Quaternion().slerp(rotation,t))
     .multiplyScalar(THREE.MathUtils.lerp(from.length(),to.length(),t)+lift);
   aim.lerpVectors(startAim,destination,t);
   camera.position.copy(focus);camera.lookAt(aim);camera.updateMatrixWorld();
   earth.sonification?.updateListener(camera);
   const reveal=motion?ease(elapsed/2000):1;
   if(deep){
     const u=motion?ease((elapsed-640)/1300):1;
     deep.orb.position.lerpVectors(deep.up,deep.focus,u);
     deep.glow.position.copy(deep.orb.position);deep.glow.scale.setScalar(.045+.01*u);
     deep.slab.material.opacity=.75*reveal;
     shell.opacity=1-.68*t;
   }
   const pathIntro=frame.kind==='rule'&&frame.index===0;
   for(const line of paths.children){
     const u=line.material.uniforms;
     u.reveal.value=pathIntro?reveal:1;
     u.travel.value=motion&&paths.visible?reveal:-1;
   }
   const volumeUniforms=volume.material.uniforms;
   volumeUniforms.contextOpacity.value=pathIntro?ease((reveal-.68)/.32):1;
   volumeUniforms.arrivalLight.value=motion&&frame.kind==='target'?Math.sin(reveal*Math.PI):0;
   uniforms.pixelScale.value=source.height/(2*Math.tan(camera.fov*Math.PI/360));
   uniforms.sheenTime.value=motion?elapsed*.001:0;
   const oldSun=earth.localSun.value.clone(),world=earth.worldSun.value.clone();
   const u=regional?.uniforms;
   const oldGrid=u?.regionalGrid.value,oldOrigin=u?.regionalOrigin.value,oldMix=u?.regionalMix.value,oldDetail=u?.replayDetail.value;
   try{
     if(u){
       u.regionalMix.value=0;
       if(grid&&!deep){
         u.regionalGrid.value=grid.texture;
         u.regionalOrigin.value=grid.origin;
         u.regionalMix.value=1-ease((focus.length()-1.57)/.8);
         u.replayDetail.value=frame.kind==='target'?1:0;
       }
     }
     const key=earth.localSun.value.set(.52,.64,.48).normalize().applyQuaternion(camera.quaternion);
     earth.worldSun.value.copy(key);sun.position.copy(key).multiplyScalar(5);
     renderer.render(scene,camera);
     ctx.fillStyle='#020b16';ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(source,(source.width-canvas.width)/2,(source.height-canvas.height)/2,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
   }finally{
     if(u){
       u.regionalGrid.value=oldGrid;u.regionalOrigin.value=oldOrigin;
       u.regionalMix.value=oldMix;u.replayDetail.value=oldDetail;
     }
     earth.localSun.value.copy(oldSun);earth.worldSun.value.copy(world);
   }
 }
 return {camera,select,draw,dispose(){
   controller.abort();grid?.texture.dispose();
   resizeObserver.disconnect();shell.dispose();earth.clear(graphics);
 }};
}

export async function openWatchFilm(watch,earth,options){
 if(document.querySelector('#watch-film'))return;
 if(earth.onRecordingFrame||earth.spatialView?.active||earth.lithosphere?.diving){
   options.toast('Return to the globe and finish recording before playback.',true);return;
 }
 const dialog=document.createElement('dialog');
 dialog.id='watch-film';dialog.setAttribute('aria-labelledby','film-title');
 dialog.innerHTML=`<div class="film-head"><div><span class="eyebrow">WATCH EXPLANATION</span>
  <h2 id="film-title"></h2></div><button class="secondary film-close">Close</button></div>
  <div class="film-view"><canvas aria-label="3D replay of retained epicenters and modeled path"></canvas>
   <span class="film-clock"></span><span class="film-key"></span></div>
  <section class="film-content">
   <div class="film-controls">
    <button class="secondary film-back" aria-label="Previous step">←</button>
    <button class="primary film-play">Play</button>
    <button class="secondary film-next" aria-label="Next step">→</button>
    <input type="range" min="0" step="1" value="0" aria-label="Replay step">
    <output></output>
   </div>
   <div class="film-narration" aria-live="polite" aria-atomic="true">
    <div><span class="eyebrow"></span><b></b></div><h3></h3><p>Loading retained observations…</p>
   </div>
   <div class="film-score"><i></i></div>
   <p class="film-note"></p>
   <nav class="film-chapters" aria-label="Replay chapters"></nav>
   <div class="film-actions"><button class="secondary film-rules">Inspect score</button>
    <button class="secondary film-history">Compare history</button>
    <button class="secondary film-explain">Ask AI to explain</button>
    <button class="secondary film-counter">Counterevidence</button></div>
   <div class="film-against" hidden><ul></ul><button class="secondary">Review case for &amp; against</button></div>
  </section>`;
 const get=sel=>dialog.querySelector(sel);
 const play=get('.film-play'),slider=get('input'),next=get('.film-next'),previous=get('.film-back');
 const note=get('.film-note'),key=get('.film-key'),against=get('.film-against');
 get('h2').textContent=earth.watchRegion?.(watch)??watch.region;
 for(const item of dialog.querySelectorAll('.film-content button,input'))item.disabled=true;
 get('.film-history').hidden=!options.history;
 get('.film-explain').hidden=!options.explain;
 get('.film-against button').hidden=!options.challenge;
 document.body.append(dialog);
 let scene,after;
 dialog.onclose=()=>{
   if(earth.watchFilm?.dialog===dialog)earth.watchFilm=null;
   if(scene)earth.sonification?.replaySource(null);
   scene?.dispose();dialog.remove();earth.needsFrame=true;
   if(after&&options.current())after();
 };
 get('.film-close').onclick=()=>dialog.close();
 dialog.showModal();
 let evidence,warning='';
 try{
   const ref=watch.id?{forecastId:watch.id}:{analysisId:watch.previewAnalysisId};
   if(!ref.forecastId&&!ref.analysisId)throw Error('Original preview unavailable.');
   evidence=await options.api('watch-evidence?'+new URLSearchParams({...ref,key:watch.key}));
   }catch(error){
   if(!dialog.open)return;
   if(watch.id){
     dialog.close();
     if(options.current())options.toast('Saved replay unavailable. '+error.message,true);
     return;
   }
   warning='Additional evidence unavailable. '+error.message;
 }
 if(!dialog.open)return;
 if(!options.current()){dialog.close();return;}
 try{
   const sequence=watchSequence(watch,evidence);
   const {frames,score,sources}=sequence;
   if(sources.some(e=>e.depth>300)&&earth.geology){
     try{await earth.geology.load();}catch{warning+=' Slab2 unavailable.';}
     if(!dialog.open)return;
     if(!options.current()){dialog.close();return;}
   }
   scene=filmScene(earth,watch,sequence,get('canvas'));
   const last=frames.length-1;
   slider.max=last;
   const chapters=get('.film-chapters');
   const links=frames.map((f,i)=>{
     const button=document.createElement('button'),label=document.createElement('span'),value=document.createElement('b');
     label.textContent=f.kind==='source'?'M'+f.event.mag+' · '+f.title:f.kind==='rule'?f.title:'Watch volume';
     value.textContent=f.kind==='source'?Math.round(f.event.depth)+' km':f.kind==='rule'?signed(f.pointsAdded):watch.modelMatch+'/100';
     button.append(label,value);button.onclick=()=>seek(i);
     chapters.append(button);
     return button;
   });
   let index=0,elapsed=0,prior,playing=false;
   const quiet=()=>earth.scientific||earth.reduced;
   const verb=()=>playing?'Pause':index===last?'Restart':'Play';
   function pause(){playing=false;play.textContent=verb();}
   function show(i,snap=false){
     index=i;elapsed=0;prior=null;
     const f=frames[index],source=f.kind==='source',rule=f.kind==='rule';
     links.forEach((link,i)=>link.setAttribute('aria-current',i===index?'step':'false'));
     const hasSlab=scene.select(f,snap||quiet());
     slider.value=index;
     slider.setAttribute('aria-valuetext',(i+1)+' of '+frames.length+' · '+f.title);
     get('output').textContent=(i+1)+' / '+frames.length;
     previous.disabled=i===0;next.disabled=index===last;
     if(index===last&&(snap||quiet()))pause();
     play.textContent=verb();
     get('.film-clock').textContent=(source?'Origin':'Cutoff')+' · '+stamp(f.time);
     key.textContent=source&&f.event.depth>300?'1× depth · 100 km ticks'+(hasSlab?' · Slab2 contours':''):
       source?'Retained epicenters':f.points?.[0]?.sample?'PB2002 reference · '+f.points[0].km.toFixed(1)+' km':
       f.points?.length?'Evidence · '+f.points.map(e=>'M'+e.mag).join(' / '):'Model geometry · illustrative motion';
     get('.film-narration span').textContent=source?'Source '+(i+1)+' of '+sources.length:
       rule?'Rule '+(f.index+1)+' of '+score.steps.length:'Experimental watch';
     get('.film-narration h3').textContent=f.title;
     get('.film-narration p').textContent=f.detail;
     get('.film-narration b').textContent=source?'':rule?f.start+' '+signed(f.pointsAdded)+' = '+f.end:
       'Model match '+watch.modelMatch+'/100';
     const progress=source?0:rule?f.end:watch.modelMatch;
     const bar=get('.film-score i');
     bar.style.width=Math.max(0,Math.min(100,progress))+'%';
     bar.classList.toggle('loss',f.pointsAdded<0);
     note.textContent=[warning,!score.verified?'Saved score and rules disagree.':'',
       rule&&f.points?.length?f.points.filter(p=>p.id).map(e=>e.id).join(' · '):'',
       'Rule points do not measure earthquake probability.'].filter(Boolean).join(' ');
     const current=links[index];
     if(chapters.clientHeight&&document.activeElement?.parentElement!==chapters){
       if(current.offsetTop<chapters.scrollTop)chapters.scrollTop=current.offsetTop;
       else if(current.offsetTop+current.offsetHeight>chapters.scrollTop+chapters.clientHeight)
         chapters.scrollTop=current.offsetTop+current.offsetHeight-chapters.clientHeight;
     }
     dialog.dataset.stage=f.kind;
     dialog.dataset.watch=watch.key;
     dialog.dataset.cutoff=String(watch.asOf);
     scene.draw(performance.now(),0,!snap&&!quiet());
     earth.sonification?.replaySource(f.event,watch.asOf,scene.camera);
   }
   function start(){
     if(index===last)show(0);
     prior=null;playing=true;play.textContent=verb();
   }
   function seek(n){
     pause();show(n,true);
   }
   for(const item of dialog.querySelectorAll('.film-content button,input'))item.disabled=false;
   previous.onclick=()=>seek(index-1);
   next.onclick=()=>seek(index+1);
   slider.oninput=()=>seek(+slider.value);
   play.onclick=()=>playing?pause():start();
   get('.film-rules').onclick=()=>{after=options.inspect;dialog.close();};
   get('.film-history').onclick=()=>{after=options.history;dialog.close();};
   get('.film-explain').onclick=()=>{after=options.explain;dialog.close();};
   const counter=get('.film-counter');
   counter.setAttribute('aria-expanded','false');
   for(const text of watch.objections??[]){
     const li=document.createElement('li');li.textContent=text;get('ul').append(li);
   }
   if(!get('ul').childElementCount)get('ul').textContent='No objections retained with this record.';
   counter.onclick=()=>{
     pause();against.hidden=!against.hidden;
     counter.setAttribute('aria-expanded',String(!against.hidden));
     if(!against.hidden)against.scrollIntoView({block:'nearest'});
   };
   get('.film-against button').onclick=()=>{after=options.challenge;dialog.close();};
   function tick(time){
     if(!dialog.open)return;
     if(!options.current()){dialog.close();return;}
     if(document.hidden||document.querySelector('dialog[open]:not(#watch-film)')){pause();prior=null;return;}
     if(playing){
       elapsed+=prior==null?0:Math.max(0,Math.min(time-prior,250));
       prior=time;
       const dwell=frames[index].kind==='source'?2600:Math.max(3300,Math.min(7500,frames[index].detail.length*37));
       if(index===last&&elapsed>=2000){
         scene.draw(time+40,2000,!quiet());pause();return;
       }
       if(elapsed>=dwell&&index<last){show(index+1);return;}
     }
     scene.draw(time,elapsed,playing&&!quiet());
   }
   earth.watchFilm={dialog,tick(time){
     try{tick(time);}
     catch(error){dialog.close();options.toast(error.message,true);}
   }};
   show(0,quiet());
   if(!quiet())start();
 }catch(error){
   dialog.close();options.toast(error.message,true);
 }
}
