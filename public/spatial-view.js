import * as THREE from 'three';
import {createSpeechCapture,cancelSpeechCapture} from './speech-capture.js';

// The application keeps geocentric coordinates. Only this render pass enters metres.
export function renderSpatialEarth(earth,renderer,camera,matrix,ar=false){
 const scene=earth.scene,position=scene.position.clone(),quaternion=scene.quaternion.clone(),scale=scene.scale.clone(),stars=earth.stars.visible,planes=new Map(),targets=new Map(),uniforms=[],direction=earth.sun.position.clone().normalize().transformDirection(matrix);
 scene.traverse(object=>{if(object.isDirectionalLight&&!object.target.parent){targets.set(object.target,object.target.position.clone());object.target.position.applyMatrix4(matrix);object.target.updateMatrixWorld(true);}for(const material of object.material?(Array.isArray(object.material)?object.material:[object.material]):[]){for(const plane of material.clippingPlanes??[])if(!planes.has(plane)){planes.set(plane,plane.clone());plane.applyMatrix4(matrix);}const uniform=material.uniforms?.pixelScale;if(uniform&&!uniforms.some(([u])=>u===uniform)){uniforms.push([uniform,uniform.value]);const view=renderer.xr.getCamera().cameras[0];if(view?.viewport)uniform.value=view.viewport.w*Math.abs(view.projectionMatrix.elements[5])*.5*new THREE.Vector3().setFromMatrixScale(matrix).x;}}});
 const sunUniforms=[earth.nightShader?.uniforms.sunWorld,earth.clouds.material.uniforms.sun].filter(Boolean),savedSun=sunUniforms.map(u=>u.value.clone());
 try{matrix.decompose(scene.position,scene.quaternion,scene.scale);if(ar)earth.stars.visible=false;sunUniforms.forEach(u=>u.value.copy(direction));scene.updateMatrixWorld(true);renderer.render(scene,camera);}
 finally{scene.position.copy(position);scene.quaternion.copy(quaternion);scene.scale.copy(scale);earth.stars.visible=stars;for(const [plane,saved]of planes)plane.copy(saved);for(const [target,position]of targets){target.position.copy(position);target.updateMatrixWorld(true);}for(const [uniform,value]of uniforms)uniform.value=value;sunUniforms.forEach((u,i)=>u.value.copy(savedSun[i]));scene.updateMatrixWorld(true);}
}

export function setupSpatialView(earth,getState=()=>null,api=null,canWrite=()=>true){
 if(!earth)return;
 const button=document.createElement('button');button.id='spatial-view-open';button.textContent='◎ Spatial Earth';document.querySelector('.globe-toolbar').append(button);
 const dialog=document.createElement('dialog');dialog.id='spatial-view-dialog';dialog.className='wide-dialog';dialog.innerHTML='<div class="dialog-heading"><div><span class="eyebrow">WALK AROUND YOUR EARTH</span><h2>Spatial Earth</h2></div><button class="icon-btn" aria-label="Close spatial Earth">×</button></div><p>Explore the current Earth, live data, selected layers and depth scale in a headset, or place a one-metre globe on a detected surface. Select observations with a controller, gaze-and-select input, or an AR screen tap.</p><p class="muted">Choose layers, time and optional catalog sound before entering. The spatial controls rotate and resize Earth, switch X-ray, recenter and exit. In VR, choose Mantle for a true-depth catalog snapshot. At this scale one metre of movement represents 100 km. Locate centers a selected earthquake. Globe returns to the workspace. Explain inspects a selected earthquake; Watch and Against inspect the leading visible draft. Brain switches local AI / Astra. Read, Previous and Next navigate answers. Ask opens a custom question about the selected observation or leading visible draft. Use a controller keyboard, touch or your physical keyboard. Dictate transcribes locally; review the text before Send. Return keeps the draft. Head motion is tracked directly; no automatic camera travel. Experimental fields remain hypotheses.</p><div class="section-actions"><button id="spatial-vr" class="primary" disabled>Enter VR</button><button id="spatial-ar" class="secondary" disabled>Place in AR</button><button id="spatial-check" class="secondary">Check device again</button></div><p id="spatial-status" role="status">Checking spatial device support…</p><p class="muted">Requires a compatible WebXR device and a secure browser connection. For another device, use the app’s paired HTTPS address and trusted certificate. Available modes depend on your device and browser.</p>';
 document.body.append(dialog);const status=dialog.querySelector('#spatial-status'),vr=dialog.querySelector('#spatial-vr'),ar=dialog.querySelector('#spatial-ar');
 const overlay=document.createElement('section');overlay.id='spatial-overlay';overlay.hidden=true;overlay.innerHTML='<p role="status">Point at a surface and select to place Earth.</p><div></div><label id="spatial-question-label" hidden>Your question<textarea id="spatial-question" maxlength="2000" rows="3" placeholder="Ask about the selected evidence…"></textarea></label>';document.body.append(overlay);overlay.addEventListener('beforexrselect',e=>{if(e.target.closest('button,textarea,label'))e.preventDefault();});
 const question=overlay.querySelector('textarea'),questionLabel=overlay.querySelector('label');let composing=false,composeKey=null,composeKind=null,composeTarget='',symbols=false,shift=false;
 let attemptSerial=0,session=null,sessionMode=null,starting=false,ready=false,hitSource=null,placed=false,initialPose=false,lastCard='',selected=null,rotation=0,radius=.5,saved=null,sourceLines=[],sourcePage=0,brain='local',aiSerial=0,aiPending=false,aiKey=null,aiRequestKind=null,answerLines=[],answerPage=0,answerPane=false,answerTitle='Earth copilot';
 const listenerCamera=new THREE.PerspectiveCamera(),camera=new THREE.PerspectiveCamera(60,1,.01,100),stage=new THREE.Scene(),panel=new THREE.Group(),anchor=new THREE.Vector3(),orientation=new THREE.Quaternion(),matrix=new THREE.Matrix4(),raycaster=new THREE.Raycaster();raycaster.params.Points.threshold=.025;
 const reticle=new THREE.Mesh(new THREE.RingGeometry(.065,.08,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x8bf4d6,side:THREE.DoubleSide}));reticle.matrixAutoUpdate=false;reticle.visible=false;stage.add(reticle,panel);
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 const card=new THREE.Mesh(new THREE.PlaneGeometry(1,.5),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthTest:false}));panel.add(card);
 texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
 const glass=ctx.createLinearGradient(0,0,460,530);
 glass.addColorStop(0,'#1d425a');glass.addColorStop(.45,'#0a2338');glass.addColorStop(1,'#06101e');
 function paint(lines){
  ctx.clearRect(0,0,1024,512);
  ctx.beginPath();ctx.roundRect(3,3,1018,506,30);
  ctx.fillStyle=glass;ctx.fill();ctx.strokeStyle='#7ed3fa';ctx.lineWidth=3;ctx.stroke();
  ctx.fillStyle='#84d7ff55';ctx.fillRect(30,64,964,2);
  lines.forEach((line,i)=>{
   ctx.font=i?'30px sans-serif':'bold 32px sans-serif';
   ctx.fillStyle=i===0?'#93eaff':i===1?'#b1cfdf':interior&&i===6?'#ffb8cb':'#edf8ff';
   ctx.fillText(line,31,45+i*49+(i?9:0),962);
  });
  texture.needsUpdate=true;
 }
 const actions=[['↶',()=>rotation+=Math.PI/6],['↷',()=>rotation-=Math.PI/6],['Smaller',()=>resizeGlobe(radius/1.4)],['Larger',()=>resizeGlobe(radius*1.4)],['X-ray',()=>earth.setXray(!earth.xray)],['Recenter',()=>{initialPose=false;placed=sessionMode!=='immersive-ar';}],['Sources',()=>{answerPane=false;if(!sourcePage){const text=[...document.querySelectorAll('.source-notes > *')].filter(e=>!e.hidden).map(e=>e.textContent.replace(/\s+/g,' ').trim()).filter(Boolean);sourceLines=(text.length?text:['Enabled layer details and source receipts are available under Layers & sources before entering.']).flatMap(s=>s.match(/.{1,62}(?:\s|$)|.{1,62}/g)??[]);}sourcePage=(sourcePage+1)%(Math.ceil(sourceLines.length/5)+1);lastCard='';}],['Exit',()=>end()],['Explain',()=>ask('observation')],['Watch',()=>ask('watch')],['Against',()=>ask('challenge')],['Brain',()=>{if(aiPending)return;brain=brain==='local'?'astra':'local';sourcePage=0;clearAnswer();answerPane=true;answerLines=[`${brain==='local'?'Local AI':'Astra via ChatGPT'} selected.`, 'Select an observation and choose Explain,', 'or inspect the leading visible draft with Watch / Against.'];}],['Read',()=>{sourcePage=0;answerPane=!answerPane;}],['Previous',()=>answerPage=Math.max(0,answerPage-1)],['Next',()=>answerPage=Math.min(Math.max(0,Math.ceil(answerLines.length/5)-1),answerPage+1)],['Ask',openComposer]];
 function target(label,action,i,kind='normal'){
  const c=document.createElement('canvas');c.width=256;c.height=128;const x=c.getContext('2d'),t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const mesh=new THREE.Mesh(new THREE.PlaneGeometry(kind==='key'?.09:.12,.075),new THREE.MeshBasicMaterial({map:t,depthTest:false}));mesh.position.set((i%8-3.5)*.13,-.31-Math.floor(i/8)*.1,.01);mesh.userData={action,label,kind};panel.add(mesh);
  mesh.geometry.computeBoundingBox();mesh.userData.hitBox=mesh.geometry.boundingBox.clone().expandByScalar(.000001);
  const b=document.createElement('button');b.onclick=action;mesh.userData.button=b;overlay.querySelector('div').append(b);
  mesh.material.transparent=true;
  mesh.userData.rename=value=>{
   if(b.textContent===value&&b.hasAttribute('aria-label'))return;
   const accent=label==='Exit'?'#ff9eaf':label==='Mantle'||label==='Locate'?'#77f8db':'#85caff';
   const fill=x.createLinearGradient(0,0,0,128);fill.addColorStop(0,'#254861');fill.addColorStop(1,'#092035');
   x.clearRect(0,0,256,128);x.beginPath();x.roundRect(4,4,248,120,24);
   x.fillStyle=fill;x.fill();x.strokeStyle=accent;x.lineWidth=5;x.stroke();
   x.fillStyle='#f3fbff';const fontSize=kind==='key'?80:52;x.font=fontSize+'px sans-serif';x.textAlign='center';
   x.fillText(value,128,64+fontSize*.36,230);t.needsUpdate=true;b.textContent=value;
   b.setAttribute('aria-label',({'↶':'Rotate Earth counterclockwise','↷':'Rotate Earth clockwise',Back:'Delete previous character',Return:'Return without sending'})[value]??value);
  };
  mesh.userData.rename(label);return mesh;
 }
 const targets=actions.map(([label,action],i)=>target(label,action,i));
 let interior=null,loadingInterior=false,mantleNotice='',interiorSerial=0,nextReadout=0;
 const enter=target('Mantle',enterMantle,16),lastHead=new THREE.Vector3();
 enter.position.x=0;
 enter.scale.x=1.5;
 const interiorControls=[
  ['Globe',leaveMantle],['Lid',()=>interior.jump('lid')],['Asthen.',()=>interior.jump('asthenosphere')],
  ['Up 25',()=>interior.jump(-25)],['Down 25',()=>interior.jump(25)],
  ['Locate',()=>interior.jump('quake')],['Slab2',()=>interior.toggleSlabs()]
 ].map(([label,action],i)=>target(label,()=>{nextReadout=0;if(interior)action();},i,'interior'));
 targets.push(enter,...interiorControls);
 function leaveMantle(){
  ++interiorSerial;loadingInterior=false;mantleNotice='';
  interior?.dispose();interior=null;lastCard='';
 }
 async function enterMantle(){
  if(sessionMode!=='immersive-vr'||!ready||composing||loadingInterior||interior||aiPending)return;
  const active=session,serial=++interiorSerial;
  const state=getState(),direction=lastHead.clone().applyMatrix4(placeMatrix().clone().invert());
  if(direction.lengthSq()<1e-8)direction.copy(saved.position);
  const snapshot={asOf:earth.asOf,events:state?.future?[]:earth.events.map(e=>({...e})),direction,
   chosen:selected?.id??earth.selected?.id,
   mode:state?.future?'Future · no events':state?.live?'Live snapshot':state?.mode==='strict'?'Strict replay snapshot':'Revised replay snapshot'};
  loadingInterior=true;mantleNotice='Loading LITHO1.0…';sourcePage=0;answerPane=false;
  try{
   const [{spatialMantle}]=await Promise.all([import('./spatial-mantle.js'),earth.lithosphere.load()]);
   if(session!==active||serial!==interiorSerial||!ready)return;
   interior=spatialMantle(earth.lithosphere,snapshot);mantleNotice='';nextReadout=0;
  }catch(error){
   if(session===active&&serial===interiorSerial)mantleNotice='Mantle unavailable · '+error.message;
  }finally{if(serial===interiorSerial)loadingInterior=false;}
 }
 let voiceMessage='',languages=[],languageIndex=0,voiceLoading=false,voiceDraft=null;
 const capture=createSpeechCapture({api,onChange:state=>{if(state.message)voiceMessage=state.message;},onTranscript:result=>{
  const draft=voiceDraft;voiceDraft=null;
  if(!draft||session!==draft.session||!composing||composeKey!==draft.key||evidenceKey(composeKind)!==draft.key||question.value!==draft.value){voiceMessage='Transcript withheld because the question or evidence changed.';return;}
  const words=String(result.text??'').trim();if(!words){voiceMessage='No speech recognized. Try again.';return;}
  const prefix=draft.start>0&&!/\s/.test(draft.value[draft.start-1])?' ':'',suffix=draft.end<draft.value.length&&!/\s/.test(draft.value[draft.end])?' ':'';
  if(draft.value.length-(draft.end-draft.start)+words.length+prefix.length+suffix.length>2000){voiceMessage='Transcript exceeds 2000 characters. Shorten the draft and try again.';return;}
  question.setRangeText(prefix+words+suffix,draft.start,draft.end,'end');voiceMessage='Transcript ready. Review names and numbers before Send.';
 }});
 function cancelVoice(message=''){voiceDraft=null;voiceMessage=message;capture.cancel(message);}
 async function loadSpeech(){
  if(voiceLoading||languages.length)return;
  if(!canWrite()){voiceMessage='Viewer access. Use an owner or researcher device to dictate.';return;}
  if(!capture.supported){voiceMessage='Microphone capture unavailable in this browser. Type your question.';return;}
  voiceLoading=true;voiceMessage='Checking local speech…';
  try{const result=await api('speech');languages=result.available?result.recognizers??[]:[];languageIndex=Math.max(0,languages.findIndex(r=>r.language===navigator.language));voiceMessage=languages.length?'Dictate locally, then review your words before Send.':result.error??'No offline speech language is installed.';}
  catch(error){voiceMessage=error.message;}finally{voiceLoading=false;}
 }
 const voiceTargets=[['Dictate',()=>{if(capture.recording){void capture.finish();return;}if(capture.busy||!canWrite()||!languages.length||composeKey!==evidenceKey(composeKind))return;voiceDraft={session,key:composeKey,value:question.value,start:question.selectionStart,end:question.selectionEnd};void capture.start(languages[languageIndex].language);}],['Language',()=>{languageIndex=(languageIndex+1)%languages.length;}],['Cancel mic',()=>cancelVoice('Microphone cancelled. Your question is kept.')]].map(([label,action],i)=>{const t=target(label,action,i,'voice');t.position.set((i-1)*.25,-.72,.01);t.scale.x=1.8;return t;});targets.push(...voiceTargets);
 const composeActions=[['Send',()=>{if(getState()?.analysis&&question.value.trim()&&composeKey===evidenceKey(composeKind)){composing=false;question.blur();void ask(composeKind,question.value.trim());}}],['Back',()=>{const start=question.selectionStart,end=question.selectionEnd,previous=Array.from(question.value.slice(0,start)).at(-1)??'';question.setRangeText('',start===end?start-previous.length:start,end,'end');}],['Space',()=>type(' ')],['Shift',()=>{shift=!shift;renameKeys();}],['123',()=>{symbols=!symbols;renameKeys();}],['Clear',()=>{question.value='';}],['Return',()=>{cancelVoice('');composing=false;question.blur();questionLabel.hidden=true;}]];
 const composeTargets=composeActions.map(([label,action],i)=>target(label,action,i,'compose'));targets.push(...composeTargets);
 const letters='qwertyuiopasdfghjklzxcvbnm?',numbers='1234567890-+:/(),.?!=%°><\'"';
 const glyph=i=>i===28?'←':i===29?'→':(symbols?numbers:shift?letters.toUpperCase():letters)[i]??'';
 const keys=Array.from({length:30},(_,i)=>{const key=target('',()=>i>=28?moveCaret(i===28?-1:1):type(glyph(i)),i,'key');key.position.set((i%10-4.5)*.1,-.41-Math.floor(i/10)*.1,.01);return key;});targets.push(...keys);
 function renameKeys(){keys.forEach((key,i)=>key.userData.rename(glyph(i)));composeTargets[4].userData.rename(symbols?'ABC':'123');composeTargets[3].userData.rename(shift?'SHIFT':'Shift');}renameKeys();
 function moveCaret(direction){const start=question.selectionStart,end=question.selectionEnd,at=start!==end?(direction<0?start:end):direction<0?start-(Array.from(question.value.slice(0,start)).at(-1)?.length??0):end+(Array.from(question.value.slice(end))[0]?.length??0);question.setSelectionRange(at,at);}
 function type(text){if(question.value.length-(question.selectionEnd-question.selectionStart)+text.length<=2000)question.setRangeText(text,question.selectionStart,question.selectionEnd,'end');}
 function openComposer(){
  if(aiPending)return;const state=getState(),watch=state?.analysis&&earth.forecastGroup.visible&&earth.forecasts.find(f=>state.analysis.candidates.some(c=>c.key===f.key));composeKind=selected&&!state?.future?'observation':'watch';
  if(composeKind==='watch'&&!watch){answerPane=true;clearAnswer();answerLines=[state?.analysis?'Select an observation or show a draft watch before asking.':'Waiting for analysis. You can select an earthquake and start typing now.'];return;}
  composing=true;sourcePage=0;answerPane=false;composeKey=evidenceKey(composeKind);composeTarget=composeKind==='observation'?selected.id:watch.region;questionLabel.hidden=false;question.setSelectionRange(question.value.length,question.value.length);void loadSpeech();
 }
 const controllers=[0,1].map(i=>{const c=earth.renderer.xr.getController(i);const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-3)]),new THREE.LineBasicMaterial({color:0x89e7d2}));c.add(line);stage.add(c);return c;});
 function clearAnswer(){aiSerial++;aiPending=false;aiKey=null;aiRequestKind=null;answerLines=[];answerPage=0;answerTitle='Earth copilot';}
 function evidenceKey(kind){const state=getState();if(!state||(!state.analysis&&kind!=='observation'))return null;const watch=kind!=='observation'&&earth.forecastGroup.visible?earth.forecasts.find(f=>state.analysis.candidates.some(c=>c.key===f.key)):null;return JSON.stringify([brain,state.live,state.mode,state.live?null:state.asOf,state.future,state.future?state.displayTime:null,kind,kind==='observation'?selected:watch?.key,kind==='observation'?null:state.analysis.analysisId]);}
 async function ask(kind,customQuestion){
  if(aiPending)return;sourcePage=0;answerPane=true;answerPage=0;
  const state=getState(),watch=state?.analysis&&earth.forecastGroup.visible&&earth.forecasts.find(f=>state.analysis.candidates.some(c=>c.key===f.key));
  if(!state?.analysis){clearAnswer();answerLines=['Waiting for analysis. You can draft a question with Ask.'];return;}
  if(!api||kind==='observation'&&(state.future||!selected)||kind!=='observation'&&!watch){clearAnswer();answerLines=[state?.future?'Return to observed time to ask about evidence.':kind==='observation'?'Select a plotted earthquake, then choose Explain.':'No visible draft watch belongs to this analysis.'];return;}
  const serial=++aiSerial,active=session,key=evidenceKey(kind);aiKey=key;aiRequestKind=kind;aiPending=true;answerTitle=(brain==='local'?'Local AI':'Astra')+' · thinking';answerLines=[`Evidence: ${kind==='observation'?selected.id:watch.region}`,'Preparing an explanation from the retained snapshot…'];
  const request={spatialQuestion:kind,brain,message:'Explain selected spatial evidence',analysisId:state.analysis.analysisId,asOf:state.analysis.asOf,mode:state.mode,...(kind==='observation'?{eventId:selected.id}:{selectedKey:watch.key}),...(customQuestion?{customQuestion}:{})};
  try{const result=await api('chat',request);if(session!==active||serial!==aiSerial||key!==evidenceKey(kind))return;answerTitle=result.model+' · '+(result.grounded?'evidence renderer':'AI explanation');answerLines=[`Evidence: ${kind==='observation'?request.eventId:watch.region}`,`Cutoff: ${new Date(request.asOf).toISOString()}`,...String(result.answer).split('\n').flatMap(line=>line.match(/.{1,62}(?:\s|$)|.{1,62}/g)??[''])];}
  catch(error){if(session===active&&serial===aiSerial){answerTitle='Explanation unavailable';answerLines=[error.message];}}
  finally{if(serial===aiSerial)aiPending=false;}
 }
 function resizeGlobe(value){const previous=radius;radius=Math.max(.15,Math.min(3,value));if(sessionMode==='immersive-ar'&&placed)anchor.y+=radius-previous;}
 function placeMatrix(){return matrix.compose(anchor,orientation.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),rotation)),new THREE.Vector3().setScalar(radius));}
 function select(event){
  if(!ready||event.currentTarget!==session)return;const pose=event.frame.getPose(event.inputSource.targetRaySpace,earth.renderer.xr.getReferenceSpace());if(!pose)return;
  const transform=new THREE.Matrix4().fromArray(pose.transform.matrix);raycaster.ray.origin.setFromMatrixPosition(transform);raycaster.ray.direction.set(0,0,-1).transformDirection(transform);stage.updateMatrixWorld(true);
  // Native rectangle hit boxes avoid numerical misses along a button mesh's triangle seam.
  const hits=targets.filter(t=>t.visible).flatMap(target=>{const ray=raycaster.ray.clone().applyMatrix4(target.matrixWorld.clone().invert());if(ray.direction.z>=0||ray.origin.z<0)return [];const hit=ray.intersectBox(target.userData.hitBox,new THREE.Vector3());return hit?[{target,distance:hit.applyMatrix4(target.matrixWorld).distanceTo(raycaster.ray.origin)}]:[];}).sort((a,b)=>a.distance-b.distance);
  if(hits.length){const target=hits[0].target;if(!target.userData.button.disabled)target.userData.action();return;}
  if(loadingInterior)return;
  if(interior){interior.pick(raycaster.ray);nextReadout=0;return;}
  if(sessionMode==='immersive-ar'&&!placed){if(reticle.visible){anchor.setFromMatrixPosition(reticle.matrix).add(new THREE.Vector3(0,radius+.025,0));placed=true;reticle.visible=false;}return;}
  raycaster.ray.applyMatrix4(placeMatrix().clone().invert());earth.scene.updateMatrixWorld(true);
  const surface=earth.xray||earth.geology?.section?Infinity:raycaster.intersectObject(earth.surface,false)[0]?.distance??Infinity;
  const hit=raycaster.intersectObjects(earth.pickableEventObjects(),false).filter(h=>h.object.userData.events&&h.index!==undefined&&h.distance<=surface+.025).filter(h=>{const m=h.object.material,p=m.clippingPlanes??[];return !p.length||!(m.clipIntersection?p.every(plane=>plane.distanceToPoint(h.point)<0):p.some(plane=>plane.distanceToPoint(h.point)<0));}).sort((a,b)=>a.distanceToRay-b.distanceToRay)[0];
  if(hit){selected=hit.object.userData.events[hit.index];earth.sonification?.selected(selected);lastCard='';}
 }
 async function check(){
  if(starting||session)return;vr.disabled=ar.disabled=true;
  if(!isSecureContext){status.textContent='Use localhost on this PC or the trusted, paired HTTPS address on your spatial device.';return;}
  if(!navigator.xr){status.textContent='This browser does not expose WebXR. Your ordinary 3D Earth remains available. Open this address on a compatible spatial device.';return;}
  const support=await Promise.allSettled(['immersive-vr','immersive-ar'].map(mode=>navigator.xr.isSessionSupported(mode)));vr.disabled=!(support[0].status==='fulfilled'&&support[0].value);ar.disabled=!(support[1].status==='fulfilled'&&support[1].value);
  status.textContent=vr.disabled&&ar.disabled?'No supported immersive device is currently available. Connect your device, then check again.':'Choose an available mode. Your browser will request access when you enter.';
 }
 function restore(){
  leaveMantle();
  if(!saved)return;cancelVoice();voiceMessage='' ;composing=false;composeKey=null;composeKind=null;question.value='';questionLabel.hidden=true;clearAnswer();answerPane=false;ready=false;session=null;starting=false;hitSource?.cancel();hitSource=null;reticle.visible=false;overlay.hidden=true;document.body.classList.remove('spatial-active');for(const [element,value]of saved.inert)element.inert=value;earth.controls.enabled=saved.controls;earth.controls.autoRotate=saved.auto;earth.camera.position.copy(saved.position);earth.camera.quaternion.copy(saved.quaternion);earth.camera.updateMatrixWorld(true);earth.targetCamera=null;earth.renderer.autoClear=saved.autoClear;earth.renderer.xr.enabled=false;const resized=earth.container.clientWidth!==saved.width||earth.container.clientHeight!==saved.height;saved=null;if(resized)queueMicrotask(()=>{if(!session&&!starting)earth.resize();});status.textContent='Spatial session ended. Your ordinary Earth view is restored.';void check();
 }
 async function end(){try{await session?.end();}catch(e){status.textContent='Could not end the session: '+e.message;}}
 async function start(mode){
  if(starting||session)return;const attempt=++attemptSerial;starting=true;vr.disabled=ar.disabled=true;status.textContent='Opening spatial session…';
  let acquired;
  try{
   acquired=await navigator.xr.requestSession(mode,{requiredFeatures:mode==='immersive-ar'?['local','hit-test']:['local'],optionalFeatures:['dom-overlay'],domOverlay:{root:overlay}});
   saved={width:earth.container.clientWidth,height:earth.container.clientHeight,inert:[...document.body.children].filter(e=>e!==overlay).map(e=>[e,e.inert]),controls:earth.controls.enabled,auto:earth.controls.autoRotate,position:earth.camera.position.clone(),quaternion:earth.camera.quaternion.clone(),autoClear:earth.renderer.autoClear};session=acquired;sessionMode=mode;session.addEventListener('end',()=>{if(session===acquired)restore();},{once:true});session.addEventListener('select',select);session.addEventListener('visibilitychange',()=>{if(session===acquired&&session.visibilityState==='hidden'&&capture.busy)cancelVoice('Microphone stopped because the spatial session was hidden.');});cancelSpeechCapture('Entered spatial Earth.');
   earth.recording?.stop('Entered spatial Earth');earth.onExternalFocus?.();earth.controls.enabled=false;earth.controls.autoRotate=false;earth.targetCamera=null;earth.renderer.xr.enabled=true;earth.renderer.xr.setReferenceSpaceType('local');
   await earth.renderer.xr.setSession(session);if(session!==acquired)return;
   if(mode==='immersive-ar'){const viewer=await acquired.requestReferenceSpace('viewer');if(session!==acquired)return;const source=await acquired.requestHitTestSource({space:viewer});if(session!==acquired){source.cancel();return;}hitSource=source;}
   placed=mode!=='immersive-ar';initialPose=false;selected=null;radius=.5;rotation=0;sourcePage=0;clearAnswer();answerPane=false;lastCard='';ready=true;starting=false;overlay.hidden=false;for(const [element]of saved.inert)element.inert=true;document.body.classList.add('spatial-active');dialog.close();
  }catch(e){if(acquired){try{await acquired.end();}catch{}}if(attempt!==attemptSerial)return;if(session===acquired)restore();starting=false;await check();status.textContent='Spatial entry did not complete: '+e.message;}
 }
 earth.spatialView={get active(){return !!session;},get ready(){return ready;},get listenerCamera(){return ready&&placed?listenerCamera:null;},end,render(time,frame){
  if(!session||!ready||!frame)return;
  const space=earth.renderer.xr.getReferenceSpace(),pose=frame.getViewerPose(space);if(!pose)return;
  const viewer=new THREE.Matrix4().fromArray(pose.transform.matrix),head=new THREE.Vector3().setFromMatrixPosition(viewer),forward=new THREE.Vector3(0,0,-1).transformDirection(viewer);forward.y=0;if(forward.lengthSq()<.01)forward.set(0,0,-1);forward.normalize();
  if(!initialPose){anchor.copy(head).addScaledVector(forward,1.8);anchor.y-=.1;orientation.setFromUnitVectors(saved.position.clone().normalize(),forward.clone().negate());initialPose=true;}
  if(sessionMode==='immersive-ar'&&!placed){const hit=frame.getHitTestResults(hitSource)[0]?.getPose(space);reticle.visible=!!hit&&hit.transform.matrix[5]>.75;if(reticle.visible)reticle.matrix.fromArray(hit.transform.matrix);}
  lastHead.copy(head);
  if(selected)selected=earth.events.find(e=>e.id===selected.id)??null;
  if(aiKey&&aiKey!==evidenceKey(aiRequestKind)){clearAnswer();answerTitle='Evidence changed';answerLines=['The previous explanation was withheld.', 'Select the current observation or watch and ask again.'];}
  const count=earth.eventGroup.children.find(c=>c.visible&&c.userData.events)?.userData.events.length??0;
  const title=`${new Date(earth.asOf).toISOString()} · ${count} plotted`;
  const state=getState(),mode=state?.future?'FUTURE · HYPOTHESES ONLY':state?.live?'LIVE CATALOG':state?.mode==='strict'?'STRICT OBSERVATION REPLAY':'REVISED-CATALOG REPLAY';
  let lines=['SEISMOSPHERE · '+(sessionMode==='immersive-ar'?'AR':'VR'),mode,title,`${(radius*2).toFixed(2)} m globe · depth ${earth.depthScale}× · ${earth.scientific?'scientific':'cinematic'}`,earth.field.visible||earth.pathGroup.visible||earth.forecastGroup.visible?'Experimental paths / fields / watches are hypotheses.':'Catalog observations and enabled reference layers.',selected?`${selected.provider} · ${selected.id}`:'Point and select an earthquake to inspect it.',selected?`M${selected.mag} ${selected.magType??''} · depth ${selected.depth} km`:placed?'Walk around Earth. Controls below remain available.':'Point at a surface, then select to place Earth.',selected?new Date(selected.time).toISOString():'Choose time and source layers before entering.'];
  if(mantleNotice)lines[7]=mantleNotice;
  if(answerPane)lines=[answerTitle,`${brain==='local'?'Local AI':'Astra'} · ${aiPending?'working':`page ${answerPage+1} / ${Math.max(1,Math.ceil(answerLines.length/5))}`}`,...(answerLines.length?answerLines.slice(answerPage*5,answerPage*5+5):['Choose Explain, Watch or Against.']), 'AI explains evidence; it does not issue forecasts.'];
  if(sourcePage)lines=['VISIBLE LAYER NOTES',`Page ${sourcePage} / ${Math.ceil(sourceLines.length/5)} · Sources advances`,...sourceLines.slice((sourcePage-1)*5,sourcePage*5),'Full receipts and licences: Layers & sources.'];
  const stale=composing&&composeKey!==evidenceKey(composeKind);questionLabel.hidden=!composing;question.disabled=capture.busy;if(stale&&capture.busy)cancelVoice('Evidence changed. Transcript withheld; your question is kept.');
  if(composing){const at=question.selectionEnd,from=Math.max(0,at-93),preview=(from?'…':'')+question.value.slice(from,at)+'▏'+question.value.slice(at,from+186)+(question.value.length>from+186?'…':'');lines=['ASK ABOUT SELECTED EVIDENCE',composeTarget,`${brain==='local'?'Local AI':'Astra'} · ${question.value.length} / 2000 characters`,...(preview.match(/.{1,62}(?:\s|$)|.{1,62}/g)??[]).slice(0,3),'Speech: '+(languages[languageIndex]?.language??'unavailable'),...((voiceMessage||'').match(/.{1,62}(?:\s|$)|.{1,62}/g)??[]).slice(0,2),stale?'Evidence changed. Return and reopen Ask; text is kept.':!state?.analysis?'Waiting for analysis. Draft kept. Send is disabled.':'Send asks about this evidence. No forecast is issued.'];}
  voiceTargets[0].userData.rename(capture.recording?'Transcribe':capture.busy?'Working…':'Dictate');
  for(const target of targets){
   const {kind,label,button}=target.userData;
   let visible;
   if(label==='Exit')visible=true;
   else if(interior)visible=kind==='interior';
   else if(kind==='interior')visible=false;
   else if(kind==='normal')visible=!composing&&(target!==enter||sessionMode==='immersive-vr');
   else visible=composing&&(kind!=='key'||!!button.textContent);
   target.visible=visible;
   const hidden=!visible||kind==='key';
   if(button.hidden!==hidden)button.hidden=hidden;
   if(!visible)continue;
   let disabled=loadingInterior&&label!=='Exit';
   if(kind==='interior'){
    disabled=(label==='Locate'&&!interior.canJump)||(label==='Lid'&&!interior.hasLid)||(label==='Slab2'&&!interior.slabs);
   }else if(kind==='normal'){
    disabled||=aiPending&&['Explain','Watch','Against','Brain','Ask','Mantle'].includes(label);
   }else if(kind==='voice'){
    disabled=label==='Cancel mic'?!capture.busy:label==='Language'?capture.busy||languages.length<2:
     voiceLoading||!languages.length||!capture.supported||!canWrite()||stale||capture.busy&&!capture.recording;
   }else{
    disabled=(label!=='Return'&&capture.busy)||(label==='Send'&&(!state?.analysis||!question.value.trim()||stale||!canWrite()));
   }
   if(button.disabled!==disabled)button.disabled=disabled;
   target.material.color.setHex(disabled?0x607078:0xffffff);
  }
  if(interior){
   try{lines=interior.update(viewer,listenerCamera);}
   catch(error){leaveMantle();mantleNotice='Returned to globe · '+error.message;}
  }
  // Head motion still updates every frame. Limit the 2 MB text texture upload
  // while tracking small movements, with immediate feedback on input.
  if(!interior||time>=nextReadout){
   const key=lines.join('\n');
   if(key!==lastCard){
    lastCard=key;paint(lines);nextReadout=time+100;
    overlay.querySelector('p').textContent=answerPane||sourcePage?[lines[0],lines[1],lines.slice(2,-1).join(' '),lines.at(-1)].join('\n\n'):lines.join(' · ');
   }
  }
  // A compact head-relative panel is available even without DOM-overlay support.
  panel.position.set(0,composing?-.28:-.52,-1.35).applyMatrix4(viewer);panel.quaternion.setFromRotationMatrix(viewer);stage.updateMatrixWorld(true);
  const renderer=earth.renderer;
  if(!interior){placeMatrix();matrix.clone().invert().multiply(viewer).decompose(listenerCamera.position,listenerCamera.quaternion,new THREE.Vector3());listenerCamera.updateMatrixWorld(true);}
  earth.sonification?.updateListener(listenerCamera);renderer.autoClear=true;
  try{if(interior)renderer.render(interior.scene,camera);else if(placed)renderSpatialEarth(earth,renderer,camera,placeMatrix(),sessionMode==='immersive-ar');else renderer.clear();
  renderer.autoClear=false;renderer.clearDepth();renderer.render(stage,camera);}catch(e){status.textContent='Spatial rendering interrupted: '+e.message;void end();}finally{renderer.autoClear=saved?.autoClear??true;}
 }};
 button.onclick=()=>{dialog.showModal();void check();};dialog.querySelector('[aria-label="Close spatial Earth"]').onclick=()=>dialog.close();dialog.querySelector('#spatial-check').onclick=check;vr.onclick=()=>start('immersive-vr');ar.onclick=()=>start('immersive-ar');navigator.xr?.addEventListener('devicechange',check);void check();
}
