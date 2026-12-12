import * as THREE from './vendor/three.module.js';
import {SECTION_EARTH_KM as R,surfaceVector} from './section-geometry.js';

const duration=6000;
const valid=p=>Number.isFinite(p?.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180;

// Retain the draft's own source revision, including in revised-catalog replay.
export function pulseGeometry(draft,source,cutoff,strict){
 if(!draft||draft.id||!draft.key||!valid(draft.center)||!valid(source)||!source.id||
    !Number.isFinite(cutoff)||draft.asOf!==cutoff||!draft.sources?.includes(source.id)||
    !draft.sourceEvents?.includes(source)||source.type!=='earthquake'||
    !Number.isFinite(source.mag)||!Number.isFinite(source.time)||source.time>cutoff||
    strict&&(!Number.isFinite(source.observedAt)||source.observedAt>cutoff)||
    !Number.isFinite(source.depth)||source.depth<0||source.depth>=R)return null;
 const origin=new THREE.Vector3(...surfaceVector(source)).multiplyScalar(1-source.depth/R);
 const target=new THREE.Vector3(...surfaceVector(draft.center));
 const radius=origin.distanceTo(target);
 if(radius<1e-7)return null;
 return {origin,target,radius,distanceKm:radius*R};
}

function pulseMesh(){
 const shell=new THREE.Mesh(new THREE.SphereGeometry(1,96,64),new THREE.ShaderMaterial({
   transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
   vertexShader:`
     varying vec3 n,eye,radial;
     varying float datum;
     void main(){
       vec4 p=modelViewMatrix*vec4(position,1.);
       n=normalMatrix*normal;eye=-p.xyz;
       radial=mat3(viewMatrix)*normalize(modelMatrix[3].xyz);
       datum=length((modelMatrix*vec4(position,1.)).xyz)-1.;
       gl_Position=projectionMatrix*p;
     }`,
   fragmentShader:`
     varying vec3 n,eye,radial;
     varying float datum;
     void main(){
       float facing=abs(dot(normalize(n),normalize(eye)));
       float rim=pow(1.-facing,3.);
       float edge=pow(1.-facing,10.);
       float width=max(fwidth(datum),.00001);
       float line=1.-smoothstep(.3,1.7,abs(datum)/width);
       vec3 color=mix(vec3(.43,.33,1.),vec3(.035,.74,1.),smoothstep(-width,width,datum));
       color=mix(color,vec3(.72,1.,1.),edge);
       color=mix(color,vec3(.31,1.,.87),line);
       // Faint parallels perpendicular to the local vertical reveal the curvature.
       float zone=dot(normalize(n),normalize(radial))*4.;
       float aa=max(fwidth(zone),.001);
       float parallel=(1.-smoothstep(0.,aa,abs(fract(zone+.5)-.5)))*(1.-smoothstep(.12,.45,aa));
       float strength=gl_FrontFacing?1.:.4;
       gl_FragColor=vec4(color,strength*min(1.,.05+.62*rim+.68*edge+.9*line+.19*parallel));
     }`
 }));
 shell.material.forceSinglePass=true;
 shell.renderOrder=3;
 return shell;
}

export function setupSourcePulse(earth,{prepare,isFuture,strict}){
 const panel=document.createElement('section');
 panel.id='source-pulse';panel.hidden=true;panel.setAttribute('aria-label','Source to target model illustration');
 panel.innerHTML=`<button data-play></button><div><strong></strong><output></output>
   <input type="range" min="0" max="1000" aria-label="Illustrative shell radius">
   <small>Model chord · no travel time</small></div>
   <button data-close aria-label="Close source pulse">×</button>`;
 document.querySelector('#workspace').append(panel);
 const play=panel.querySelector('[data-play]'),slider=panel.querySelector('input'),out=panel.querySelector('output');
 const group=new THREE.Group(),shell=pulseMesh();
 const line=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({
   color:0xeaffff,transparent:true,opacity:.94,depthTest:false,depthWrite:false
 }));
 line.renderOrder=5;
 const dots=[0xc7b6ff,0xffcb60].map(color=>{
   const point=new THREE.Sprite(new THREE.SpriteMaterial({map:earth.disc,color,transparent:true,depthTest:false,depthWrite:false}));
   point.renderOrder=6;
   return point;
 });
 group.add(shell,line,...dots);group.visible=false;earth.scene.add(group);
 let view;
 function progress(fraction){
   view.fraction=fraction;
   shell.geometry.setDrawRange(0,fraction?Infinity:0);
   shell.scale.setScalar(Math.max(.000001,view.radius*fraction));
   const km=(view.distanceKm*fraction).toFixed(1);
   const label=km+' / '+view.distanceKm.toFixed(1)+' km';
   if(out.textContent!==label){
     out.textContent=label;
     slider.value=String(Math.round(fraction*1000));
     slider.setAttribute('aria-valuetext',label);
   }
 }
 function run(enabled){
   view.playing=enabled;view.last=null;
   play.textContent=enabled?'Ⅱ':view.fraction===1?'↻':'▶';
   play.setAttribute('aria-label',enabled?'Pause source pulse':view.fraction===1?'Replay source pulse':'Play source pulse');
   play.disabled=earth.reduced;
   earth.needsFrame=true;
 }
 function close(restore=true){
   if(!view)return;
   const {previous,arrival}=view;
   if(arrival&&earth.targetCamera===arrival){earth.targetCamera=null;earth.cameraMove=null;}
   group.visible=false;panel.hidden=true;view=null;
   earth.needsFrame=true;
   if(restore&&!earth.selected&&!earth.geology?.section&&!earth.geology?.curvedPath){
     if(!previous.xray&&earth.xray)earth.setXray(false);
     if(previous.scale!==1&&earth.depthScale===1){
       document.querySelector('#depth-scale').value=String(previous.scale);
       earth.setDepth(previous.scale);
     }
   }
 }
 function available(draft,source){
   return !isFuture()&&!earth.scientific&&!earth.geology?.section&&!earth.geology?.curvedPath&&
     earth.fieldDrafts.includes(draft)&&pulseGeometry(draft,source,earth.asOf,strict());
 }
 function open(draft,source){
   const geometry=available(draft,source);
   if(!geometry)return false;
   close();prepare();
   if(earth.depthShell?.evidence)earth.depthShell.close();
   const previous={xray:earth.xray,scale:earth.depthScale};
   if(earth.depthScale!==1){
     document.querySelector('#depth-scale').value='1';
     earth.setDepth(1);
   }
   if(!earth.xray)earth.setXray(true);
   const {origin,target,radius}=geometry;
   shell.position.copy(origin);
   line.geometry.dispose();
   line.geometry=new THREE.BufferGeometry().setFromPoints([origin,target]);
   line.computeLineDistances();line.material.dashSize=radius/32;line.material.gapSize=radius/50;
   dots[0].position.copy(origin);dots[1].position.copy(target);
   panel.querySelector('strong').textContent='M'+source.mag.toFixed(1)+' · '+source.depth.toFixed(1)+' km deep → '+draft.region;
   panel.setAttribute('aria-label',source.place+' to '+draft.region+' · illustrative model shell');
   panel.querySelector('strong').title=source.place+' · '+source.id+' → '+draft.region;
   panel.hidden=false;group.visible=true;
   view={...geometry,previous,draft,source};
   progress(earth.reduced?1:0);run(!earth.reduced);
   // Tilt the view away from the chord so both endpoints remain distinct
   // even when the epicenter and the model center coincide.
   const axis=origin.clone().normalize();
   const tangent=target.clone().addScaledVector(axis,-target.dot(axis));
   if(tangent.lengthSq()<1e-10)tangent.set(-axis.z,0,axis.x);
   if(tangent.lengthSq()<1e-10)tangent.set(1,0,0);
   const {left,right,top,bottom}=earth.labelBounds;
   const focal=earth.renderHeight/(2*Math.tan(earth.camera.fov*Math.PI/360));
   const half=Math.max(40,Math.min(right-left,bottom-top)*.42);
   const tilt=Math.min(.42,Math.asin(Math.min(.99,radius*.23/origin.length())));
   axis.multiplyScalar(Math.cos(tilt)).addScaledVector(tangent.normalize(),Math.sin(tilt));
   const distance=Math.min(earth.controls.maxDistance,Math.max(1.28,origin.dot(axis)+Math.hypot(radius,focal*radius*1.34/half)));
   for(const dot of dots)dot.scale.setScalar((distance-dot.position.dot(axis))*32/focal);
   earth.focus({lat:Math.asin(axis.y)*180/Math.PI,lon:Math.atan2(-axis.z,axis.x)*180/Math.PI},
     distance,false,{regional:true});
   view.arrival=earth.targetCamera;
   return true;
 }
 function sync(now){
   if(!view)return;
   if(earth.depthScale!==1||earth.geology?.section||earth.geology?.curvedPath||
      earth.selected||earth.watchInspection||earth.resolvedWatch||earth.depthShell?.evidence)return close(false);
   if(!earth.xray||earth.scientific||isFuture()||earth.asOf!==view.draft.asOf||
      !earth.fieldDrafts.includes(view.draft)||earth.targetCamera&&earth.targetCamera!==view.arrival)return close();
   if(earth.reduced!==play.disabled){if(earth.reduced)progress(1);run(false);}
   if(!view.playing||view.arrival&&earth.targetCamera===view.arrival)return;
   if(view.last!==null)progress(Math.min(1,view.fraction+Math.max(0,now-view.last)/duration));
   view.last=now;
   if(view.fraction===1)run(false);
 }
 function evidence(){
   if(!view||!earth.xray||earth.depthScale!==1||earth.selected||earth.watchInspection||
      earth.resolvedWatch||earth.depthShell?.evidence||!available(view.draft,view.source))return null;
   const {draft,source,distanceKm,fraction}=view;
   return {draftKey:draft.key,cutoff:draft.asOf,center:draft.center,source,
     earthRadiusKm:R,chordKm:distanceKm,radiusKm:fraction*distanceKm,cycleMs:duration,
     sourceCutoffMode:strict()?'strict':'revised',playing:view.playing,region:draft.region,
     method:'Illustrative sphere from catalog hypocenter to draft center on the reference sphere. No physical wave speed or travel time.'};
 }
 play.onclick=()=>{if(view.fraction===1)progress(0);run(!view.playing);};
 slider.oninput=()=>{progress(slider.valueAsNumber/1000);run(false);};
 panel.querySelector('[data-close]').onclick=()=>{close();earth.renderer.domElement.focus({preventScroll:true});};
 panel.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();panel.querySelector('[data-close]').click();}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&view)run(false);});
 earth.sourcePulse={available,open,close,sync,evidence,get playing(){return !!view?.playing;},
   get draft(){return view?.draft;},get radiusKm(){return view?view.distanceKm*view.fraction:null;}};
}
