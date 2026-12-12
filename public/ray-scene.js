import * as THREE from 'three';
import {OrbitControls} from '/vendor/OrbitControls.js';
import {resizeDisplay,presentDisplay} from './webgl-display.js';
import {rayFrame,rayAt,rayPosition} from './ray-geometry.js';

// The cut is the actual great-circle plane. In section coordinates the
// near hemisphere is absent and the retained hemisphere has negative z.
function planet(scene,data,frame,draw){
 const R=data.earthRadiusKm;
 const textures=['earth','earth-night','earth-clouds'].map(name=>{
   const tex=new THREE.TextureLoader().load('/assets/'+name+'.jpg',draw);
   tex.colorSpace=THREE.SRGBColorSpace;
   tex.wrapS=THREE.RepeatWrapping;tex.anisotropy=4;
   return tex;
 });
 const basis=new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeBasis(
   ...[frame.x,frame.y,frame.z].map(v=>new THREE.Vector3(...v))));
 const shell=new THREE.Mesh(new THREE.SphereGeometry(1,160,144,Math.PI,Math.PI),new THREE.ShaderMaterial({
   uniforms:{basis:{value:basis},land:{value:textures[0]},city:{value:textures[1]},cloud:{value:textures[2]}},
   vertexShader:`varying vec3 local,n;
    void main(){local=position;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 local,n;
    uniform sampler2D land,city,cloud;
    uniform mat3 basis;
    void main(){
     vec3 p=normalize(basis*local);
     vec2 st=vec2(.5+atan(-p.z,p.x)/6.2831853,.5+asin(clamp(p.y,-1.,1.))/3.14159265);
     float rim=1.-clamp(normalize(n).z,0.,1.);
     float light=.62+.36*dot(normalize(n),normalize(vec3(-.4,.78,.5)));
     vec3 daylight=texture2D(land,st).rgb;
     // The orbital composite stores cloud cover in blue, land in green.
     float cover=texture2D(cloud,st).b;
     float shadow=texture2D(cloud,st+vec2(.003,-.005)).b;
     vec3 c=daylight*(.45+light)*(1.-.58*shadow)+texture2D(city,st).rgb*1.34;
     float density=smoothstep(.02,.62,cover);
     c=mix(c,vec3(.67,.85,1.)*(.47+light*.63+.41*(cover-shadow)),density*.9);
     c+=vec3(.025,.23,.76)*pow(rim,7.)+vec3(.27,.75,1.)*pow(rim,23.);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
    }`
 }));
 scene.add(shell);
 const face=new THREE.Mesh(new THREE.CircleGeometry(1,384),new THREE.ShaderMaterial({
   uniforms:{bound:{value:new THREE.Vector3(...[data.innerCoreKm,data.coreKm,data.mohoKm].map(k=>1-k/R))}},
   vertexShader:`varying vec2 point;
    void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 point;
    uniform vec3 bound;
    float hash(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
    float noise(vec2 p){
     vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
     return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);
    }
    void main(){
     float r=length(point),px=max(fwidth(r),.0003);
     float a=noise(point*6.),b=noise(point*19.+a*4.);
     float grain=.42*a+.31*b+.18*noise(point*48.+b*6.)+.09*noise(point*128.);
     vec3 inner=mix(vec3(1.25,.69,.21),vec3(.48,.16,.036),r/bound.x);
     vec3 outer=mix(vec3(.37,.071,.022),vec3(.065,.009,.026),smoothstep(bound.x,bound.y,r));
     vec3 mantle=mix(vec3(.041,.013,.042),vec3(.009,.046,.099),smoothstep(bound.y,1.,r));
     vec3 c=mix(inner,outer,smoothstep(bound.x-px,bound.x+px,r));
     c=mix(c,mantle,smoothstep(bound.y-px,bound.y+px,r));
     c*=.58+.95*grain;
     c+=vec3(.8,.28,.06)*exp(-94.*abs(r-bound.x));
     c+=vec3(.49,.11,.026)*exp(-68.*abs(r-bound.y));
     c+=vec3(.12,.57,.92)*exp(-100.*abs(r-bound.z));
     c+=vec3(.45,.83,1.)*smoothstep(bound.z,1.,r);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
    }`
 }));
 scene.add(face);
 // Separate, accurately located interface ticks even when two reference
 // models place the same named boundary at different depths.
 for(const depth of data.discontinuitiesKm){
   if(depth<=data.mohoKm||depth>=data.coreKm)continue;
   const r=1-depth/R;
   const ring=new THREE.Mesh(new THREE.RingGeometry(r-.0012,r+.0012,384),
     new THREE.MeshBasicMaterial({color:0x70b9dc,transparent:true,opacity:.35,depthWrite:false}));
   ring.position.z=.00005;scene.add(ring);
 }
 return textures;
}

function rayStrip(samples,frame,R,color){
 const pos=[],next=[],indices=[],uv=[];
 const points=samples.map(sample=>new THREE.Vector3(...rayPosition(sample,frame.half,R)));
 for(const [i,p] of points.entries()){
   const tangent=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();
   for(const sign of [-1,1]){
     pos.push(...p.toArray());next.push(...tangent.toArray());uv.push(sign,samples[i][0]);
   }
   const j=2*i;
   if(i)indices.push(j-2,j-1,j,j,j-1,j+1);
 }
 const g=new THREE.BufferGeometry();
 for(const [key,values,size] of [['position',pos,3],['along',next,3],['uv',uv,2]])
   g.setAttribute(key,new THREE.Float32BufferAttribute(values,size));
 g.setIndex(indices);
 const line=new THREE.Mesh(g,new THREE.ShaderMaterial({
   uniforms:{screen:{value:new THREE.Vector2()},tint:{value:new THREE.Color(color)},clock:{value:0},focus:{value:0}},
   vertexShader:`uniform vec2 screen;uniform float focus;attribute vec3 along;varying vec2 trail;
    void main(){
      trail=uv;
      vec4 v=projectionMatrix*modelViewMatrix*vec4(position,1.);
      vec2 d=(projectionMatrix*modelViewMatrix*vec4(along,0.)).xy*screen;
      v.xy+=vec2(-d.y,d.x)/max(length(d),.00001)*uv.x*(7.+9.*focus)/screen;
      gl_Position=v;
    }`,
   fragmentShader:`varying vec2 trail;uniform float focus,clock;uniform vec3 tint;
    void main(){
      float r=abs(trail.x),dt=clock-trail.y;
      float aa=max(fwidth(trail.x)*.56,.015);
      float core=1.-smoothstep(.14-aa,.14+aa,r);
      float pulse=exp(-abs(dt)*(dt>0.?.038:.24));
      float spill=exp(-r*r*6.);
      float ready=smoothstep(-1.,1.,dt);
      float power=mix(.41,.82,ready)+.18*focus;
      vec3 c=mix(tint*.62,vec3(1.),pulse*core);
      c+=tint*(.44*core+.57*pulse);
      gl_FragColor=vec4(c,(.72+.28*focus)*power*min(1.,core+spill*(.22+.46*pulse)));
      #include <colorspace_fragment>
    }`,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true
 }));
 return line;
}

export function createRayScene(view,data){
 const frame=rayFrame(data),R=data.earthRadiusKm;
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 const canvas=renderer.domElement;
 canvas.tabIndex=0;canvas.setAttribute('aria-label','Ray section. Drag to orbit, pinch or scroll to zoom. Arrow keys rotate, plus and minus zoom, Home resets.');
 view.prepend(canvas);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,12);
 let closed=false,width,height;
 function draw(){
   if(closed||!width||!height)return;
   renderer.render(scene,camera);presentDisplay(renderer);
   let last;
   for(const {el,point} of labels){
     const p=point.clone().project(camera);
     const x=Math.max(38,Math.min(width-38,(p.x+1)*width/2)),y=(1-p.y)*height/2;
     const shift=last&&Math.abs(x-last.x)<78&&Math.abs(y-last.y)<28?43:0;
     el.style.left=x+'px';
     el.style.top=Math.max(32,Math.min(height-3,y+shift))+'px';
     last={x,y};
     el.hidden=Math.max(Math.abs(p.x),Math.abs(p.y))>1.04;
   }
 }
 const textures=planet(scene,data,frame,draw),labels=[];
 function marker(sample,color,size,text){
   const p=new THREE.Mesh(new THREE.SphereGeometry(size,24,16),new THREE.MeshBasicMaterial({color,depthTest:false,transparent:true}));
   p.position.fromArray(rayPosition(sample,frame.half,R));p.renderOrder=5;scene.add(p);
   const halo=new THREE.Mesh(new THREE.RingGeometry(size*1.55,size*1.88,48),new THREE.MeshBasicMaterial({color,depthTest:false,transparent:true}));
   halo.position.copy(p.position);halo.renderOrder=4;scene.add(halo);
   if(text){
     const el=document.createElement('span');el.textContent=text;view.append(el);
     labels.push({el,point:p.position});
   }
   return {p,halo};
 }
 marker([0,0,data.event.depth],0xff8168,.017,'Source');
 marker([0,frame.half*2,0],0x88f7ca,.017,'Receiver');
 const head=marker([0,0,data.event.depth],0xffffff,.012);
 const lines=data.arrivals.map(a=>{
   const line=rayStrip(a.samples,frame,R,/^s/i.test(a.phase)?0xffba60:0x33dcff);
   scene.add(line);return line;
 });
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;controls.minZoom=.7;controls.maxZoom=7;
 controls.minAzimuthAngle=-1.28;controls.maxAzimuthAngle=1.28;
 controls.minPolarAngle=.55;controls.maxPolarAngle=Math.PI-.55;
 function reset(){
   camera.zoom=1;camera.position.set(-1.45,2.65,3.05);camera.updateProjectionMatrix();
   controls.update();draw();
 }
 reset();controls.addEventListener('change',draw);
 canvas.onkeydown=e=>{
   const delta={ArrowLeft:[-.09,0],ArrowRight:[.09,0],ArrowDown:[0,.09],ArrowUp:[0,-.09]}[e.key];
   if(delta){
     const s=new THREE.Spherical().setFromVector3(camera.position);
     s.theta+=delta[0];s.phi+=delta[1];camera.position.setFromSpherical(s);
   }else if(['+','=','-'].includes(e.key)){
     camera.zoom=THREE.MathUtils.clamp(camera.zoom*(e.key==='-'?.82:1.22),.7,7);camera.updateProjectionMatrix();
   }else if(e.key==='Home')reset();else return;
   e.preventDefault();controls.update();draw();
 };
 const observer=new ResizeObserver(()=>{
   width=view.clientWidth;height=view.clientHeight;
   if(!width||!height)return;
   const unit=Math.min(width,height)/2.25;
   camera.left=-(camera.right=width/(2*unit));camera.bottom=-(camera.top=height/(2*unit));
   camera.updateProjectionMatrix();resizeDisplay(renderer,width,height);
   for(const line of lines)line.material.uniforms.screen.value.set(width,height);
   draw();
 });
 observer.observe(view);
 return {reset,update(time,index,solo){
   for(const [i,line] of lines.entries()){
     line.visible=!solo||i===index;
     line.renderOrder=i===index?3:2;
     line.material.uniforms.focus.value=+(i===index);
     line.material.uniforms.clock.value=time;
   }
   const sample=rayAt(data.arrivals[index].samples,time);
   head.p.position.fromArray(rayPosition(sample,frame.half,R));head.halo.position.copy(head.p.position);
   draw();return sample;
 },dispose(){
   closed=true;observer.disconnect();controls.dispose();
   scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
   for(const t of textures)t.dispose();
   renderer.dispose();renderer.forceContextLoss();view.replaceChildren();
 }};
}
