import * as THREE from 'three';
import {eventColor} from './event-colors.js';

export function clusterMaterial(points,dpr){
 const sizes=points.map(({row})=>Math.min(26,Math.max(9,10+row.mag*2.6))*dpr);
 const material=new THREE.ShaderMaterial({
  transparent:true,depthTest:false,depthWrite:false,vertexColors:true,
  vertexShader:`
   attribute float diameter;
   varying vec3 tint;
   void main(){
    tint=color;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_PointSize=diameter;
   }`,
  fragmentShader:`
   varying vec3 tint;
   void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=length(p);
    if(r>1.)discard;
    float core=1.-smoothstep(.38,.53,r);
    float edge=smoothstep(.5,.66,r);
    vec3 highlight=vec3(.85)*exp(-22.*dot(p+vec2(.11,.14),p+vec2(.11,.14)));
    gl_FragColor=vec4(mix(vec3(.003,.012,.03),tint,core+edge)+highlight,
     mix(.94,.46*(1.-smoothstep(.63,1.,r)),edge));
    #include <colorspace_fragment>
   }`
 });
 return {material,sizes:new THREE.Float32BufferAttribute(sizes,1)};
}

export function clusterMeans(scene,frame,{from,to}){
 const group=new THREE.Group();
 if(from&&to){
   const ends=[from,to].map((point,i)=>{
     const {x,z}=frame.project(point);
     const marker=new THREE.Mesh(new THREE.OctahedronGeometry(1),
       new THREE.MeshBasicMaterial({color:i?0xffb952:0x73deff,wireframe:true,transparent:true,depthTest:false,depthWrite:false}));
     marker.renderOrder=5;marker.position.set(x,-point.depth,z);group.add(marker);
     return marker.position;
   });
   const dash=ends[0].distanceTo(ends[1])/16;
   if(dash>0){
     const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(ends),new THREE.LineDashedMaterial({
       color:0xffffff,dashSize:dash,gapSize:dash,transparent:true,depthTest:false,depthWrite:false}));
     line.computeLineDistances();line.renderOrder=4;group.add(line);
   }
   scene.add(group);
 }
 return group;
}

export function clusterPlot(sequence,snapshot,points,seek,signal,dotColor=row=>eventColor(row,'depth')){
 const {rate,migration,diameterKm}=snapshot.swarm??{rate:{start:snapshot.start,end:snapshot.asOf}};
 const panel=document.createElement('div');
 panel.className='cluster-chart';
 panel.innerHTML=`<div><strong></strong><span></span><button class="secondary">Save JSON</button></div>
  <canvas aria-hidden="true" title="Magnitude by origin time · drag to scrub"></canvas>
  <small></small>`;
 sequence.after(panel);
 panel.querySelector('strong').textContent=!snapshot.swarm?snapshot.events.length+' visible events':rate.earlyCount+' → '+rate.lateCount+' events';
 panel.querySelector('span').textContent=!snapshot.swarm?'Selected from globe · full group':diameterKm.toFixed(1)+' km across · full group';
 const detail=panel.querySelector('small');
 if(snapshot.activity){
   const {early,late}=snapshot.activity;
   panel.querySelector('strong').textContent=early+' → '+late+' events';
   panel.querySelector('span').textContent='Two '+snapshot.hours+'h windows · full cell';
   detail.textContent='USGS · 2° cell before display filters · '+snapshot.mode+' · Times in UTC';
 }else if(!snapshot.swarm)detail.textContent='Screen overlap depends on zoom and filters. Times are UTC.';
 else if(migration.from&&migration.to){
   detail.innerHTML='<b>◇ Early</b> → <b>◇ Late</b> means · ';
   const {distanceKm,bearingDegrees,depthChangeKm}=migration;
   detail.append(distanceKm.toFixed(2)+' km horizontal'+(bearingDegrees==null?'':' at '+Math.round(bearingDegrees)%360+'°')+
     ' · depth '+(depthChangeKm>0?'+':'')+depthChangeKm.toFixed(2)+' km · '+snapshot.mode);
 }else detail.textContent='Only one half contains events · '+snapshot.mode;
 panel.querySelector('button').onclick=()=>{
   const link=document.createElement('a');
   link.href=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
   const point=snapshot.swarm?.center??snapshot.center;
   link.download=(snapshot.activity?'SeismoSphere-activity-':snapshot.swarm?'SeismoSphere-cluster-':'SeismoSphere-overlap-')+snapshot.asOf+'-'+point.lat.toFixed(3)+'-'+point.lon.toFixed(3)+'.json';
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
 };
 const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
 let timeline,current;
 const pad=34;
 const stamp=t=>rate.end-rate.start<86400000?new Date(t).toISOString().slice(11,16):new Date(t).toISOString().slice(5,10);
 function draw(){
   canvas.hidden=!timeline;
   if(!timeline)return;
   const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
   if(!w||!h)return;
   if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
     canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   }
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
   const mags=timeline.order.map(i=>points[i].row.mag);
   const low=Math.floor(Math.min(...mags)),high=Math.max(low+1,Math.ceil(Math.max(...mags)));
   const x=time=>pad+(time-rate.start)/(rate.end-rate.start)*(w-pad-8);
   const middle=x((rate.start+rate.end)/2);
   ctx.fillStyle='#49dfff10';ctx.fillRect(pad,0,middle-pad,h-16);
   ctx.fillStyle='#ffb6560c';ctx.fillRect(middle,0,middle-pad,h-16);
   ctx.font='11px system-ui';ctx.fillStyle='#aed3e2';
   ctx.fillText('M'+high,2,11);ctx.fillText('M'+low,2,h-19);
   ctx.fillText(stamp(rate.start),pad,h-3);
   ctx.fillText('UTC',middle-11,h-3);ctx.fillText(stamp(rate.end),w-42,h-3);
   for(const i of timeline.order){
     const {row}=points[i];
     const y=6+(high-row.mag)/(high-low)*(h-29);
     ctx.globalAlpha=current&&row.time>current.time ? .16 : .83;
     ctx.fillStyle=dotColor(row);ctx.beginPath();ctx.arc(x(row.time),y,2,0,2*Math.PI);ctx.fill();
   }
   ctx.globalAlpha=1;
   if(current){ctx.fillStyle='#ffedff';ctx.fillRect(x(current.time)-1,0,2,h-15);}
 }
 function scrub(e){
   if(!timeline)return;
   const fraction=(e.clientX-canvas.getBoundingClientRect().left-pad)/(canvas.clientWidth-pad-8);
   const t=rate.start+fraction*(rate.end-rate.start);
   const {frames}=timeline;
   let i=frames.findIndex(f=>f.time>=t);
   if(i<0)i=frames.length-1;
   if(i&&t-frames[i-1].time<frames[i].time-t)i--;
   seek(i);
 }
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);scrub(e);};
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))scrub(e);};
 const observer=new ResizeObserver(draw);observer.observe(canvas);
 signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
 return (data,frame)=>{timeline=data;current=frame;draw();};
}


// Contour the original ETOPO elevations even when the surface is raised.
export function clusterSurface(terrain,heights){
 terrain.setAttribute('metres',new THREE.BufferAttribute(heights,1));
 return new THREE.ShaderMaterial({
   side:THREE.DoubleSide,
   vertexShader:`
    attribute float metres;
    varying float elevation;
    varying vec3 slope;
    void main(){
      elevation=metres;
      slope=normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying float elevation;
    varying vec3 slope;
    float contour(float interval,float px){
      float dist=abs(fract(elevation/interval+.5)-.5)*interval;
      return (1.-smoothstep(.12,1.05,dist/px))*(1.-smoothstep(.13,.43,px/interval));
    }
    void main(){
      float px=max(.05,fwidth(elevation));
      vec3 n=normalize(slope);
      float shade=clamp(.60+dot(n,normalize(vec3(-1.,.15,-.68)))*1.7,.18,1.45);
      vec3 sea=mix(vec3(.001,.009,.035),vec3(.008,.141,.224),exp(min(0.,elevation)/1800.));
      vec3 land=mix(vec3(.012,.112,.111),vec3(.13,.21,.25),smoothstep(0.,2300.,elevation));
      land=mix(land,vec3(.58,.49,.34),smoothstep(2200.,5700.,elevation));
      vec3 base=mix(sea,land,smoothstep(-.5,.5,elevation))*shade;
      float lines=.085*contour(100.,px)+.15*contour(500.,px);
      float coast=1.-smoothstep(.1,1.25,abs(elevation)/px);
      gl_FragColor=vec4(base+vec3(.22,.75,1.)*(lines+coast*.49),1.);
      #include <colorspace_fragment>
    }`
 });
}
