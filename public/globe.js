import * as THREE from 'three';
import {resizeDisplay,presentDisplay} from './webgl-display.js';
import {pulseForecasts} from './forecast-pulse.js';
import {watchAxis} from './watch-geometry.js';
import {eventColor,markerMode,ringTilt} from './event-colors.js';
import {OrbitControls} from '/vendor/OrbitControls.js';
const RAD=Math.PI/180,R=6371.0088;
function position(p,r=1){return new THREE.Vector3(r*Math.cos(p.lat*RAD)*Math.cos(p.lon*RAD),r*Math.sin(p.lat*RAD),-r*Math.cos(p.lat*RAD)*Math.sin(p.lon*RAD));}
function dest(p,b,km){const d=km/R,br=b*RAD,la=p.lat*RAD,lo=p.lon*RAD;const lat=Math.asin(Math.sin(la)*Math.cos(d)+Math.cos(la)*Math.sin(d)*Math.cos(br));return {lat:lat/RAD,lon:(lo+Math.atan2(Math.sin(br)*Math.sin(d)*Math.cos(la),Math.cos(d)-Math.sin(la)*Math.sin(lat)))/RAD};}
function markerTexture(){const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(32,32,12,0,Math.PI*2);ctx.fill();return new THREE.CanvasTexture(c);}
function glowTexture(){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.1,'rgba(255,255,255,.95)');g.addColorStop(.23,'rgba(255,255,255,.38)');g.addColorStop(.55,'rgba(255,255,255,.07)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);}
export const homeView=Object.freeze({lat:4,lon:151});
export const fieldSigma=.004;
// The map, probe and GPU share the same packed draft centers and weights.
export function fieldSample(targets,point){
  const direction=position(point);
  const contributions=targets.map(({x,y,z,w},index)=>{
    const cosine=THREE.MathUtils.clamp(x*direction.x+y*direction.y+z*direction.z,-1,1);
    return {index,distanceKm:R*Math.acos(cosine),value:w*Math.exp((cosine-1)/fieldSigma)};
  });
  const sum=contributions.reduce((total,c)=>total+c.value,0);
  contributions.sort((a,b)=>b.value-a.value);
  return {sum,intensity:Math.min(1,sum),contributions};
}
export function fieldDifference(current,earlier,point){
  const after=fieldSample(current,point),before=fieldSample(earlier,point);
  return {after,before,change:after.intensity-before.intensity};
}
// Keep every parallel and meridian independent while submitting a single draw.
export function globeGrid(){
  const vertices=[],indices=[];
  function trace(start,end,point){
    let previous;
    for(let degree=start;degree<=end;degree+=2){
      const index=vertices.length;
      vertices.push(position(point(degree),1.003));
      if(previous!==undefined)indices.push(previous,index);
      previous=index;
    }
  }
  for(let lat=-60;lat<=60;lat+=30)trace(-180,180,lon=>({lat,lon}));
  for(let lon=-180;lon<180;lon+=30)trace(-90,90,lat=>({lat,lon}));
  const geometry=new THREE.BufferGeometry().setFromPoints(vertices);
  geometry.setIndex(indices);
  return new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0x5b9bb7,transparent:true,opacity:.06}));
}
// A fixed illustrative sky. Bake the dust and star clouds once, so orbiting
// and recording sample the same pattern without running noise per frame.
export function starClouds(random){
  const width=1024,height=256,field=new Float32Array(width*height);
  for(let size=64;size>=1;size/=2){
    const cols=width/size,rows=height/size;
    const lattice=Float32Array.from({length:cols*(rows+1)},()=>random()-.5);
    const weight=Math.pow(size/64,.29);
    for(let y=0;y<height;y++){
      const row=Math.floor(y/size)*cols,t=(y%size)/size,fy=t*t*(3-2*t);
      for(let x=0;x<width;x++){
        const i=Math.floor(x/size),a=row+i,b=row+(i+1)%cols;
        const s=(x%size)/size,fx=s*s*(3-2*s);
        const low=lattice[a]+fx*(lattice[b]-lattice[a]);
        const high=lattice[a+cols]+fx*(lattice[b+cols]-lattice[a+cols]);
        field[y*width+x]+=weight*(low+fy*(high-low));
      }
    }
  }
  const pixels=new Uint8Array(field.length*4);
  for(let i=0;i<field.length;i++){
    const lat=(Math.floor(i/width)+.5)/height-.5;
    const gas=field[i],dust=field[i+91-(i%width+91>=width?width:0)];
    const offset=lat+.038*dust;
    const lane=Math.exp(-offset*offset*1250);
    const glow=Math.exp(-lat*lat*35)*(1-.87*lane)*Math.max(0,.57+gas)**2;
    const warmth=Math.max(0,Math.min(1,.38+dust));
    pixels[4*i]=55+172*warmth;
    pixels[4*i+1]=130+46*warmth;
    pixels[4*i+2]=247-133*warmth;
    pixels[4*i+3]=Math.min(135,glow*49);
  }
  const map=new THREE.DataTexture(pixels,width,height);
  map.wrapS=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
// NOAA fractional-year approximation, evaluated at the displayed UTC instant.
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF
export function subsolarPoint(time){
  const year=new Date(time).getUTCFullYear(),start=Date.UTC(year,0,1);
  const g=2*Math.PI*(time-start-43200000)/(Date.UTC(year+1,0,1)-start);
  const {sin,cos}=Math;
  const minutes=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g));
  const lat=(.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g))/RAD;
  const lon=(720-(time-start)%86400000/60000-minutes)/4;
  return {lat,lon:(lon+540)%360-180};
}
// The camera sits on the night side. Its ray towards the Sun passes the
// center at exactly the requested radius, independent of the fitted zoom.
export function solarView(sun,distance,sunrise,radius){
  const s=position(sun);
  const east=new THREE.Vector3(s.z,0,-s.x).normalize();
  const tangent=new THREE.Vector3().crossVectors(s,east).multiplyScalar(-.55)
    .addScaledVector(east,sunrise?-.84:.84).normalize();
  const eye=tangent.multiplyScalar(radius).addScaledVector(s,-Math.sqrt(distance*distance-radius*radius));
  return {lat:Math.asin(eye.y/distance)/RAD,lon:Math.atan2(-eye.z,eye.x)/RAD};
}
// A lifted marker on the far side can clear the depth buffer at the limb.
// Match the picker's tangent plane in view space, including transformed XR views.
function surfaceHorizon(shader){
  shader.vertexShader='varying float facingEarth;\n'+shader.vertexShader.replace(
    '#include <project_vertex>',
    '#include <project_vertex>\nfacingEarth=-dot(mvPosition.xyz,mat3(modelViewMatrix)*position);');
  shader.fragmentShader='varying float facingEarth;\n'+shader.fragmentShader.replace(
    '#include <clipping_planes_fragment>',
    '#include <clipping_planes_fragment>\nif(facingEarth<=0.)discard;');
}
export class Earth {
  setSunlight(time,followTime=this.followTime,twilight=this.twilight){
    this.twilight=!!twilight&&!followTime;
    this.followTime=!!followTime;
    this.sunTime=time;
    this.needsFrame=true;
    if(this.twilight)return this.alignTwilight();
    this.sunPoint=this.followTime&&Number.isFinite(time)?subsolarPoint(time):{lat:29,lon:-128};
    this.localSun.value.copy(position(this.sunPoint));
    this.sun.position.copy(this.localSun.value).multiplyScalar(5);
    this.worldSun.value.copy(this.localSun.value);
  }
  alignTwilight(){
    // A camera-relative key light leaves the terminator just past center.
    // Air, clouds, ocean and city lights share a single direction.
    const n=this.localSun.value.set(.66,.73,-.08).normalize().applyQuaternion(this.camera.quaternion);
    this.sunPoint??={};
    this.sunPoint.lat=Math.asin(THREE.MathUtils.clamp(n.y,-1,1))/RAD;
    this.sunPoint.lon=Math.atan2(-n.z,n.x)/RAD;
    this.sun.position.copy(n).multiplyScalar(5);
    this.worldSun.value.copy(n);
  }
  constructor(container,onSelect,onSelectForecast){
    this.onSelectForecast=onSelectForecast;
    this.container=container;this.onSelect=onSelect;this.depthScale=1;this.labelsEnabled=true;this.xray=false;this.scientific=false;this.events=[];this.forecasts=[];this.selected=null;this.motionPreference=matchMedia('(prefers-reduced-motion: reduce)');this.reduced=this.motionPreference.matches;
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<820?1.5:2));this.renderer.setClearColor(0x050a10,0);this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;container.appendChild(this.renderer.domElement);
    this.adaptiveMotion=true;
    try{this.adaptiveMotion=localStorage.getItem('seismosphere-adaptive')!=='off';}catch{}
    this.renderer.domElement.tabIndex=0;this.renderer.domElement.setAttribute('role','group');this.renderer.domElement.setAttribute('aria-label','Interactive Earth. Arrow keys rotate; plus and minus zoom; Home resets the view. Hold Shift for larger rotation steps.');this.renderer.domElement.addEventListener('keydown',event=>this.navigateKeyboard(event));
    this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(35,1,.01,100);this.camera.position.copy(position(homeView,3.35));
    // Three uploads attributes before an object's onBeforeRender. Sync the
    // ring buffers at scene level so a paused frame and a capture agree.
    this.scene.onBeforeRender=()=>this.points?.syncOutlineGain?.();
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=!this.reduced;this.controls.dampingFactor=.055;this.controls.enablePan=false;this.controls.minDistance=1.2;this.controls.maxDistance=6;this.controls.rotateSpeed=.45;this.controls.zoomSpeed=.6;this.controls.autoRotateSpeed=.18;
    this.controls.addEventListener('start',()=>{this.targetCamera=null;this.cameraMove=null;});
    this.scene.add(new THREE.AmbientLight(0x9dc9ef,.52));this.sun=new THREE.DirectionalLight(0xffefd8,2.65);
    this.localSun={value:new THREE.Vector3()};this.worldSun={value:new THREE.Vector3()};
    let light='twilight';
    try{light=localStorage.getItem('seismosphere-light')||light;}catch{}
    this.setSunlight(null,light==='utc',light==='twilight');
    this.scene.add(this.sun);const fill=new THREE.DirectionalLight(0x498dce,.55);fill.position.set(-2,-1,3);this.scene.add(fill);
    const loader=new THREE.TextureLoader();const highResolution=innerWidth>820&&this.renderer.capabilities.maxTextureSize>=8192;const map=loader.load(highResolution?'/assets/earth-8k.jpg':'/assets/earth.jpg');map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=this.renderer.capabilities.getMaxAnisotropy();
    this.surfaceMaterial=new THREE.MeshPhongMaterial({map,normalMap:loader.load('/assets/earth-normal.jpg'),normalScale:new THREE.Vector2(.35,.35),specularMap:loader.load('/assets/earth-specular.jpg'),specular:new THREE.Color(0x182f42),shininess:45,transparent:true,opacity:1});
    this.night=new THREE.Texture();this.night.colorSpace=THREE.SRGBColorSpace;
    this.oceanDepth={value:null};
    const cloudMap=this.cloudMap=new THREE.Texture();
    this.canUseUltra=highResolution&&!matchMedia('(pointer: coarse)').matches;
    let ultra=(navigator.deviceMemory??8)>=8&&!navigator.connection?.saveData;
    try{const pref=localStorage.getItem('seismosphere-ultra');if(pref!==null)ultra=pref==='on';}catch{}
    // Replace both maps together. Keep existing textures available during a
    // change so a failed download never leaves a half-updated globe.
    const images=new THREE.ImageLoader();
    const loadMaps=ultra=>Promise.all((ultra?['nightmap-8k','clouds-8k']:['night','clouds'])
      .map(key=>images.loadAsync('/assets/earth-'+key+'.jpg')));
    this.setUltra=async enabled=>{
      if(this.loadingMaps)return;
      this.loadingMaps=true;
      this.mapWarning='';
      try{
        const maps=await loadMaps(enabled).catch(error=>{
          if(!enabled)throw error;
          this.mapWarning='8K unavailable. Run node scripts/setup-orbital.mjs to install the maps.';
          enabled=false;
          return this.night.image?null:loadMaps(false);
        });
        if(!maps)return;
        for(const [i,texture] of [this.night,cloudMap].entries()){
          if(texture.image)texture.dispose();
          texture.image=maps[i];texture.needsUpdate=true;
        }
        this.ultra=enabled;
      }catch{
        this.mapWarning='Standard maps unavailable.';
      }finally{
        this.loadingMaps=false;
        this.needsFrame=true;
        this.onMapQuality?.();
      }
    };
    this.setUltra(this.canUseUltra&&ultra);
    for(const texture of [cloudMap,map,this.night,this.surfaceMaterial.normalMap,this.surfaceMaterial.specularMap]){
      texture.wrapS=THREE.RepeatWrapping;
      texture.anisotropy=Math.max(texture.anisotropy,Math.min(4,this.renderer.capabilities.getMaxAnisotropy()));
    }
    this.cloudShadow={value:1};
    this.surfaceMaterial.onBeforeCompile=shader=>{
      this.nightShader=shader;
      shader.uniforms.nightMap={value:this.night};
      shader.uniforms.sunWorld=this.worldSun;
      shader.uniforms.localSun=this.localSun;
      shader.uniforms.cloudCover={value:cloudMap};
      shader.uniforms.cloudShadow=this.cloudShadow;
      shader.uniforms.depthGrid=this.oceanDepth;
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec3 worldN,earthN,eye;varying float orbital;')
        .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nearthN=position;worldN=normalize(mat3(modelMatrix)*normal);eye=cameraPosition-(modelMatrix*vec4(position,1.0)).xyz;orbital=smoothstep(1.28,2.12,length(modelViewMatrix[3].xyz)/length(modelViewMatrix[0].xyz));');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform sampler2D nightMap,depthGrid,cloudCover;uniform vec3 sunWorld,localSun;uniform float cloudShadow;varying vec3 worldN,earthN,eye;varying float orbital;')
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          #ifdef USE_MAP
            vec3 N=normalize(worldN),V=normalize(eye);
            float solar=dot(N,sunWorld);
            float nightSide=(1.0-smoothstep(-0.15,0.32,solar))*orbital;
            vec3 urban=texture2D(nightMap,vMapUv).rgb;
            vec3 cityGlow=texture2D(nightMap,vMapUv,2.25).rgb;
            // Intersect the sunlight ray with the elevated cloud shell in Earth space.
            vec3 ground=normalize(earthN);
            float h=max(0.0,dot(ground,localSun));
            // Shadow follows the middle of the stylized cloud volume.
            vec3 sampleDir=normalize(ground+localSun*(sqrt(h*h+0.010025)-h));
            vec2 shadowUv=vec2(atan(-sampleDir.z,sampleDir.x),asin(clamp(sampleDir.y,-1.0,1.0)))/vec2(6.2831853,3.14159265)+0.5;
            float cover=textureGrad(cloudCover,shadowUv,dFdx(vMapUv),dFdy(vMapUv)).b;
            float shade=orbital*cloudShadow*smoothstep(0.0,0.28,solar)*smoothstep(0.12,0.9,cover);
            float overcast=cloudShadow*smoothstep(.17,.91,texture2D(cloudCover,vMapUv).b);
            // Lift the amber light of dense cities without lifting the dark ocean.
            float built=smoothstep(.008,.063,urban.r);
            vec3 lights=urban*vec3(6.25,3.45,1.64)+sqrt(urban)*vec3(0.23,0.097,0.026);
            lights+=vec3(1.25,.53,.12)*built*sqrt(urban.r);
            lights+=vec3(2.7,1.2,.43)*max(0.,cityGlow.r-.009);
            // Opaque clouds soften the pinpoints of light from cities below.
            totalEmissiveRadiance+=(lights*(1.-.76*overcast)+cityGlow*vec3(2.,.69,.12)*(1.+overcast))*nightSide;
            #ifdef USE_SPECULARMAP
              // A broad solar reflection follows the eye over open water. Use
              // the ocean mask even when the optional depth grid is unavailable.
              float alignment=clamp(dot(reflect(-sunWorld,N),V),0.0,1.0);
              float grazing=pow(1.0-clamp(dot(N,V),0.0,1.0),4.0);
              float glitter=(0.018*pow(alignment,9.0)+0.035*pow(alignment,72.0))*(1.0+4.5*grazing);
              vec3 sunlight=mix(vec3(1.0,0.48,0.17),vec3(0.85,0.92,1.0),smoothstep(0.0,0.42,solar));
              totalEmissiveRadiance+=sunlight*glitter*specularStrength*smoothstep(0.0,0.22,solar)*(1.0-0.96*shade);
              // Keep city light separate from the blue night-side terrain
              // fill. A pale desert should not reflect daylight at midnight.
              float dark=smoothstep(.0,.48,-solar)*orbital;
              vec3 fill=mix(vec3(.14,.21,.32),vec3(.009,.025,.068),dark);
              totalEmissiveRadiance+=diffuseColor.rgb*fill*nightSide*(1.0-specularStrength);
              vec4 topo=texture2D(depthGrid,vMapUv);
              float depth=topo.r;
              // Sample in the geographic tangent frame. Keep a faint
              // northwest fill on the night side so trenches remain legible.
              vec3 east=vec3(ground.z,0.0,-ground.x)/max(length(ground.xz),0.0001);
              vec3 north=cross(ground,east);
              vec2 sunSlope=vec2(dot(localSun,east),dot(localSun,north));
              vec3 terrain=(topo.gba-128.0/255.0)*step(2.0,float(textureSize(depthGrid,0).x));
              vec2 slope=terrain.xy*3.4;
              vec3 normalSlope=normalize(vec3(-slope,1.0));
              vec2 key=mix(vec2(-.68,.56),sunSlope,smoothstep(-.16,.25,solar));
              float shadeRelief=dot(normalSlope.xy,key)+.48*(normalSlope.z-1.0);
              float ridges=clamp(shadeRelief+terrain.z*1.05,-.72,.95);
              float water=specularStrength*smoothstep(0.0,0.012,depth);
              float shelf=1.0-smoothstep(0.02,0.48,depth);
              // A coarser mip gives the regional depth along the same ray.
              // Limit the contrast near coasts to avoid a false shelf on land.
              float region=texture2D(depthGrid,vMapUv,2.5).r;
              float prominence=clamp((region-depth)*5.5,-.56,.54)*smoothstep(.1,.31,min(depth,region));
              vec3 basin=mix(vec3(.002,.046,.101),vec3(.00065,.007,.023),smoothstep(.18,.58,depth));
              vec3 sea=mix(basin,vec3(.003,.105,.15),shelf*shelf);
              sea*=clamp(1.+ridges*1.7+prominence,.13,2.55);
              // Trace relief from the same ETOPO sample, under all light
              // directions. A narrow blue fill picks up submerged ridges.
              sea+=vec3(.001,.028,.061)*max(0.,ridges+.35*prominence);
              diffuseColor.rgb=mix(diffuseColor.rgb,sea,water*.965);
              diffuseColor.rgb*=1.0+.88*ridges*(1.0-specularStrength);
              diffuseColor.rgb*=mix(vec3(1.),vec3(.075,.15,.36),dark*(1.-specularStrength));
              totalEmissiveRadiance+=sea*(.12+.25*nightSide)*water;
              totalEmissiveRadiance+=vec3(.008,.019,.019)*max(0.0,ridges)*nightSide*(1.0-specularStrength);
              specularStrength*=0.35*(1.0-0.95*shade);
            #endif
            diffuseColor.rgb*=1.0-0.52*shade;
            totalEmissiveRadiance+=vec3(0.01,0.008,0.006)*exp(-abs(solar)*11.0);
          #endif
        `);
    };
    this.cinematicMaterial=this.surfaceMaterial;this.scientificMaterial=new THREE.MeshBasicMaterial({map,transparent:true,toneMapped:false});
    this.surface=new THREE.Mesh(new THREE.SphereGeometry(1,192,128),this.surfaceMaterial);this.scene.add(this.surface);
    this.clouds=new THREE.Mesh(new THREE.SphereGeometry(1.008,160,96),new THREE.ShaderMaterial({
      uniforms:{cloudMap:{value:cloudMap},cityMap:{value:this.night},sun:this.worldSun},
      vertexShader:`
        varying vec2 tex;
        varying vec3 n,eye,east;
        varying float orbital;
        void main(){
          tex=uv;
          n=normalize(mat3(modelMatrix)*normal);
          float longitude=(uv.x-.5)*6.2831853;
          east=normalize(mat3(modelMatrix)*vec3(-sin(longitude),0.,-cos(longitude)));
          eye=cameraPosition-(modelMatrix*vec4(position,1.0)).xyz;
          orbital=smoothstep(1.28,2.12,length(modelViewMatrix[3].xyz)/length(modelViewMatrix[0].xyz));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }`,
      fragmentShader:`
        uniform sampler2D cloudMap,cityMap;
        uniform vec3 sun;
        varying vec2 tex;
        varying vec3 n,eye,east;
        varying float orbital;
        void main(){
          vec3 N=normalize(n),V=normalize(eye),E=normalize(east),B=cross(N,E);
          float solar=dot(N,sun);
          float cosine=max(0.0,dot(N,V)),limb=1.0-cosine;
          vec2 metric=vec2(1.0/max(.16,sin(tex.y*3.14159265)),2.0)/6.2831853;
          vec2 toward=vec2(dot(E,sun),dot(B,sun))*metric;
          vec2 into=-vec2(dot(E,V),dot(B,V))*metric;
          // Intersect three progressively deeper radii along the camera ray.
          // Bright areas of the static composite reach the upper layers.
          // The tangent ray misses lower layers at the very edge of Earth.
          vec3 delta=vec3(.004,.008,.012);
          vec3 disc=cosine*cosine-delta;
          vec3 travel=delta/max(vec3(.001),cosine+sqrt(max(disc,vec3(0.))));
          vec3 hit=smoothstep(vec3(0.),vec3(.002),disc);
          vec2 dx=dFdx(tex)*.78,dy=dFdy(tex)*.78;
          float top=textureGrad(cloudMap,tex,dx,dy).b;
          vec2 mid=tex+into*travel.y;
          float high=textureGrad(cloudMap,tex+into*travel.x,dx,dy).b;
          float body=textureGrad(cloudMap,mid,dx,dy).b;
          float base=textureGrad(cloudMap,tex+into*travel.z,dx,dy).b;
          float crown=smoothstep(.36,.98,top)*.36;
          vec3 layers=vec3(smoothstep(.19,.90,high),smoothstep(.055,.86,body),smoothstep(.045,.76,base))*hit;
          float density=crown+dot(layers,vec3(.52,.82,.39));
          float nearby=textureGrad(cloudMap,mid+toward*.005,dx,dy).b;
          float farCover=textureGrad(cloudMap,mid+toward*.016,dx*1.8,dy*1.8).b;
          float relief=clamp(mix(body,high,.35)-mix(nearby,farCover,.38),-.65,.65);
          // Each height sees a different horizon. The sun can still reach
          // the crown when Earth's shadow already covers the cloud base.
          vec3 horizon=sqrt(delta.zyx);
          vec3 lit=smoothstep(vec3(-.045),vec3(.055),solar+horizon);
          vec3 weight=vec3(crown,0.,0.)+layers*vec3(.52,.82,.39);
          float visibleSun=dot(lit,weight)/max(.001,density);
          float day=smoothstep(-0.14,0.55,solar)*visibleSun;
          float twilight=exp(-abs(solar+.055)*11.0)*visibleSun;
          float silver=clamp((high-nearby)*2.1,0.,1.)*visibleSun;
          float shadow=exp(-max(0.,nearby-.42*high)*1.35/(.55+max(0.,solar)));
          // Forward scattering brightens the sun-facing edges of cloud banks.
          float forward=pow(clamp(.5-.5*dot(V,sun),0.,1.),4.);
          float backlit=forward*smoothstep(-.16,.16,solar)*smoothstep(.0,.22,relief);
          vec3 color=mix(vec3(.14,.28,.51),vec3(.8,.91,1.),day);
          color+=vec3(.63,.285,.095)*twilight+mix(vec3(1.,.54,.25),vec3(.73,.88,1.),day)*backlit;
          color*=.69+.16*density+.6*crown+relief*(.24+.58*day+.68*twilight);
          color*=mix(vec3(.60,.73,.91),vec3(1.),shadow);
          color+=vec3(.35,.39,.45)*silver*(.35+day);
          // A blurred footprint of the night composite illuminates the
          // underside at the lower ray intersection, even on a tilted view.
          vec2 lower=tex+into*travel.z;
          float city=textureGrad(cityMap,lower,dx*5.,dy*5.).r;
          float glow=smoothstep(.003,.17,city)*(1.-smoothstep(-.24,.06,solar));
          color+=vec3(.88,.365,.069)*glow*layers.z*(1.-.62*layers.x);
          float alpha=1.-exp(-density*(.61+.66*day+.9*limb*limb+.36*backlit));
          gl_FragColor=vec4(color,alpha*orbital);
        }`,transparent:true,depthWrite:false
    }));
    this.scene.add(this.clouds);
    this.interior=new THREE.Group();this.scene.add(this.interior);for(const [radius,color,opacity] of [[.89,0x782c38,.05],[.96,0x1c405d,.042],[.99,0x426899,.04]]){const m=new THREE.Mesh(new THREE.SphereGeometry(radius,32,20),new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false}));this.interior.add(m);}this.interior.visible=false;
    // Compute the limb from the camera ray so its glow tapers away from the surface.
    const skyVertex=`
      varying vec3 viewPoint;
      varying vec3 viewCenter;
      varying vec3 skySun,localRay,localPoint;
      varying float globeRadius;
      uniform vec3 sunDirection;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.0);
        viewPoint=p.xyz;
        localPoint=position;
        viewCenter=modelViewMatrix[3].xyz;
        globeRadius=length(modelViewMatrix[0].xyz);
        localRay=vec3(dot(p.xyz,modelViewMatrix[0].xyz),dot(p.xyz,modelViewMatrix[1].xyz),dot(p.xyz,modelViewMatrix[2].xyz));
        skySun=normalize(mat3(modelViewMatrix)*sunDirection);
        gl_Position=projectionMatrix*p;
      }`;
    const skyHeader=`
      varying vec3 viewPoint;
      varying vec3 viewCenter;
      varying vec3 skySun,localRay,localPoint;
      varying float globeRadius;
      // Both shells use the same solar angle at the tangent point. The
      // outer shell's front face would otherwise shift sunrise toward the eye.
      vec3 rayOffset(){
        vec3 ray=normalize(viewPoint);
        return (dot(viewCenter,ray)*ray-viewCenter)/globeRadius;
      }
      // Across the horizon, blue upper air remains sunlit after the
      // tangent point below it has entered Earth's shadow.
      vec3 scattering(float solar,float edge,float altitude){
        float horizon=sqrt(max(0.,altitude*(2.+altitude)))/(1.+altitude);
        float upper=smoothstep(-.09,.055,solar+horizon);
        float belt=exp(-abs(solar+horizon*.78+.014)*25.);
        float day=smoothstep(-0.24,0.43,solar);
        float dusk=exp(-abs(solar)*9.0);
        vec3 air=mix(vec3(0.075,0.26,0.69),vec3(0.19,0.61,1.0),day);
        air+=edge*mix(vec3(0.34,0.52,0.55),vec3(0.69,0.49,0.29),day);
        float arc=pow(clamp(solar,0.0,1.0),18.0);
        float sunset=exp(-abs(solar+0.035)*31.0);
        air+=vec3(0.48,0.63,0.85)*arc*(0.18+edge);
        air+=vec3(0.95,0.38,0.05)*dusk*(0.25+edge);
        air+=vec3(.04,.21,.47)*upper*(1.-day)+vec3(1.,.39,.16)*sunset*(.4+edge);
        return air*mix(vec3(.46,.60,.86),vec3(1.),upper)+belt*vec3(.86,.25,.044);
      }
    `;
    const skyUniforms={sunDirection:this.localSun,cloudMap:{value:cloudMap},cloudShadow:this.cloudShadow};
    const atmosphereMaterial=new THREE.ShaderMaterial({
      uniforms:skyUniforms,vertexShader:skyVertex,fragmentShader:skyHeader+`
        void main(){
          vec3 offset=rayOffset();
          float r=clamp(length(offset),0.0,1.0);
          vec3 normalAtGround=offset-normalize(viewPoint)*sqrt(max(0.0,1.0-r*r));
          float solar=dot(normalAtGround,skySun);
          float rim=0.23*pow(r,5.0)+0.40*pow(r,18.0)+0.37*pow(r,68.0);
          vec3 haze=scattering(solar,pow(r,115.0),0.);
          // Keep the silhouette blue under the sunlit cloud deck.
          haze*=mix(vec3(1.),vec3(.56,.78,1.),smoothstep(.12,.56,solar));
          gl_FragColor=vec4(haze,rim*mix(0.42,0.73,smoothstep(-0.35,0.32,solar)));
        }`,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
    });
    this.atmosphere=new THREE.Mesh(new THREE.SphereGeometry(1.002,128,80),atmosphereMaterial);
    const haloMaterial=new THREE.ShaderMaterial({
      uniforms:skyUniforms,vertexShader:skyVertex,fragmentShader:skyHeader+`
        uniform vec3 sunDirection;
        uniform sampler2D cloudMap;
        uniform float cloudShadow;
        // Project the same clouds used by the surface onto the grazing
        // sunlight path. Explicit mip levels avoid a seam at 180 degrees.
        float cloudAt(vec3 p,float mip){
          p=normalize(p);
          vec2 uv=vec2(atan(-p.z,p.x),asin(clamp(p.y,-1.,1.)))/vec2(6.2831853,3.14159265)+.5;
          return smoothstep(.08,.74,textureLod(cloudMap,uv,mip).b);
        }
        void main(){
          vec3 offset=rayOffset();
          float altitude=length(offset)-1.0;
          if(altitude<0.0)discard;
          float solar=dot(normalize(offset),skySun);
          float density=(0.53*exp(-altitude*132.0)+0.47*exp(-altitude*30.0))*(1.0-smoothstep(0.05,0.115,altitude));
          vec3 air=scattering(solar,exp(-altitude*146.0),altitude);
          // The thin sunrise crescent follows the solar terminator, including
          // UTC mode. Haze shifts toward blue with height above the limb.
          float dawn=exp(-abs(solar+.022)*27.-altitude*51.);
          air=mix(air,air*vec3(.24,.7,1.28),smoothstep(.004,.044,altitude));
          air+=vec3(1.,.44,.06)*dawn;
          // A broad arc of warm backlight at each end of the day/night
          // boundary. Use the unshifted solar angle for the tangent ray.
          float gold=exp(-abs(solar+.022)*14.-altitude*24.);
          float shafts=1.;
          if(cloudShadow>0.&&altitude<.082){
            vec3 ray=normalize(localRay);
            vec3 tangent=localPoint-ray*dot(localPoint,ray);
            float mip=max(0.,log2(float(textureSize(cloudMap,0).x)/2304.));
            float fade=1.-smoothstep(.05,.082,altitude);
            float bank=cloudAt(tangent,mip)*fade;
            float veil=cloudAt(tangent,mip+2.)*fade;
            shafts=clamp(1.+1.2*veil-1.75*bank,.14,1.85);
            float edge=exp(-altitude*85.);
            float light=smoothstep(-.22,.14,solar);
            air*=1.-edge*(.27*bank+.14*veil);
            air+=vec3(.33,.71,1.)*light*(bank*.58+veil*.55)*exp(-altitude*39.);
            // Behind the terminator the sun ray can strike a cloud before
            // reaching the top of the atmosphere. Fade across the tangent.
            float h=dot(tangent,sunDirection);
            float disc=h*h+1.010025-dot(tangent,tangent);
            if(h<0.&&disc>0.&&altitude>.005){
              vec3 p=tangent+sunDirection*(-h-sqrt(disc));
              float beam=smoothstep(.005,.014,altitude)*(1.-smoothstep(.045,.082,altitude));
              beam*=smoothstep(0.,.003,disc)*(1.-smoothstep(.012,.06,disc));
              float transmission=1.-cloudAt(p,mip+1.);
              air+=vec3(1.,.49,.16)*beam*(1.9*transmission-.65);
            }
          }
          float strength=density*mix(.48,.95,smoothstep(-.35,.32,solar));
          float sunset=gold*(.28+.48*shafts)*(1.-smoothstep(.05,.108,altitude));
          float opacity=min(1.,strength+sunset);
          gl_FragColor=vec4((air*strength+vec3(1.,.55,.19)*sunset)/max(.001,opacity),opacity);
        }`,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
    });
    this.halo=new THREE.Mesh(new THREE.SphereGeometry(1.115,128,80),haloMaterial);
    this.scene.add(this.atmosphere,this.halo);
    // Render the solar disc at infinity, before the surface and observation
    // layers. Each fragment tests its own ray against Earth and the limb.
    const sunDisc=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms:skyUniforms,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
      vertexShader:`
        uniform vec3 sunDirection;
        varying vec3 ray,sunView,center;
        void main(){
          sunView=normalize(mat3(modelViewMatrix)*sunDirection);
          center=modelViewMatrix[3].xyz/length(modelViewMatrix[0].xyz);
          ray=sunView+vec3(position.xy*.175,0.);
          if(sunView.z>-.6){gl_Position=vec4(2.,2.,2.,1.);return;}
          gl_Position=projectionMatrix*vec4(ray,1.);
        }`,
      fragmentShader:`
        varying vec3 ray,sunView,center;
        void main(){
          vec3 view=normalize(ray);
          float distanceToSun=length(view-sunView);
          float height=length(cross(center,view))-1.;
          float aa=max(.0001,fwidth(distanceToSun));
          if(height<0.||distanceToSun>.155)discard;
          float clearance=length(cross(center,sunView))-1.;
          float radius=.0047;
          float penumbra=radius*length(center);
          float exposed=smoothstep(-penumbra,penumbra,clearance);
          float disc=1.-smoothstep(radius-aa,radius+aa,distanceToSun);
          float d=distanceToSun/radius;
          float bloom=exposed*(1.25*exp(-d*.56)+.62*exp(-d*.127));
          float streak=exp(-abs(view.y-sunView.y)*660.-d*.11)*.51*exposed;
          float veil=exp(-max(0.,clearance)*27.);
          vec3 tint=mix(vec3(.76,.87,1.),vec3(1.,.52,.16),veil);
          vec3 color=vec3(1.,.98,.86)*disc+tint*(bloom+streak);
          color*=1.-vec3(.06,.36,.68)*exp(-height*115.);
          float alpha=min(1.,disc+bloom+streak);
          gl_FragColor=vec4(color/max(alpha,.001),alpha*(1.-smoothstep(.092,.155,distanceToSun)));
        }`
    }));
    sunDisc.renderOrder=-.5;sunDisc.frustumCulled=false;sunDisc.raycast=()=>{};
    this.sunDisc=sunDisc;this.scene.add(sunDisc);
    const stars=[],colors=[];
    let seed=71;
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    // A diffuse belt and isolated foreground stars share one draw call.
    for(let i=0;i<46000;i++){
      const belt=i>=18000;
      const latitude=belt?(rand()+rand()+rand()-1.5)*.19:Math.asin(rand()*2-1);
      const angle=rand()*2*Math.PI,distance=24+rand()*18;
      const x=Math.cos(latitude)*Math.cos(angle),y=Math.sin(latitude),z=Math.cos(latitude)*Math.sin(angle);
      stars.push(distance*x,distance*y,distance*z);
      const brightness=belt?.055+.48*rand()**4:.12+.88*rand()**5;
      const warm=rand()<.12;
      colors.push(brightness*(warm?1:.67),brightness*.85,brightness*(warm?.59:1));
    }
    const sg=new THREE.BufferGeometry();
    sg.setAttribute('position',new THREE.Float32BufferAttribute(stars,3));
    sg.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    this.stars=new THREE.Points(sg,new THREE.ShaderMaterial({
      vertexShader:`
        attribute vec3 color;
        varying vec3 light;
        uniform float density;
        void main(){
          light=color;
          vec4 p=modelViewMatrix*vec4(position,1.0);
          float power=max(color.r,color.b);
          gl_PointSize=clamp(33.0/-p.z,0.65,1.35)*density*(3.6+6.5*power*power);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 light;
        void main(){
          vec2 delta=gl_PointCoord-0.5;
          float d=dot(delta,delta);
          gl_FragColor=vec4(light,0.93*exp(-d*73.0)+0.17*exp(-d*14.0));
        }`,
      uniforms:{density:{value:1}},transparent:true,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    this.stars.onBeforeRender=renderer=>{this.stars.material.uniforms.density.value=this.capturing?1:renderer.getPixelRatio();};
    this.stars.renderOrder=-1;
    this.stars.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(.28,.88,-.38).normalize());
    const sky=new THREE.Mesh(new THREE.SphereGeometry(45,64,32),new THREE.ShaderMaterial({
      uniforms:{belt:{value:starClouds(rand)}},side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`
        varying vec2 skyUV;
        void main(){
          skyUV=vec2(uv.x,(uv.y-0.5)*4.0+0.5);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }`,
      fragmentShader:`
        varying vec2 skyUV;
        uniform sampler2D belt;
        void main(){gl_FragColor=texture2D(belt,skyUV);}`
    }));
    sky.renderOrder=-2;
    this.stars.add(sky);
    this.scene.add(this.stars);
    this.grid=globeGrid();
    this.scene.add(this.grid);
    this.plates=new THREE.Group();this.eventGroup=new THREE.Group();this.forecastGroup=new THREE.Group();this.pathGroup=new THREE.Group();this.selectionGroup=new THREE.Group();this.scene.add(this.plates,this.eventGroup,this.forecastGroup,this.pathGroup,this.selectionGroup);this.glow=glowTexture();this.disc=markerTexture();this.loadPlates();
    // One packed uniform per possible target under the engine's 40-watch limit.
    const fieldCapacity=40;
    this.fieldMode='waves';
    this.pathNetwork=true;
    this.fieldDrafts=[];
    this.field=new THREE.Mesh(new THREE.SphereGeometry(1.011,128,96),new THREE.ShaderMaterial({
      defines:{FIELD_CAPACITY:fieldCapacity},
      uniforms:{
        targets:{value:Array.from({length:fieldCapacity},()=>new THREE.Vector4(0,0,0,0))},
        previousTargets:{value:Array.from({length:fieldCapacity},()=>new THREE.Vector4())},
        previousCount:{value:-1},
        targetCount:{value:0}, sigma:{value:fieldSigma}, contours:{value:false},contextOpacity:{value:1},
        waves:{value:false},shimmer:{value:false},phase:{value:0}
      },
      vertexShader:'varying vec3 n;void main(){n=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:`
        uniform vec4 targets[FIELD_CAPACITY];
        uniform vec4 previousTargets[FIELD_CAPACITY];
        uniform int previousCount;
        uniform int targetCount;
        uniform float sigma;
        uniform float contextOpacity;
        uniform bool contours,waves;
        uniform float phase;
        uniform bool shimmer;
        varying vec3 n;
        void main(){
          vec3 direction=normalize(n);
          float field=0.0;
          for(int i=0;i<FIELD_CAPACITY;i++){
            if(i>=targetCount)break;
            field+=targets[i].w*exp((min(1.0,dot(direction,targets[i].xyz))-1.0)/sigma);
          }
          float intensity=clamp(field,0.0,1.0);
          if(previousCount>=0){
            float earlier=0.;
            for(int i=0;i<FIELD_CAPACITY;i++){
              if(i>=previousCount)break;
              earlier+=previousTargets[i].w*exp((min(1.,dot(direction,previousTargets[i].xyz))-1.)/sigma);
            }
            float delta=intensity-clamp(earlier,0.,1.);
            float amount=abs(delta);
            float width=clamp(fwidth(amount),.0002,.045);
            float distanceToLine=min(abs(amount-.25),min(abs(amount-.50),abs(amount-.75)));
            float line=1.-smoothstep(width*.25,width*1.4,distanceToLine);
            vec3 tint=delta>0.?vec3(1.,.32,.095):vec3(.08,.8,1.);
            float body=sqrt(amount)*smoothstep(.001,.018,amount);
            // Reflect light along contours without moving the measured sample coordinates or levels.
            float light=0.;
            if(shimmer){
              float reflection=.5+.5*cos(dot(direction,vec3(29.,-37.,21.))+phase);
              light=reflection*reflection;
              light*=light*light;
            }
            float halo=1.-smoothstep(width,min(.20,6.*width),distanceToLine);
            vec3 bands=mix(tint,vec3(1.),(.52+.33*light)*line+.15*light*halo);
            gl_FragColor=vec4(bands,max(.68*body+.18*halo,.94*line)*contextOpacity);
            return;
          }
          vec3 color=mix(vec3(0.03,0.32,0.4),vec3(1.0,0.32,0.08),smoothstep(0.1,1.0,intensity));
          float opacity=intensity*0.28;
          if(waves){
            // Fixed nodes in scalar space. Only the antinode brightness changes.
            float gradient=max(fwidth(intensity),.0001);
            float bands=sin(12.5663706*intensity);
            float light=bands*bands*(.6+.4*cos(phase)*sign(bands));
            light*=1.0-smoothstep(.05,.19,gradient);
            float ridge=abs(fract(intensity*4.0+.5)-.5)*.25;
            float line=(1.-smoothstep(0.,gradient*1.4,ridge))*smoothstep(.10,.20,intensity);
            line*=1.-smoothstep(.90,.99,intensity);
            color=mix(vec3(.015,.67,.95),vec3(1.,.38,.09),smoothstep(.15,.9,intensity));
            // Keep the field distinct from amber watch perimeters. Soften
            // the broad wash at saturation, where several targets coincide.
            color=mix(color,vec3(.71,.94,1.),line*.72);
            opacity=.19*intensity+.23*light+.41*line;
          }else if(contours){
            float distanceToLevel=min(abs(field-0.25),min(abs(field-0.5),abs(field-0.75)));
            float width=clamp(fwidth(field),0.001,0.06);
            float line=1.0-smoothstep(width*0.35,width*1.35,distanceToLevel);
            color=mix(color,vec3(1.0,0.87,0.60),line);
            opacity=max(opacity,line*0.85);
          }
          gl_FragColor=vec4(color,opacity*contextOpacity);
        }`,
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
    }));
    this.scene.add(this.field);
    this.coordinates=document.querySelector('#coordinates');this.labels=document.createElement('div');this.labels.className='plate-labels';container.appendChild(this.labels);this.labelPoints=[['EURASIAN PLATE',46,106],['PACIFIC PLATE',9,-166],['AUSTRALIAN PLATE',-28,129],['PHILIPPINE SEA PLATE',21,132],['NORTH AMERICAN PLATE',52,-118],['NAZCA PLATE',-25,-98],['AFRICAN PLATE',8,21],['SOUTH AMERICAN PLATE',-10,-52]].map(([name,lat,lon])=>{const el=document.createElement('span');el.textContent=name;this.labels.appendChild(el);return {el,lat,lon,p:position({lat,lon},1.014)};});
    this.raycaster=new THREE.Raycaster();this.raycaster.params.Points.threshold=.016;
    const canvas=this.renderer.domElement;
    let start;
    canvas.addEventListener('pointerdown',e=>{
      start=e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
      this.targetCamera=null;
    });
    const cancelPick=()=>{start=null;};
    canvas.addEventListener('pointercancel',cancelPick);
    canvas.addEventListener('pointermove',e=>{
      if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>6)cancelPick();
    });
    this.cancelGlobePick=cancelPick;
    canvas.addEventListener('pointerup',e=>{
      const down=start;cancelPick();
      if(this.spatialView?.active||!down||down.id!==e.pointerId||Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)return;
      const rect=container.getBoundingClientRect();
      const pointer=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
      this.raycaster.setFromCamera(pointer,this.camera);
      const pickSurface=this.onSurfacePick??(this.geology?.preview?.visible&&this.geology.previewPick);
      if(pickSurface){
        const p=this.relief?.enabled?this.raycaster.intersectObject(this.surface,true)
          .find(h=>!this.geology?.section||!this.geology.planes.every(plane=>plane.distanceToPoint(h.point)<0))?.point:
          this.raycaster.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(),1),new THREE.Vector3());
        if(p)pickSurface.call(this,{lat:Math.asin(p.y/p.length())/RAD,lon:Math.atan2(-p.z,p.x)/RAD});
        return;
      }
      if(this.stressLayer?.pick(e))return;
      const hit=this.nearestEarthquake(e,rect);
      if(this.pickVolcano(e,hit?.distance))return;
      if(this.geodesy?.pick(e))return;
      const selection=hit??this.surfaceMarkers?.pickRing(e,rect);
      if(selection)this.onSelect(selection.event,selection.ids);
      else if(!this.instruments?.pick(this.raycaster)&&!this.pickPath(e,rect)&&!this.pickForecast())this.slabSurfaces?.pick(this.raycaster);
    });
    this.motionPreference.addEventListener('change',event=>this.setReducedMotion(event.matches));this.setReducedMotion(this.reduced);
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);
    this.paused=document.hidden;
    document.addEventListener('visibilitychange',()=>{
      this.paused=document.hidden;
      this.lastDraw=null;
      this.lastOrbitTick=null;
    });
    const wake=()=>{this.needsFrame=true;};
    this.controls.addEventListener('change',()=>{
      this.cameraChanged=true;
      if(this.twilight)this.alignTwilight();
      wake();
    });
    for(const event of ['click','input','change','keydown','toggle','close'])document.addEventListener(event,wake,true);
    this.renderer.domElement.addEventListener('webglcontextrestored',wake);
    this.resize();this.renderer.setAnimationLoop((time,frame)=>this.animate(time,frame));
  }
  setReducedMotion(value){
    this.needsFrame=true;
    this.reduced=!!value;this.controls.enableDamping=!this.reduced&&!this.scientific;
    this.syncField();
    if(this.reduced){this.onExternalFocus?.();if(this.targetCamera)this.advanceCamera();this.controls.autoRotate=false;}
    const orbit=document.querySelector('#orbit-toggle');if(orbit){orbit.disabled=this.reduced||this.scientific;orbit.classList.toggle('active',this.controls.autoRotate);orbit.setAttribute('aria-pressed',String(this.controls.autoRotate));}
  }
  navigateKeyboard(event){
    if(event.altKey||event.ctrlKey||event.metaKey||this.spatialView?.active||!this.controls.enabled)return;
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','_','Home'].includes(event.key))return;
    event.preventDefault();this.surfaceMarkers?.inspector?.close();this.onExternalFocus?.();this.targetCamera=null;this.cameraMove=null;this.controls.autoRotate=false;
    const orbit=document.querySelector('#orbit-toggle');orbit?.classList.remove('active');orbit?.setAttribute('aria-pressed','false');
    const r=this.camera.position.length(),p=this.camera.position.clone().normalize(),step=event.shiftKey?15:5;
    let lat=Math.asin(p.y)/RAD,lon=Math.atan2(-p.z,p.x)/RAD,distance=r;
    if(event.key==='ArrowLeft')lon-=step;if(event.key==='ArrowRight')lon+=step;
    if(event.key==='ArrowUp')lat+=step;if(event.key==='ArrowDown')lat-=step;
    if(event.key==='+'||event.key==='=')distance=r/1.12;if(event.key==='-'||event.key==='_')distance=r*1.12;
    if(event.key==='Home'){({lat,lon}=homeView);distance=this.baseDistance;this.resetDepthFrame();}
    this.camera.position.copy(position({lat:Math.max(-89,Math.min(89,lat)),lon},Math.max(this.controls.minDistance,Math.min(this.controls.maxDistance,distance))));this.controls.update();
  }
  resize(){
    if(this.spatialView?.active)return;
    this.needsFrame=true;
    const w=this.container.clientWidth,h=this.container.clientHeight;
    if(!w||!h)return;
    const zoom=this.baseDistance/this.camera.position.length();
    this.labelView=null;
    if(this.renderWidth!==w||this.renderHeight!==h){
      resizeDisplay(this.renderer,w,h);
      this.renderWidth=w;this.renderHeight=h;
    }
    const workspace=this.container.parentElement;
    this.mobile=w<=1024;
    const toolbar=workspace?.querySelector('.globe-toolbar');
    const legend=workspace?.querySelector('.globe-legend');
    const command=workspace?.querySelector('.command-wrap');
    const landscape=this.mobile&&w>=540&&toolbar?.offsetTop<100;
    let left=0,right=w,top=10,bottom=h;
    if(this.expanded){
      const timeline=workspace.querySelector('.timeline');
      bottom=timeline.offsetTop;
      if(this.mobile&&!landscape){top=58;bottom=toolbar.offsetTop;}
      if(landscape){left=Math.max(toolbar.offsetLeft+toolbar.offsetWidth,timeline.offsetLeft+timeline.offsetWidth);bottom=h;}
    }else if(landscape){
      const summary=workspace.querySelector('.scene-layer-summary');
      left=toolbar.offsetLeft+toolbar.offsetWidth;
      if(summary)left=Math.max(left,summary.offsetLeft+summary.offsetWidth);
      bottom=command?.offsetTop??workspace.clientHeight??h;
    }else if(this.mobile){
      top=52;
      bottom=toolbar?.offsetTop??h;
    }else if(toolbar&&legend){
      const panel=workspace.querySelector('.event-panel');
      left=panel.offsetLeft+panel.offsetWidth;
      right=toolbar.offsetLeft;
      bottom=legend.offsetTop;
    }
    if(this.mobile&&!landscape&&this.geology?.section){
      const inspector=workspace.querySelector('.scene-inspector');
      const reset=workspace.querySelector('#event-filter-reset');
      if(inspector?.offsetHeight)bottom=Math.min(bottom,inspector.offsetTop);
      if(reset?.offsetHeight)top=Math.max(top,reset.offsetTop+reset.offsetHeight);
    }
    // Fit the projected silhouette of the sphere inside the unobstructed viewport.
    const diameter=Math.max(80,Math.min(right-left,bottom-top)-26);
    this.labelBounds={left,right,top,bottom};
    const focalLength=h/(2*Math.tan(this.camera.fov*RAD/2));
    this.baseDistance=Math.hypot(1,2*focalLength/diameter);
    this.targetCamera=null;
    this.controls.maxDistance=Math.max(6,this.baseDistance*1.3);
    const distance=Number.isFinite(zoom)&&zoom>0?this.baseDistance/zoom:this.baseDistance;
    this.camera.position.normalize().multiplyScalar(THREE.MathUtils.clamp(distance,this.controls.minDistance??1.2,this.controls.maxDistance));
    this.camera.setViewOffset(w,h,(w-left-right)/2,(h-top-bottom)/2,w,h);
    if(this.flightCursor)this.flight?.frame();
    this.depthOffset=null;
    if(this.depthFrame?.receipt){
      this.depthFrame=this.depthFrame.receipt.receiptFrame();
      this.applyDepthFrame(1);
    }else if(this.depthFrame?.comparison&&this.branchView)this.branchView.fit();
    else if(this.depthFrame?.watch&&this.watchInspection?.forecast===this.depthFrame.watch){
      const view=this.watchInspection;
      if(view.probe)this.focusProbe();
      else if(view.tracing)this.traceWatch(view.forecast);
      else this.focusWatch(view.forecast,view.source);
    }else if(this.depthFrame){
      const {event,section}=this.depthFrame;
      this.depthFrame=null;
      if(this.geology?.previewFrame&&this.geology.previewOwner?.isConnected)this.geology.fitPreview();
      else if(section&&this.geology?.section&&this.geology.frame===section)this.geology.focusProfile();
      else if(this.xray&&event===this.selected)this.focusDepth(event);
    }
    this.scene?.traverse(child=>{
      const scale=child.material?.uniforms?.pixelScale;
      if(scale)scale.value=focalLength*this.renderer.getPixelRatio();
    });
  }
  async loadPlates(){
    try{
      const data=await (await fetch('/assets/plates.json')).json();
      this.addPlateTraces(data.features);
    }catch(e){console.warn('Plate data unavailable',e);}
  }
  addPlateTraces(features){
    // Only the explicit PB2002 tag qualifies. An empty Type is unclassified.
    const groups={boundary:[],subduction:[]};
    for(const {geometry,properties} of features){
      const lines=geometry.type==='MultiLineString'?geometry.coordinates:[geometry.coordinates];
      const traces=properties?.Type==='subduction'?groups.subduction:groups.boundary;
      for(const line of lines)traces.push(line.map(([lon,lat])=>position({lat,lon},1.005)));
    }
    for(const [type,traces] of Object.entries(groups)){
      if(!traces.length)continue;
      const mesh=type==='subduction'?this.ribbon(traces,0xff609f,.92):this.ribbon(traces,0x4ec4ff,.76);
      mesh.userData.plateTrace=type;
      if(this.geology?.section){
        mesh.material.clippingPlanes=this.geology.planes;
        mesh.material.clipIntersection=true;
      }
      this.plates.add(mesh);
      this.needsFrame=true;
    }
  }
  // Expand each centerline in screen space, keeping the same apparent width at
  // different zoom levels. Each trace is independent, including across ±180°.
  ribbon(traces,color,opacity,flow=null){
    const vertices=[],indices=[],tangents=[],coords=[],spans=[],tangent=new THREE.Vector3();
    for(const [index,points] of traces.entries()){
      const span=flow?.spans?.[index]??flow;
      const offset=vertices.length/3;
      for(let i=0;i<points.length;i++){
        tangent.subVectors(points[Math.min(i+1,points.length-1)],points[Math.max(i-1,0)]).normalize();
        for(const side of [-1,1]){
          vertices.push(...points[i].toArray());
          tangents.push(...tangent.toArray());
          coords.push(side,span?THREE.MathUtils.lerp(span.from,span.to,i/(points.length-1)):0);
          if(flow?.spans)spans.push(span.from,span.to);
        }
      }
      // Indices stay local to the current trace. No line between plate features.
      for(let i=offset;i+3<vertices.length/3;i+=2)indices.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('along',new THREE.Float32BufferAttribute(tangents,3));
    if(spans.length)geometry.setAttribute('span',new THREE.Float32BufferAttribute(spans,2));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
    geometry.setIndex(indices);
    const uniforms={
      viewport:{value:new THREE.Vector4()},tint:{value:new THREE.Color(color)},alpha:{value:opacity},
      width:{value:1},cinematic:{value:false},plate:{value:false},clock:{value:-1},converge:{value:!!flow?.converge},reveal:{value:1},
      network:{value:false},travel:{value:-1},leg:{value:new THREE.Vector2(flow?.from??0,flow?.to??1)}
    };
    const material=new THREE.ShaderMaterial({
      defines:spans.length?{CORRIDOR:1}:!flow?{STATIC_TRACE:1}:{},
      uniforms,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,clipping:true,
      vertexShader:`
        #include <clipping_planes_pars_vertex>
        uniform vec4 viewport;
        uniform float width;
        attribute vec3 along;
        #ifdef CORRIDOR
          attribute vec2 span;
          varying vec2 leg;
        #endif
        varying vec2 coord;
        void main(){
          coord=uv;
          #ifdef CORRIDOR
            leg=span;
          #endif
          vec4 mvPosition=modelViewMatrix*vec4(position,1.0);
          vec4 p=projectionMatrix*mvPosition;
          vec4 d=projectionMatrix*modelViewMatrix*vec4(along,0.0);
          vec2 axis=(d.xy*p.w-p.xy*d.w)*viewport.zw;
          vec2 normal=vec2(-axis.y,axis.x)/max(length(axis),0.00001);
          p.xy+=normal*uv.x*width*2.0*p.w/viewport.zw;
          gl_Position=p;
          #include <clipping_planes_vertex>
        }`,
      fragmentShader:`
        #include <clipping_planes_pars_fragment>
        uniform vec3 tint;
        uniform float alpha,clock,reveal,width,travel;
        uniform bool cinematic,converge,network,plate;
        #ifdef CORRIDOR
          varying vec2 leg;
        #else
          uniform vec2 leg;
        #endif
        varying vec2 coord;
        // Put a chevron in each oriented span. The UV derivative converts
        // angular distance along a perspective-projected arc to pixels.
        float arrow(float start,float end,float pixels,float side,float aa){
          float lengthPx=abs(end-start)*pixels;
          float x=(coord.y-mix(start,end,0.54))*sign(end-start)*pixels;
          float edge=abs(x+side*0.95-0.30);
          return (1.0-smoothstep(0.12,0.12+aa,edge))*(1.0-smoothstep(0.67,0.67+aa,side))*smoothstep(3.6,6.8,lengthPx);
        }
        void main(){
          #include <clipping_planes_fragment>
          float r=abs(coord.x);
          float edge=max(fwidth(coord.x)*0.55,0.01);
          float core=1.0-smoothstep(0.145-edge,0.145+edge,r);
          float pulse=0.0;
          float progress=converge?1.0-abs(2.0*coord.y-1.0):coord.y;
          float chevron=0.0,node=0.0;
          if(network){
            float pixels=1.0/max(0.000001,width*length(vec2(dFdx(coord.y),dFdy(coord.y))));
            if(converge){
              chevron=max(arrow(leg.x,min(leg.y,0.5),pixels,r,edge)*step(leg.x,0.5),
                          arrow(leg.y,max(leg.x,0.5),pixels,r,edge)*step(0.5,leg.y));
            }else chevron=arrow(leg.x,leg.y,pixels,r,edge);
            float nearest=min(coord.y-leg.x,leg.y-coord.y);
            float diamond=abs(nearest)*pixels+r;
            node=(1.0-smoothstep(0.48,0.48+edge,diamond))*smoothstep(2.0,4.0,(leg.y-leg.x)*pixels);
          }
          if(reveal<1.0){
            if(progress>reveal)discard;
            pulse=exp(-abs(progress-reveal)*18.0);
          }else if(clock>=0.0){
            float phase=travel>=0.?progress-travel:fract(progress-clock+0.5)-0.5;
            pulse=exp(-abs(phase)*(phase<0.0?10.0:62.0));
          }
          float glow=cinematic?pow(1.0-min(r,1.0),2.5)*(0.27+0.65*pulse):0.0;
          if(network)glow+=0.27*exp(-3.2*r*r)*(0.45+pulse);
          #ifdef CORRIDOR
            // Keep the filament legible over bright cloud and dark ocean.
            core=1.0-smoothstep(0.14-edge,0.14+edge,r);
            float head=smoothstep(0.69,1.0,pulse)*exp(-6.0*r*r);
            glow=exp(-4.5*r*r)*(0.26+0.7*pulse)+head;
            node*=0.72;
          #endif
          float glyph=max(chevron,node);
          vec3 light=mix(tint,vec3(1.0),max(pulse*0.88*core,glyph*0.65));
          #ifdef STATIC_TRACE
            // Stationary optical edges keep reference lines distinct from
            // moving pressure paths. Only plate meshes opt into this pass.
            if(cinematic&&plate){
              float hot=1.-smoothstep(.04,.085+edge,r);
              core=1.-smoothstep(.12,.19+edge,r);
              float skirt=exp(-5.4*r*r);
              float trench=1.-smoothstep(.24,.34+edge,r);
              glow=.38*skirt+.29*trench;
              light=mix(tint*.72,vec3(.001,.006,.022),trench*(1.-core));
              light=mix(light,mix(tint*1.4,vec3(1.),.37*hot),core);
            }
          #endif
          #ifdef CORRIDOR
            light=mix(vec3(0.0,0.08,0.42),light,clamp(core+glyph+pulse*0.6,0.0,1.0));
            light=mix(light,vec3(0.86,1.0,1.0),head);
          #endif
          if(travel>=0.&&cinematic){
            float past=1.-smoothstep(travel,travel+.004,coord.y);
            light=mix(vec3(.055,.44,.92),light,.38+.62*past);
            glow+=past*.25*exp(-3.*r*r);
          }
          gl_FragColor=vec4(light,alpha*min(1.0,core+glow+glyph));
          #include <colorspace_fragment>
        }`
    });
    const mesh=new THREE.Mesh(geometry,material);
    mesh.userData.animatedPath=!!flow;
    mesh.onBeforeRender=renderer=>{
      renderer.getCurrentViewport(uniforms.viewport.value);
      uniforms.cinematic.value=!this.scientific;
      uniforms.plate.value=!!mesh.userData.plateTrace&&!this.capturing;
      uniforms.network.value=!!flow&&!flow.flight&&!flow.ruler&&this.pathNetwork!==false&&!this.scientific;
      const highlight=mesh.userData.sourceHighlight||mesh.userData.inspection||this.previewing(mesh.userData.watch);
      const compact=flow&&!highlight&&!this.capturing&&!this.xray&&!this.spatialView?.active?this.orbitalScale??1:1;
      const traceWidth=uniforms.plate.value?(mesh.userData.plateTrace==='subduction'?6.8:5.1):4.2;
      const size=(uniforms.network.value?(highlight?9.5:spans.length?7.8:6.8):highlight?8.5:flow?5.0:traceWidth)*compact;
      uniforms.width.value=(this.scientific?3.8:size)*(this.capturing?1:renderer.getPixelRatio());
      uniforms.clock.value=flow&&!flow.ruler&&!this.scientific&&!this.reduced?
        (flow.flight?uniforms.travel.value:((this.flowClock??0)+(flow.offset??0))%1):-1;
      if(flow?.ruler){
        // A single sweep reveals the measured length. Never run route arrows
        // or moving pressure pulses along a distance measurement.
        const age=performance.now()-flow.start;
        uniforms.reveal.value=this.scientific||this.reduced||this.capturing?1:THREE.MathUtils.smootherstep(age,0,720);
        if(uniforms.reveal.value<1)this.needsFrame=true;
      }
      if(mesh.userData.watch)uniforms.alpha.value=opacity*this.watchOpacity(mesh.userData.watch);
      if(mesh.userData.inspection&&this.watchInspection?.probe&&this.forecastGroup.visible&&!this.scientific&&mesh.userData.watch)
        uniforms.alpha.value*=.26;
    };
    return mesh;
  }
  clear(group,{retainLens=false}={}){
    if(group===this.selectionGroup){
      this.geology?.clearPreview?.();
      if(!retainLens)this.resetDepthFrame();
      this.deepFocus=null;this.probeFraction=1;
      delete group.userData.reviewEvent;this.resolvedWatch=null;
    }
    for(const child of [...group.children]){
      group.remove(child);
      child.traverse(part=>{
        part.geometry?.dispose();
        if(part.material&&!part.userData.sharedMaterial){
          for(const material of Array.isArray(part.material)?part.material:[part.material])material.dispose();
        }
      });
    }
  }
  setEvents(events,asOf,replayMode=null,frameMs=2000){
    if(this.spatialLayer?.active&&Math.abs(asOf-this.spatialLayer.report.fit.options.end)>1)this.spatialLayer.clear();
    this.clearGlobePreview?.();
    const previous=this.asOf;
    this.events=events;this.asOf=asOf;this.clear(this.eventGroup);
    this.updateDestinations?.();
    const ranked=[...events].sort((a,b)=>b.mag-a.mag),positions=[];
    const ringVertices=[],ringColors=[],ringEdges=[],ringEvents=[],ringIndices=[];
    for(const [index,e] of ranked.entries()){
      const radius=Math.max(.04,1-e.depth/R*this.depthScale);
      positions.push(...position(e,this.xray?radius:1.009).toArray());
      if((e.type===undefined||e.type==='earthquake')&&e.mag>=5.2){
        const first=ringVertices.length/3;
        ringEvents.push(e);
        ringIndices.push(index);
        const tint=new THREE.Color(eventColor(e,markerMode(this)));
        const opacity=Math.max(.22,Math.exp(-Math.max(0,asOf-e.time)/(8*86400000)));
        const km=35+Math.pow(10,(e.mag-4)*.18)*18;
        for(let i=0;i<96;i++){
          ringVertices.push(...position(dest(e,i*360/96,km),this.xray?radius:1.009).toArray());
          ringColors.push(tint.r,tint.g,tint.b,.65*opacity);
          ringEdges.push(first+i,first+(i+1)%96);
        }
      }
    }
    let outlines;
    if(ringEdges.length){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(ringVertices,3));
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(ringColors,4));
      geometry.setIndex(ringEdges);
      const rings=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}));
      rings.userData.ringEvents=ringEvents;
      if(!this.xray){
        outlines=rings;
        const gain=new THREE.BufferAttribute(new Float32Array(ringVertices.length/3).fill(1),1);
        geometry.setAttribute('gain',gain);
        rings.material.onBeforeCompile=shader=>{
          surfaceHorizon(shader);
          shader.vertexShader='attribute float gain;\n'+shader.vertexShader.replace(
            '#include <color_vertex>','#include <color_vertex>\nvColor.a*=gain;');
        };
      }
      rings.userData.colorMode=markerMode(this);
      this.eventGroup.add(rings);
    }
    const points=this.eventPoints(ranked,positions,!this.xray);
    points.userData.projection=!this.xray;
    // Draw the strongest events last without changing the indices used for picking.
    points.geometry.setIndex(ranked.map((_,i)=>ranked.length-1-i));
    this.eventGroup.add(points);
    this.points=points;
    if(outlines){
      const gain=outlines.geometry.attributes.gain,compact=points.geometry.attributes.compact;
      let revision=-1,adapt,group;
      points.syncOutlineGain=()=>{
        const enabled=!this.scientific&&!this.capturing&&!this.spatialView?.active;
        const replay=enabled&&points.groupReplay;
        if(revision===compact.version&&adapt===enabled&&group===replay)return;
        group=replay;
        revision=compact.version;adapt=enabled;
        ringIndices.forEach((index,i)=>{
          const rank=points.geometry.attributes.groupRank.getX(index);
          const visible=!group||rank>0&&rank<=group.through;
          gain.array.fill(visible?(enabled?compact.getX(index)**3:1):0,i*96,(i+1)*96);
        });
        gain.needsUpdate=true;
      };
    }
    // Stagger new observations within one forward playback step. Scrubs and
    // filter changes never trigger a pulse for the whole catalog.
    const duration=asOf-previous;
    const arrivals=points.geometry.attributes.arrival;
    if(replayMode&&duration>0&&duration<=24*3600000&&!this.scientific&&!this.reduced){
      ranked.forEach((e,i)=>{
        const time=replayMode==='strict'?Math.max(e.time,e.observedAt):e.time;
        if(time>previous&&time<=asOf&&e.type==='earthquake'){
          arrivals.setX(i,.65*(time-previous)/duration);
          points.userData.hasArrivals=true;
        }
      });
    }
    points.userData.started=performance.now();
    points.userData.pulseMs=Math.min(1650,frameMs);
    points.userData.hasHighlights=ranked.some(e=>e.type==='earthquake'&&e.mag>=4);
    if(points.userData.hasArrivals)this.arrivalRings();
    points.onBeforeRender=(renderer=this.renderer)=>{
      points.material.uniforms.adaptRings.value=!this.capturing&&!this.spatialView?.active&&!this.scientific&&points.userData.projection?1:0;
      const group=points.material.uniforms.adaptRings.value&&points.groupReplay;
      points.material.uniforms.groupThrough.value=group?group.through:0;
      points.material.uniforms.groupPick.value=group?group.selected:-1;
      points.material.uniforms.groupPhase.value=group?.pulse&&!this.reduced?(performance.now()-group.started)/650:2;
      points.material.uniforms.groupInterval.value=group?group.interval/650:0;
      points.material.uniforms.groupFirst.value=group?.first??0;
      points.material.uniforms.sheenTime.value=points.material.uniforms.adaptRings.value&&!this.reduced?performance.now()*.00084:0;
      points.material.uniforms.orbitSize.value=points.material.uniforms.adaptRings.value?this.orbitalScale??1:1;
      points.material.uniforms.density.value=this.capturing?1:renderer.getPixelRatio();
      points.material.uniforms.showSources.value=this.forecastGroup.visible?1:0;
      points.material.uniforms.elapsed.value=this.scientific||this.reduced?2:(performance.now()-points.userData.started)*1.65/points.userData.pulseMs;
    };
    this.updateSourceHalos();
    this.depthShell?.sync();
    const depthLabel=document.querySelector('#depth-label');if(depthLabel){depthLabel.toggleAttribute('data-scaled',this.depthScale!==1);const clipped=ranked.some(e=>e.depth*this.depthScale>R*.96);depthLabel.textContent=`DEPTH SCALE ${this.depthScale}×${clipped?' · CORE CLAMP':this.depthScale>1?' · EXAGGERATED':''}`;}
    this.geology?.updateSectionEvents();this.geology?.refreshProfile?.();this.onDepthChange?.();this.syncPresentation();this.sonification?.checkContext();this.radialSpacing?.sync();
  }
  pulseArrivals(arrivals){
    if(!arrivals.length||this.reduced||this.scientific||!this.points?.visible)return;
    const times=new Map(arrivals.map(e=>[e.id,e.time]));
    const {events}=this.points.userData;
    const attribute=this.points.geometry.attributes.arrival;
    const first=Math.min(...times.values());
    const span=Math.max(1,Math.max(...times.values())-first);
    events.forEach((event,i)=>{
      const time=times.get(event.id);
      attribute.setX(i,time===undefined?-2:0.65*(time-first)/span);
    });
    this.points.userData.started=performance.now();
    this.points.userData.pulseMs=1650;
    this.points.userData.hasArrivals=true;
    this.arrivalRings();
    this.needsFrame=true;
    attribute.needsUpdate=true;
  }
  // One instanced strip follows the sphere around each new epicenter. The
  // sweep is an arrival cue, independent of seismic velocities and distances.
  arrivalRings(){
    const points=this.points;
    if(points.children.length)this.clear(points);
    if(!points.userData.projection)return;
    const events=[],centers=[],colors=[],times=[],indicesByEvent=[],tint=new THREE.Color();
    const {arrival,color}=points.geometry.attributes;
    for(let i=0;i<arrival.count&&events.length<48;i++){
      const t=arrival.getX(i),e=points.userData.events[i];
      if(t<0||e.type!=='earthquake')continue;
      events.push(e);
      indicesByEvent.push(i);
      centers.push(...position(e).toArray(),.039+.014*THREE.MathUtils.clamp(e.mag,0,8));
      tint.fromBufferAttribute(color,i).toArray(colors,colors.length);
      times.push(t);
    }
    if(!events.length)return;
    const geometry=new THREE.InstancedBufferGeometry(),vertices=[],indices=[];
    for(let i=0;i<=96;i++){
      const a=i*Math.PI/48,x=Math.cos(a),y=Math.sin(a),j=2*i;
      vertices.push(x,y,-1,x,y,1);
      if(i<96)indices.push(j,j+1,j+2,j+2,j+1,j+3);
    }
    geometry.setIndex(indices);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('origin',new THREE.InstancedBufferAttribute(new Float32Array(centers),4));
    geometry.setAttribute('color',new THREE.InstancedBufferAttribute(new Float32Array(colors),3));
    geometry.setAttribute('delay',new THREE.InstancedBufferAttribute(new Float32Array(times),1));
    geometry.setAttribute('gain',new THREE.InstancedBufferAttribute(new Float32Array(times.length).fill(1),1));
    geometry.instanceCount=events.length;
    const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
      uniforms:{elapsed:points.material.uniforms.elapsed},
      vertexShader:`
        attribute vec4 origin;
        attribute vec3 color;
        attribute float delay,gain;
        varying float intensity;
        uniform float elapsed;
        varying vec3 tint;
        varying float edge,age;
        void main(){
          age=elapsed-delay;
          intensity=gain;
          tint=color;
          edge=position.z;
          vec3 n=origin.xyz;
          vec3 u=normalize(cross(abs(n.y)<.98?vec3(0.,1.,0.):vec3(1.,0.,0.),n));
          vec3 radial=u*position.x+cross(n,u)*position.y;
          float t=clamp(age,0.,1.);
          float a=.012+origin.w*t*(2.-t)+.011*edge;
          vec3 p=1.010*(n*cos(a)+radial*sin(a));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          vec3 anchor=mat3(modelViewMatrix)*n*1.009;
          if(dot(anchor,anchor+modelViewMatrix[3].xyz)>=0.)gl_Position=vec4(2.,2.,2.,1.);
        }`,
      fragmentShader:`
        varying vec3 tint;
        varying float edge,age;
        varying float intensity;
        void main(){
          if(age<0.||age>=1.)discard;
          float w=clamp(fwidth(edge)*.7,.04,.65);
          float rim=1.-smoothstep(.065,.065+w,abs(edge));
          float glow=exp(-4.5*abs(edge));
          float tail=.38*exp(-9.*abs(edge+.61));
          gl_FragColor=vec4(mix(tint,vec3(1.),.48*rim),intensity*(.8*rim+.2*glow+tail)*(1.-age*age));
          #include <colorspace_fragment>
        }`,
      side:THREE.DoubleSide,forceSinglePass:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    mesh.userData.arrivals=events;
    let revision=-1;
    mesh.syncArrivalGain=()=>{
      const gain=geometry.attributes.gain,compact=points.geometry.attributes.compact;
      if(revision===compact.version)return;
      revision=compact.version;
      indicesByEvent.forEach((index,i)=>gain.setX(i,compact.getX(index)**2));
      gain.needsUpdate=true;
    };
    mesh.userData.colorMode=points.userData.colorMode;
    mesh.renderOrder=1;
    mesh.frustumCulled=false;
    points.add(mesh);
  }
  surfacePoints(geometry,options){
    const material=new THREE.PointsMaterial(options);
    material.onBeforeCompile=surfaceHorizon;
    const markers=new THREE.Points(geometry,material);
    if(options.map&&options.map===this.volcanoes?.texture&&options.vertexColors){
      markers.userData.symbolSize=options.size;
      markers.onBeforeRender=()=>{
        if(!this.capturing)material.size=options.size*(this.scientific||this.xray||this.spatialView?.active?1:this.orbitalScale??1);
      };
    }
    return markers;
  }
  eventPoints(events,positions,depthTest=false){
    const colors=[],sizes=[],alphas=[],eventKinds=[];
    const mode=markerMode(this),tint=new THREE.Color();
    for(const e of events){
      tint.set(eventColor(e,mode)).toArray(colors,colors.length);
      sizes.push(.018+Math.min(.07,Math.pow(10,(e.mag-4)*.14)*.02));
      alphas.push(Math.max(.22,Math.exp(-Math.max(0,(this.asOf-e.time)/86400000)/8)));
      eventKinds.push(e.type===undefined||e.type==='earthquake'?0:1);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('pointSize',new THREE.Float32BufferAttribute(sizes,1));geometry.setAttribute('alpha',new THREE.Float32BufferAttribute(alphas,1));geometry.setAttribute('eventKind',new THREE.Float32BufferAttribute(eventKinds,1));
    const material=new THREE.ShaderMaterial({
      uniforms:{
        elapsed:{value:2},
        adaptRings:{value:0},
        groupThrough:{value:0},groupPick:{value:-1},groupPhase:{value:2},
        groupInterval:{value:0},groupFirst:{value:0},
        sheenTime:{value:0},
        orbitSize:{value:1},
        surfaceOnly:{value:depthTest},
        density:{value:this.renderer.getPixelRatio()},
        earthquakeOutline:{value:this.scientific?0:1},
        sprite:{value:this.scientific?this.disc:this.glow},
        pixelScale:{value:this.container.clientHeight*this.renderer.getPixelRatio()/(2*Math.tan(this.camera.fov*RAD/2))}
      },
      vertexShader:`
        attribute vec3 color;
        attribute float pointSize,alpha,eventKind,watchSource,arrival,emphasis,depthFocus,deepEvent,compact;
        attribute float groupRank,ringGain;
        uniform float groupThrough,groupPhase,groupFirst,groupInterval;
        uniform int groupPick;
        varying float deep;
        uniform float pixelScale,showSources,elapsed,density,adaptRings,orbitSize,sheenTime;
        varying vec4 lens;
        varying vec2 foreshorten;
        uniform bool surfaceOnly;
        uniform float earthquakeOutline;
        varying float separation;
        varying vec3 tint;
        varying float opacity,kind,strength,linked,phase,scaleFactor;
        void main(){
          tint=color;
          opacity=alpha*(depthFocus<0.0?0.075:1.0);
          kind=eventKind;
          deep=surfaceOnly?deepEvent*earthquakeOutline:0.0;
          linked=watchSource*showSources;
          separation=mix(1.0,emphasis,adaptRings);
          bool selected=groupThrough>0.&&gl_VertexID==groupPick;
          if(selected)separation=1.;
          float compression=selected?1.:mix(1.,compact,adaptRings);
          opacity*=min(1.,.22+1.48*compression);
          strength=smoothstep(0.029,0.060,pointSize);
          vec4 p=modelViewMatrix*vec4(position,1.0);
          float diameter=pointSize*pixelScale/max(0.1,-p.z);
          phase=elapsed-arrival;
          if(groupThrough>0.){
            // Only steps reached during this run get a fading replay cue.
            // Its duration and screen radius have no physical wave meaning.
            phase=groupRank>=groupFirst?groupPhase+(groupThrough-groupRank)*groupInterval:2.;
            if(selected)opacity=1.;
          }
          scaleFactor=phase>=0.0&&phase<1.0?2.6:max(max(1.0+0.55*linked,1.0+0.4*strength),1.0+.83*deep);
          float minimum=density*(8.0+31.0*strength);
          if(deep>.5)minimum=max(minimum,17.*density);
          if(depthFocus>0.0)minimum=max(minimum,14.0*density);
          if(selected)minimum=max(minimum,24.*density);
          // At regional zoom keep small earthquakes separable. All bounds
          // are in CSS pixels, independent of the device backing resolution.
          float maximum=density*(14.0+270.0*pointSize+38.0*strength);
          float span=mix(1.0,orbitSize,.55+.45*strength);
          // A moving reflection stays on the glass. Only actual arrivals
          // get an expanding front. Offset the reflection by globe position.
          float angle=sheenTime+dot(position,vec3(3.,-4.,2.));
          float gain=adaptRings*ringGain;
          float glass=adaptRings*(1.-kind)*smoothstep(.037,.048,pointSize);
          lens=vec4(cos(angle),sin(angle),max(glass,.78*gain),gain);
          span*=compression*(1.+.23*glass)*(1.+gain*(.82-.62*strength));
          scaleFactor=max(scaleFactor,1.+.35*gain);
          // A tangent circle projects to an ellipse. Its short axis follows
          // the surface normal projected onto the viewer's image plane.
          // Limit flattening so a symbol near the horizon stays readable.
          vec3 n=normalize(mat3(modelViewMatrix)*position);
          vec3 view=normalize(-p.xyz);
          float facing=clamp(dot(n,view),0.,1.);
          vec2 axis=(n-view*facing).xy*vec2(1.,-1.);
          float tilt=lens.z*(1.-facing)*${ringTilt};
          foreshorten=axis/max(.001,length(axis))*sqrt(tilt/(1.-tilt));
          float crowd=1.0-smoothstep(.08,.95,separation);
          span*=1.0-.35*crowd;
          gl_PointSize=clamp(diameter*(1.0+0.82*strength),minimum,max(minimum,maximum))*span*scaleFactor;
          gl_Position=projectionMatrix*p;
          if(groupThrough>0.&&(groupRank==0.||groupRank>groupThrough))gl_Position=vec4(2.,2.,2.,1.);
          if(surfaceOnly&&dot(p.xyz,mat3(modelViewMatrix)*position)>=0.)gl_Position=vec4(2.,2.,2.,1.);
        }`,
      fragmentShader:`
        uniform sampler2D sprite;
        uniform float earthquakeOutline,contextAlpha;
        uniform bool branchMode;
        varying vec4 lens;
        varying vec2 foreshorten;
        varying float deep;
        varying float separation;
        varying vec3 tint;
        varying float opacity,kind,strength,linked,phase,scaleFactor;
        void main(){
          vec2 centered=(gl_PointCoord-0.5)*scaleFactor;
          vec2 delta=abs(centered);
          float r=kind>0.5?delta.x+delta.y:length(delta);
          float pixel=max(fwidth(r),0.005);
          float glow=texture2D(sprite,clamp(centered+0.5,0.0,1.0)).a;
          vec3 color=tint;
          float alpha=glow;
          if(earthquakeOutline>0.5&&kind<0.5){
            // Shade a spherical core analytically in the same draw as the
            // locator rings. These radii are symbols, not rupture footprints.
            float radius=0.105+0.058*strength;
            vec2 uv=centered/radius;
            vec3 n=vec3(uv,sqrt(max(0.0,1.0-dot(uv,uv))));
            float shine=pow(max(0.0,dot(n,vec3(-0.38,-0.48,0.79))),14.0);
            float sphere=1.0-smoothstep(radius-pixel*0.4,radius+pixel*0.6,r);
            // The core remains round and anchored to the true epicenter.
            float along=dot(centered,foreshorten);
            float orbit=sqrt(r*r+along*along);
            float width=max(.005,fwidth(orbit));
            float rim=1.0-smoothstep(0.005,0.009+width,abs(orbit-0.32));
            float echo=strength*(1.0-smoothstep(0.004,0.007+width,abs(orbit-0.46)));
            float halo=exp(-12.0*orbit*orbit);
            float light=max(rim,echo*0.84);
            float fresnel=pow(1.0-n.z,2.0);
            vec3 glass=tint*(.24+1.06*n.z+.76*fresnel);
            glass=mix(glass,vec3(1.0),min(1.0,shine+.38*pow(n.z,8.0)+.30*fresnel));
            // Use the pixel footprint so small rings retain a dark keyline
            // against both sunlit clouds and dense night lights.
            float outline=1.0-smoothstep(width*.5,width*1.95,abs(orbit-0.32));
            float bezel=1.0-smoothstep(radius,radius+pixel*1.25,r);
            outline=max(outline,bezel);
            color=mix(tint,vec3(0.001,0.006,0.014),0.96*outline);
            color=mix(color,tint*1.35,light);
            color=mix(color,glass,sphere);
            alpha=max(max(sphere,light),max(0.94*outline,(0.21+0.86*strength)*halo));
            alpha*=0.90+0.10*smoothstep(0.0,0.33,strength);
            // A crowded ring can recede, but its epicenter remains at the
            // catalog coordinates. Keep linked and arriving events prominent.
            float clarity=smoothstep(.08,1.0,separation);
            // A narrow refracted edge with a soft color spill and a dark
            // trough separates a locator from gold model outlines behind it.
            float spill=strength*exp(-24.*abs(orbit-.32));
            float glint=clamp(.48-dot(centered,vec2(.88,1.05)),0.,1.);
            color+=tint*(.48*spill+.16*halo)*(1.-outline);
            color=mix(color,vec3(1.),light*glint*glint*.56);
            alpha=max(alpha,spill*.66);
            if(lens.z>0.){
              float accent=lens.z*smoothstep(.14,.92,separation);
              vec2 radial=centered/max(r,.001);
              float lobe=clamp(dot(radial,lens.xy),0.,1.);
              float catchlight=pow(lobe,22.);
              float outer=abs(orbit-.46);
              float ridge=1.-smoothstep(.006,.012+width,outer);
              float bloom=exp(-13.*abs(orbit-.32))*(1.-outline);
              color+=accent*tint*.42*bloom;
              alpha=max(alpha,accent*.72*bloom);
              // A bright glass edge separates observed events from
              // the translucent watch volumes even over bright cloud tops.
              float fire=accent*max(.68*lens.w,smoothstep(.08,.60,strength));
              float collar=1.-smoothstep(.012,.018+pixel,abs(r-radius));
              float center=1.-smoothstep(.13,.8,length(uv));
              vec3 saturated=tint*tint*.62+tint*.38;
              vec3 highlight=mix(vec3(1.),tint,.22);
              vec3 core=mix(saturated*1.5,highlight,min(1.,center*2.+shine*2.));
              color=mix(color,core,sphere*fire);
              color+=fire*(collar*highlight*.85+saturated*halo*1.4)*(1.-sphere);
              alpha=max(alpha,fire*max(collar,.96*halo));
              // Give the glass rings a dark backing that follows their
              // projected ellipse, even on sunlit clouds and city lights.
              float line=max(ridge,rim);
              float groove=min(abs(orbit-.32),outer);
              float backing=1.-smoothstep(.012+width,.019+2.*width,groove);
              float edge=backing*(1.-line)*(1.-sphere);
              vec3 ink=vec3(.001,.004,.012);
              color=mix(color,ink,accent*.90*edge);
              vec3 neon=mix(saturated*1.75,highlight,catchlight*.88);
              color=mix(color,neon,accent*line);
              color=mix(color,highlight,center*accent);
              alpha=max(alpha,accent*max(.8*backing,line));
              // Soft falloff beyond the outer edge. A fixed radius separates
              // this reflection from the expanding arrival cue.
              float aura=lens.w*exp(-15.*outer)*(1.-backing);
              color+=saturated*aura*(.65+catchlight);
              alpha=max(alpha,aura*.64);
              color=mix(color,highlight,catchlight*line*lens.w*.55);
              // Resolve a curved glass cross-section only where the torus
              // spans enough pixels. A reflected strip tracks the same
              // slow light as the moving specular highlight on the rim.
              float detail=accent*(1.-smoothstep(.035,.085,width));
              if(detail>.0){
                float u=clamp((orbit-.32)/(.016+.85*width),-1.,1.);
                float arch=sqrt(max(0.,1.-u*u));
                float reflected=max(0.,arch*.64+u*dot(radial,lens.xy)*.76);
                float bevel=pow(reflected,12.);
                vec3 band=mix(saturated*.39,tint*1.8,arch);
                band=mix(band,highlight,.9*bevel+.1*catchlight);
                color=mix(color,band,detail*rim);
                float caustic=exp(-42.*abs(orbit-.267))*detail;
                color+=saturated*caustic*(.42+.58*lobe);
                alpha=max(alpha,caustic*.55);
              }
            }
            float preserve=max(sphere,step(0.0,phase)*(1.0-step(1.0,phase)));
            alpha*=mix(0.09,1.0,max(clarity,preserve));
          }else if(earthquakeOutline>0.5){
            // Keep the diamond silhouette readable against clouds and snow.
            float band=abs(r-0.33);
            float line=1.0-smoothstep(0.012,0.012+pixel,band);
            float edge=1.0-smoothstep(0.012+pixel,0.012+2.0*pixel,band);
            float core=1.0-smoothstep(0.065,0.065+pixel,r);
            float inner=strength*(1.0-smoothstep(0.008,0.008+pixel,abs(r-0.205)));
            float light=max(line,max(core,inner*0.85));
            color=mix(vec3(0.002,0.012,0.03),tint,max(light,glow));
            color=mix(color,vec3(1.0),core*(0.42+0.32*strength));
            alpha=max(max(light,edge*0.48),glow*0.85);
          }else if(kind>0.5){
            alpha=1.0-smoothstep(0.4,0.46,r);
          }
          if(linked>0.5&&r>0.51){
            float band=abs(r-0.61);
            color=vec3(1.0,0.61,0.21);
            alpha=0.95*(1.0-smoothstep(0.014,0.014+pixel,band));
            alpha+=earthquakeOutline*0.2*(1.0-smoothstep(0.0,0.15,band))*(1.0-alpha);
            alpha*=mix(.18,1.,smoothstep(.10,.90,separation));
          }
          if(deep>.5&&earthquakeOutline>.5&&r>.64){
            // Opposed violet brackets stay outside the gold source ring.
            float band=abs(r-.75);
            float arc=1.-smoothstep(.30,.37,delta.y);
            float ink=1.-smoothstep(.018,.025+pixel,band);
            float edge=1.-smoothstep(.03+pixel,.04+2.*pixel,band);
            color=mix(vec3(.018,.001,.06),vec3(.58,.31,1.),ink);
            alpha=max(ink,edge*.72)*arc*mix(.34,1.,separation);
          }
          if(phase>=0.0&&phase<1.0){
            float band=abs(r-(0.36+0.82*phase*(2.0-phase)));
            float wave=(1.0-smoothstep(0.01,0.025+pixel,band))*(1.0-phase);
            color=mix(color,mix(tint,vec3(1.0),0.42),wave);
            alpha=max(alpha,wave);
          }
          float context=branchMode?mix(0.22,1.0,linked):contextAlpha;
          gl_FragColor=vec4(color,alpha*opacity*context);
          #include <colorspace_fragment>
        }`,
      transparent:true,blending:THREE.NormalBlending,depthTest,depthWrite:false
    });
    material.uniforms.showSources={value:0};
    material.uniforms.contextAlpha={value:1};
    material.uniforms.branchMode={value:false};
    geometry.setAttribute('emphasis',new THREE.BufferAttribute(new Float32Array(events.length).fill(1),1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('compact',new THREE.BufferAttribute(new Float32Array(events.length).fill(1),1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('ringGain',new THREE.BufferAttribute(new Float32Array(events.length),1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('arrival',new THREE.BufferAttribute(new Float32Array(events.length).fill(-2),1));
    geometry.setAttribute('watchSource',new THREE.BufferAttribute(new Float32Array(events.length),1));
    geometry.setAttribute('groupRank',new THREE.BufferAttribute(new Float32Array(events.length),1));
    geometry.setAttribute('deepEvent',new THREE.BufferAttribute(Float32Array.from(events,e=>e.type==='earthquake'&&e.depth>300?1:0),1));
    geometry.setAttribute('depthFocus',new THREE.BufferAttribute(new Float32Array(events.length),1).setUsage(THREE.DynamicDrawUsage));
    const points=new THREE.Points(geometry,material);
    points.onBeforeRender=(renderer=this.renderer)=>{material.uniforms.density.value=this.capturing?1:renderer.getPixelRatio();};
    points.renderOrder=2;
    points.userData.events=events;
    points.userData.colorMode=mode;
    return points;
  }
  syncEventColors(child,mode){
    const data=child.userData;
    if(!data.colorMode||data.colorMode===mode)return;
    const rows=data.ringEvents??data.arrivals??data.events,colors=child.geometry.attributes.color;
    const stride=data.ringEvents?colors.count/rows.length:1,tint=new THREE.Color();
    rows.forEach((event,index)=>{
      tint.set(eventColor(event,mode));
      for(let j=0;j<stride;j++)colors.setXYZ(index*stride+j,tint.r,tint.g,tint.b);
    });
    colors.needsUpdate=true;
    data.colorMode=mode;
  }
  updateSourceHalos(){
    if(!this.points)return;
    const sources=new Set((this.branchView?.watches??this.forecasts??[]).flatMap(watch=>watch.sources??[]));
    const linked=this.points.geometry.attributes.watchSource;
    this.points.userData.events.forEach((event,i)=>{
      linked.setX(i,sources.has(event.id)&&(!event.type||event.type==='earthquake')?1:0);
    });
    linked.needsUpdate=true;
  }
  ring(center,km,color,radius=1.012,opacity=.8){const points=[];for(let i=0;i<=96;i++)points.push(position(dest(center,i/96*360,km),radius));return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}));}
  showMidpoint(a,b,center){this.clear(this.selectionGroup);const x=position(a),y=position(b),angle=x.angleTo(y),points=[];for(let n=0;n<=100;n++){const t=n/100;points.push(x.clone().multiplyScalar(Math.sin((1-t)*angle)).addScaledVector(y,Math.sin(t*angle)).normalize().multiplyScalar(1.035));}this.selectionGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x9ffff0,transparent:true,opacity:.95})),this.ring(center,90,0xffffff,1.04,.9));this.focus(center,this.mobile?this.baseDistance:3.3);}
  watchCore(f,axis,parent){
    // Build a shallow lens in the tangent frame, then wrap it onto Earth.
    // Its projected axes are great-circle distances, including at the poles.
    const up=position(f.center),lon=f.center.lon*RAD;
    const east=new THREE.Vector3(-Math.sin(lon),0,-Math.cos(lon));
    const along=up.clone().cross(east).applyAxisAngle(up,-axis.bearing*RAD);
    const across=along.clone().cross(up);
    const geometry=new THREE.BufferGeometry();
    const vertices=[],uv=[],indices=[],steps=64,bands=10;
    const lift=Math.min(.019,axis.majorKm/R*.4);
    for(let j=0;j<=bands;j++){
      const angle=j/bands*Math.PI/2,r=Math.sin(angle);
      for(let i=0;i<steps;i++){
        const t=i*2*Math.PI/steps,x=r*Math.cos(t),y=r*Math.sin(t);
        const offset=along.clone().multiplyScalar(x*axis.majorKm).addScaledVector(across,y*axis.minorKm);
        const d=offset.length()/R;
        const p=up.clone().multiplyScalar(Math.cos(d)).addScaledVector(offset.normalize(),Math.sin(d));
        vertices.push(...p.multiplyScalar(1.0131+lift*Math.cos(angle)).toArray());
        uv.push(x,y);
        if(!j)continue;
        const a=j*steps+i,b=j*steps+(i+1)%steps;
        if(j>1)indices.push(a-steps,b-steps,a);
        indices.push(a,b-steps,b);
      }
    }
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const material=new THREE.ShaderMaterial({
      uniforms:{...parent.uniforms,wave:{value:1}},
      transparent:true,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,
      vertexShader:`
        varying vec2 local;
        void main(){
          local=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }`,
      fragmentShader:`
        varying vec2 local;
        uniform vec3 tint;
        uniform float fade,contextOpacity,wave;
        uniform bool cinematic,selected,measuring;
        void main(){
          if(!cinematic||measuring)discard;
          float r=length(local);
          float rim=1.0-smoothstep(0.0,1.2*max(fwidth(r),.001),1.0-r);
          float spine=(1.0-smoothstep(0.0,1.25*max(fwidth(local.y),.001),abs(local.y)))*(1.0-r);
          float shine=pow(max(0.0,dot(vec3(local,sqrt(max(0.0,1.0-r*r))),normalize(vec3(-.36,.65,.67)))),18.0);
          float light=.56*rim+.68*spine+.42*shine;
          float alpha=(selected?.28:.14)+.22*pow(r,4.0)+light;
          gl_FragColor=vec4(mix(tint,vec3(1.0),min(light,.9)),min(alpha,1.0)*contextOpacity*fade*wave);
          #include <colorspace_fragment>
        }`
    });
    const mesh=new THREE.Mesh(geometry,material);
    mesh.renderOrder=1;
    mesh.userData.axis=axis;
    return mesh;
  }
  watchVolume(f,tint,faded){
    // Concentric geodesics keep the footprint above the curved surface even
    // for broad targets. UVs encode fractional radius and wall height.
    const axis=watchAxis(f);
    const vertices=[],uv=[],bearings=[],indices=[],steps=96;
    const remaining=this.futureWatches&&f.validUntil>f.validFrom?
      Math.max(0,Math.min(1,(f.validUntil-this.watchDisplayTime)/(f.validUntil-f.validFrom))):-1;
    const bands=Math.max(2,Math.ceil(f.radiusKm/240));
    for(let j=0;j<=bands+1;j++){
      const wall=j>bands,frac=wall?1:j/bands;
      for(let i=0;i<steps;i++){
        const point=dest(f.center,i*360/steps,frac*f.radiusKm);
        vertices.push(...position(point,wall?1.038:1.013).toArray());
        uv.push(frac,wall?1:0);
        const angle=i*2*Math.PI/steps;
        bearings.push(Math.sin(angle),Math.cos(angle));
        if(j===0)continue;
        const a=j*steps+i,b=j*steps+(i+1)%steps;
        if(j>1)indices.push(a-steps,b-steps,a);
        indices.push(a,b-steps,b);
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const material=new THREE.ShaderMaterial({
      uniforms:{arrivalLight:{value:0},remaining:{value:remaining},tint:{value:new THREE.Color(tint??0xffac4c)},fade:{value:faded?.42:1},cinematic:{value:true},contextOpacity:{value:1},selected:{value:false},aligned:{value:!!axis},settle:{value:-1}},
      transparent:true,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,
      vertexShader:`
        attribute vec2 bearing;
        varying vec2 coord,heading;
        void main(){
          coord=uv;
          heading=bearing;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }`,
      fragmentShader:`
        varying vec2 coord;
        uniform vec3 tint;
        varying vec2 heading;
        uniform float arrivalLight,remaining,fade,contextOpacity,settle;
        uniform bool cinematic,selected,aligned,measuring;
        void main(){
          float r=coord.x,h=coord.y;
          vec2 pixel=max(fwidth(coord),vec2(0.0001));
          float boundary=1.0-smoothstep(0.0,1.65,(1.0-r)/pixel.x);
          float inner=1.0-smoothstep(0.0,0.96,abs(r-0.55)/pixel.x);
          float crest=1.0-smoothstep(0.0,1.15,(1.0-h)/pixel.y);
          float rim=h>0.0?crest*0.32:boundary;
          float opacity=h>0.0?0.048:0.052;
          if(cinematic){
            // Keep the center transparent over catalog markers. The glass
            // edge and raised core carry the volume at orbital distance.
            if(!selected){
              rim*=h>0.0?.52:.82;
              opacity=h>0.0?.016:.012;
            }
            opacity+=h>0.0?0.07*pow(1.0-h,3.0):0.19*exp(-14.0*(1.0-r))+0.09*exp(-8.0*r);
            if(!aligned)opacity+=inner*0.19;
            if(selected){
              // Emphasize the stored perimeter without changing the model radius.
              opacity+=h>0.0?0.20*pow(h,2.0):0.28*exp(-18.0*abs(r-1.0))+0.32*exp(-15.0*r*r);
              if(measuring&&remaining<0.0){
                // Interpolated azimuth, with longer graduations every 30°.
                float turn=atan(heading.x,heading.y+.000001)/6.2831853;
                float px=max(.0001,length(fwidth(heading))/6.2831853);
                float tick=abs(fract(36.*turn+.5)-.5)/(36.*px);
                float major=1.-smoothstep(.06,.14,abs(fract(12.*turn+.5)-.5));
                float ink=(1.-smoothstep(.35,1.3,tick))*smoothstep(.86,.98,r+.065*major);
                float glint=pow(abs(dot(heading,vec2(-.6,.8))),18.);
                opacity*=mix(.34,1.,smoothstep(.85,.99,r));
                rim+=.75*ink*smoothstep(3.,7.,1./(36.*px))+.46*glint*exp(-40.*(1.-r));
              }
            }
            // Only the light moves. The scored boundary and event stay fixed.
            if(settle>=0.0 && h==0.0){
              float sweep=1.0-smoothstep(0.0,0.86,settle);
              float d=abs(r-sweep);
              float gain=smoothstep(0.0,0.12,settle)*(1.0-smoothstep(0.8,1.0,settle));
              rim+=gain*0.86*exp(-d/max(0.012,1.4*pixel.x));
              opacity+=gain*0.38*exp(-10.0*d);
            }
          }
          // Illuminate the full boundary when its paths meet. No change in radius.
          if(cinematic && arrivalLight>0.0){
            float glow=h>0.0?0.23+crest:exp(-12.0*(1.0-r));
            opacity+=arrivalLight*0.48*glow;
            rim+=arrivalLight*0.72*glow;
          }
          // Interpolate unit bearings across north without a seam.
          if(cinematic && remaining>=0.0 && r>0.7){
            float turn=fract(atan(heading.x,heading.y)/6.2831853+1.0);
            float lit=step(turn,remaining);
            float gap=abs(turn-remaining);
            float tip=exp(-180.0*min(gap,1.0-gap));
            rim*=mix(0.35,1.35,lit);
            rim+=(h>0.0?crest:boundary)*(0.22*lit+tip);
            opacity+=h>0.0?lit*0.10:0.18*lit*exp(-24.0*(1.0-r));
          }
          gl_FragColor=vec4(mix(tint,vec3(1.0),0.48*rim),contextOpacity*fade*min(1.0,opacity+rim));
          #include <colorspace_fragment>
        }`
    });
    material.uniforms.measuring={value:false};
    geometry.setAttribute('bearing',new THREE.Float32BufferAttribute(bearings,2));
    const volume=new THREE.Mesh(geometry,material);
    volume.userData.forecast=f;
    if(axis){
      const core=this.watchCore(f,axis,material);
      volume.userData.coreWave=core.material.uniforms.wave;
      volume.add(core);
    }
    volume.onBeforeRender=()=>{
      material.uniforms.arrivalLight.value=this.branchView?.light(f)??0;
      material.uniforms.settle.value=this.resolvedWatch?.volume===volume&&!this.capturing&&!this.scientific&&!this.reduced?this.resolvedWatch.phase:-1;
      material.uniforms.cinematic.value=!this.scientific;
      material.uniforms.selected.value=this.highlightedWatch===f||this.sourceTarget===f||this.resolvedWatch?.forecast===f||this.previewing(f);
      material.uniforms.measuring.value=material.uniforms.selected.value&&!!this.watchInspection?.probe&&!this.scientific;
      const focus=material.uniforms.selected.value||this.watchInspection?.forecast===f;
      const overview=!focus&&!this.scientific&&!this.capturing&&!this.xray&&!this.spatialView?.active;
      const compact=overview?this.orbitalScale??1:1;
      material.uniforms.contextOpacity.value=this.watchOpacity(f)*compact;
    };
    return volume;
  }
  previewing(f){
    return !!f&&this.previewWatch===f&&!this.capturing&&!this.scientific&&!this.selected&&!this.watchInspection&&!this.sourceTarget&&!this.resolvedWatch&&!this.depthShell?.evidence;
  }
  watchOpacity(f){
    if(this.sourcePulse?.draft&&!this.scientific)return this.sourcePulse.draft===f?0.68:0.09;
    if(this.flightCursor&&this.flight?.source&&!this.scientific){
      const flight=this.flight.source;
      return !flight?.corridor&&f&&(flight.id?flight.id===f.id:flight.key===f.key)?1:.15;
    }
    if(this.depthShell?.evidence&&!this.watchInspection&&!this.sourceTarget&&!this.resolvedWatch)return 0.10;
    if(this.branchView)return this.branchView.opacity(f);
    if(this.scientific)return 1;
    if(this.previewing(this.previewWatch))return f===this.previewWatch?1:.13;
    if(this.resolvedWatch?.review.basis&&this.selectionGroup.visible)return f===this.resolvedWatch.forecast?1:.1;
    if(this.sourceTarget&&(this.forecastGroup.visible||this.pathGroup.visible))return f===this.sourceTarget?1:.13;
    if(f&&(f===this.highlightedWatch||f===this.watchInspection?.forecast||this.selected&&f.sources?.includes(this.selected.id)))return 1;
    if(this.watchInspection&&(this.forecastGroup.visible||this.pathGroup.visible)&&!this.geology?.section)return f?.replayResult?1:0.16;
    if(this.xray&&this.selected?.depth>300)return 0.2;
    return this.watchContrast?.get(f)??1;
  }
  setForecasts(forecasts,displayTime=this.asOf,drafts=forecasts.filter(f=>!f.id),future=false){this.futureWatches=future;this.watchDisplayTime=displayTime;this.routeHighlights=[];this.forecasts=forecasts;this.clear(this.forecastGroup);this.clear(this.pathGroup);
    this.updateSourceHalos();
    // Preserve every pickable footprint. Limit additive clutter where target
    // discs overlap, using true great-circle separation across the dateline.
    this.highlightedWatch=null;
    this.previewWatch=null;
    this.sourceTarget=null;
    if(this.depthFrame?.watch)this.resetDepthFrame();
    this.watchInspection=null;
    const centers=forecasts.map(f=>position(f.center));
    this.watchContrast=new Map(forecasts.map((f,i)=>{
      let density=1;
      for(let j=0;j<centers.length;j++){
        if(i===j)continue;
        const span=f.radiusKm+forecasts[j].radiusKm;
        // Also account for the glow just beyond a neighboring rim.
        if(span>0)density+=Math.max(0,1-centers[i].angleTo(centers[j])*R/(1.25*span));
      }
      return [f,Math.max(.22,1/density)];
    }));
    const {targets,targetCount}=this.field.material.uniforms;
    // The field represents the current model run. Frozen ledger overlays retain their own geometry.
    this.fieldDrafts=drafts.slice();
    targetCount.value=drafts.length;
    drafts.forEach((f,i)=>{
      const center=position(f.center);
      targets.value[i].set(center.x,center.y,center.z,(f.modelMatch??0)/100);
    });
    this.onFieldDrafts?.();
    for(const f of forecasts){
    const outcome=f.replayResult?.status;
    const tint={HIT:0x50ffcd,'PARTIAL HIT':0x87cfff,MISS:0xb798ca,AMBIGUOUS:0x9faec0}[outcome];
    const faded=outcome==='MISS'||outcome==='AMBIGUOUS';
    const windowTint=tint??(future&&!f.id?0xb399ff:undefined);
    this.forecastGroup.add(this.watchVolume(f,windowTint,faded));
    const beacon=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glow,color:windowTint??0xffb45d,sizeAttenuation:false,blending:THREE.AdditiveBlending,transparent:true,opacity:.85,depthWrite:false}));beacon.position.copy(position(f.center,1.035));beacon.scale.setScalar(.012);beacon.userData.forecastPulse={from:f.validFrom,until:f.validUntil,opacity:faded?.2:.85};this.forecastGroup.add(beacon);
    beacon.userData.forecastPulse.watch=f;
    if(['Null','Recent-rate'].includes(f.engine))continue;
    const first=this.pathGroup.children.length;
    this.drawForecastPath(this.pathGroup,f.path??[],tint,faded?.14:outcome?.95:.86,outcome?null:f.kind);
    for(const path of this.pathGroup.children.slice(first))path.userData.watch=f;
  }this.syncPresentation();}
  pickForecast(){
    if(!this.forecastGroup.visible||!this.onSelectForecast)return false;
    const volumes=this.forecastGroup.children.filter(part=>part.visible&&part.userData.forecast&&
      (!this.branchView||this.branchView.pickable(part.userData.forecast)));
    const [hit]=this.raycaster.intersectObjects(volumes,false);
    if(!hit)return false;
    if(!this.xray){
      const [surfaceHit]=this.raycaster.intersectObject(this.surface,true);
      if(surfaceHit&&surfaceHit.distance<hit.distance)return false;
    }
    const pick=this.watchPick();
    this.onSelectForecast(hit.object.userData.forecast,{pick});
    return true;
  }
  watchPick(){
    if(this.xray||!this.forecastGroup.visible||this.geology?.section||this.geology?.curvedPath)return null;
    const p=this.relief?.enabled?this.raycaster.intersectObject(this.surface,true)[0]?.point.clone().normalize():
      this.raycaster.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(),1),new THREE.Vector3());
    if(!p)return null;
    return {lat:Math.asin(THREE.MathUtils.clamp(p.y,-1,1))/RAD,lon:Math.atan2(-p.z,p.x)/RAD};
  }
  pickPath(pointer,rect){
    if(!this.pathGroup.visible||!this.onSelectForecast||this.geology?.section||this.geology?.curvedPath)return false;
    // The shader expands a zero-width centerline in screen space. Measure
    // against its projected segments so zoom and device scale don't change
    // the tap tolerance. Stop at the visible surface, including raised relief.
    const x=pointer.clientX-rect.left,y=pointer.clientY-rect.top;
    let surface=this.xray?Infinity:null;
    const a=new THREE.Vector3(),b=new THREE.Vector3(),p=new THREE.Vector3();
    let best=(pointer.pointerType==='touch'?15:6)**2,match=null,route=false;
    const lines=this.corridors?.group.visible?[...this.pathGroup.children,...this.corridors.group.children]:this.pathGroup.children;
    for(const line of lines){
      const {watch,flow,corridor}=line.userData;
      if(watch&&this.branchView&&!this.branchView.pickable(watch))continue;
      if(corridor&&match&&!route)break;
      if(!(watch||corridor)||!line.visible||!line.geometry.drawRange.count)continue;
      const {position:pos,uv}=line.geometry.attributes;
      const limit=Math.min(pos.count-2,line.geometry.drawRange.count/3);
      const reveal=line.material.uniforms.reveal.value;
      const project=(v,i)=>{
        v.fromBufferAttribute(pos,i).applyMatrix4(line.matrixWorld).project(this.camera);
        v.x=(v.x+1)*rect.width/2;
        v.y=(1-v.y)*rect.height/2;
      };
      project(a,0);
      for(let i=2;i<=limit;i+=2){
        project(b,i);
        const dx=b.x-a.x,dy=b.y-a.y;
        const t=THREE.MathUtils.clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
        const d=(a.x+t*dx-x)**2+(a.y+t*dy-y)**2;
        if(d<best&&Math.abs(a.z)<=1&&Math.abs(b.z)<=1){
          const u=THREE.MathUtils.lerp(uv.getY(i-2),uv.getY(i),t);
          const progress=flow?.converge?1-Math.abs(2*u-1):u;
          p.lerpVectors(a,b,t);
          p.x=2*p.x/rect.width-1;
          p.y=1-2*p.y/rect.height;
          p.unproject(this.camera);
          surface??=this.raycaster.intersectObject(this.surface,true)[0]?.distance??Infinity;
          if(progress<=reveal&&p.distanceTo(this.camera.position)<=surface){
            best=d;match=watch??corridor;route=!!corridor;
          }
        }
        a.copy(b);
      }
    }
    if(!match)return false;
    if(route){this.corridors.open(match);return true;}
    this.onSelectForecast(match,{framePath:true,pick:this.watchPick()});
    return true;
  }
  drawForecastPath(group,path,color=0x54ffe1,opacity=.86,kind=null,corridor=null){
    const traces=[],spans=[];
    const points=path.map(p=>position(p));
    const angles=points.slice(1).map((p,i)=>p.angleTo(points[i]));
    const total=angles.reduce((a,b)=>a+b,0);
    const converge=kind==='midpoint'||kind==='path-midpoint';
    const directional=['deep-cascade','craton-progression','equidistant-progression','reflection','swarm-redistribution'].includes(kind);
    let distance=0;
    for(const [i,angle] of angles.entries()){
      if(angle<1e-7)continue;
      const from=distance/total;
      distance+=angle;
      if(angle>Math.PI-.01)continue;
      const arc=[];
      const samples=corridor?Math.max(12,Math.ceil(angle*56)):60;
      const height=corridor?Math.min(.09,angle*.19):Math.min(.12,angle*.1);
      for(let n=0;n<=samples;n++){
        const t=n/samples;
        const v=points[i].clone().multiplyScalar(Math.sin((1-t)*angle)).addScaledVector(points[i+1],Math.sin(t*angle));
        arc.push(v.normalize().multiplyScalar(1.015+Math.sin(t*Math.PI)*height));
      }
      if(corridor){
        traces.push(arc);
        spans.push({from,to:distance/total});
        continue;
      }
      const flow=converge||directional?{from,to:distance/total,converge}:null;
      const line=this.ribbon([arc],color,opacity,flow);
      line.userData.flow=flow;
      line.userData.legKm=angle*R;
      group.add(line);
    }
    if(traces.length){
      const flow={spans,offset:group.children.length*.381966%1};
      const line=this.ribbon(traces,color,opacity,flow);
      Object.assign(line.userData,{corridor,flow,km:total*R});
      group.add(line);
    }
  }
  highlightSourceForecasts(watches,event,target=null,compare=false){
    if(!event||(!compare&&!target&&event.depth<=300))return;
    for(const watch of watches){
      if((target&&watch!==target)||!watch.sources?.includes(event.id)||['Null','Recent-rate'].includes(watch.engine))continue;
      if(target)this.sourceTarget=watch;
      const first=this.pathGroup.children.length;
      this.highlightForecast(watch,false);
      const segments=this.pathGroup.children.slice(first);
      for(const line of segments)line.userData.sourceHighlight=true;
      if(segments[0]?.userData.flow)(this.routeHighlights??=[]).push(segments);
    }
    this.advanceRouteHighlights();
  }
  advanceRouteHighlights(now=performance.now()){
    if(!this.routeHighlights?.length)return;
    // Hold automatic source paths until the inspection cursor is near depth.
    // A manually selected path owns its own clock.
    if(this.deepFocus&&!this.sourceTarget&&!this.scientific&&!this.reduced){
      this.routeHighlightStart=(this.deepFocus.start??now)+900;
    }
    // Quantize elapsed time to microseconds so subtraction of fractional
    // timestamps cannot push a frame one quad past an exact segment boundary.
    const elapsedUs=Math.round((now-this.routeHighlightStart)*1000);
    const progress=this.scientific||this.reduced||!Number.isFinite(this.routeHighlightStart)
      ?1:Math.min(1,Math.max(0,elapsedUs/2200000));
    // UVs carry cumulative arc length. A midpoint can fall inside a single
    // segment, so reveal both ends in the shader without splitting the mesh.
    for(const segments of this.routeHighlights)for(const [index,line] of segments.entries()){
      const {from,to,converge}=line.userData.flow;
      if(converge){line.material.uniforms.reveal.value=progress;continue;}
      // Directional routes retain one equal time interval per saved leg.
      const fraction=Math.min(1,Math.max(0,progress*segments.length-index));
      line.material.uniforms.reveal.value=fraction===1?1:THREE.MathUtils.lerp(from,to,fraction);
      line.geometry.setDrawRange(0,6*Math.ceil(line.geometry.index.count/6*fraction));
    }
    if(progress===1)this.routeHighlights=[];
  }
  highlightForecast(f,inspect=true,inputs=[]){
    const control=['Null','Recent-rate'].includes(f.engine);
    const rim=this.ring(f.center,f.radiusKm,0xffefbd,1.045,1);
    if(!inspect)rim.userData.sourceRim=f;
    this.forecastGroup.add(rim);
    const first=this.pathGroup.children.length;
    if(!control)this.drawForecastPath(this.pathGroup,f.path??[],inspect?0x39edff:0xffda85,1,f.replayResult?null:f.kind);
    const segments=this.pathGroup.children.slice(first);
    for(const line of segments){
      line.userData.watch=f;
      line.userData.inspection=inspect;
      line.renderOrder=2;
    }
    if(!inspect)return;
    const current=this.forecasts?.find(w=>w===f||(f.id?w.id===f.id:f.key&&w.key===f.key&&w.asOf===f.asOf));
    this.highlightedWatch=current??f;
    // A frozen or retained watch may be absent from the current model run.
    // Draw its own footprint without adding it to the current intensity field.
    if(!current&&this.forecasts)this.forecastGroup.add(this.watchVolume(f,undefined,false));
    // Avoid painting a second copy of the selected route under the highlight.
    if(current)for(const line of this.pathGroup.children.slice(0,first)){
      if(line.userData.watch===current)line.visible=false;
    }
    const pathKm=segments.reduce((sum,line)=>sum+line.userData.legKm,0);
    this.watchInspection={forecast:f,rim,inputs:[],segments,pathKm};
    if(control||!inputs.length)return;
    // Keep retained epicenters separate from the filtered, revisable live catalog.
    const vertices=[];
    for(const event of inputs){
      if(!(Math.abs(event.lat)<=90&&Math.abs(event.lon)<=180))continue;
      this.watchInspection.inputs.push(position(event,1.016));
      let previous=position(dest(event,0,70),1.016);
      for(let i=1;i<=48;i++){
        const next=position(dest(event,i*360/48,70),1.016);
        vertices.push(previous,next);
        previous=next;
      }
    }
    if(!vertices.length)return;
    const rings=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(vertices),
      new THREE.LineBasicMaterial({color:0x81ebff,transparent:true,opacity:.92,depthWrite:false}));
    rings.renderOrder=3;
    this.forecastGroup.add(rings);
  }
  showWatchSource(source){
    const view=this.watchInspection;
    if(!view)return;
    view.tracing=false;
    if(view.probeGroup){
      this.clear(view.probeGroup);
      this.forecastGroup.remove(view.probeGroup);
      view.probeGroup=view.probe=null;
    }
    if(view.sourceRing){
      this.forecastGroup.remove(view.sourceRing);
      view.sourceRing.geometry.dispose();
      view.sourceRing.material.dispose();
      view.sourceRing=null;
    }
    const retained=view.forecast.sourceEvents?.find(e=>e.id===source?.id);
    if(source&&retained===source&&view.forecast.sources?.includes(source.id)&&source.time<=view.forecast.asOf){
      view.source=source;
      view.sourceRing=this.ring(source,105,0x98faff,1.021,1);
      this.forecastGroup.add(view.sourceRing);
    }else view.source=null;
  }
  showWatchProbe(probe){
    const view=this.watchInspection;
    if(!view)return;
    this.showWatchSource(null);
    view.probe=probe;
    const group=view.probeGroup=new THREE.Group(),f=view.forecast;
    const radius=Math.max(15,Math.min(65,f.radiusKm*.1));
    const circle=Array.from({length:65},(_,i)=>position(dest(probe,i*360/64,radius),1.036));
    const marker=this.ribbon([circle],0x78ffdf,1);
    marker.userData.inspection=true;
    marker.renderOrder=5;
    // A contrasting centre stays readable against both city lights and water.
    const pin=new THREE.Mesh(new THREE.SphereGeometry(radius/R*.49,24,16),
      new THREE.MeshBasicMaterial({color:0x07263a,transparent:true,depthWrite:false}));
    pin.position.copy(position(probe,1.036));
    pin.renderOrder=6;
    const bead=new THREE.Mesh(new THREE.SphereGeometry(radius/R*.27,20,12),
      new THREE.MeshBasicMaterial({color:0xcafff3,transparent:true,depthWrite:false}));
    bead.renderOrder=7;
    pin.add(bead);
    marker.add(pin);
    group.add(marker);
    if(probe.bearing!=null){
      const center=position(f.center),axis=center.clone().cross(position(probe)).normalize();
      const at=km=>center.clone().applyAxisAngle(axis,km/R).multiplyScalar(1.036);
      const count=Math.max(2,Math.ceil(probe.km/75));
      const points=Array.from({length:count+1},(_,i)=>at(probe.km*i/count));
      const line=this.ribbon([points],0x78ffdf,1,{from:0,to:1,ruler:true,start:performance.now()});
      line.userData.inspection=true;
      line.renderOrder=4;
      group.add(line);
      // Show the remaining gap to the scoring boundary without changing the
      // measured arc or extending a very distant probe around the planet.
      if(probe.marginKm>1e-3){
        const steps=Math.ceil(probe.marginKm/48);
        const ticks=Array.from({length:steps},(_,i)=>[
          at(probe.km+probe.marginKm*(i+.45)/steps),at(probe.km+probe.marginKm*(i+1)/steps)
        ]);
        const gap=this.ribbon(ticks,0xffdc91,.96);
        gap.renderOrder=4;
        group.add(gap);
      }
    }
    this.forecastGroup.add(group);
  }
  focusProbe(){
    const {forecast:f,probe}=this.watchInspection;
    const axis=position(f.center);
    // Center on the watch for interior points. For exterior points frame
    // both the perimeter and the measured location on the near hemisphere.
    if(probe.marginKm<0){
      if(probe.km>R*2.4){
        this.focus(probe,this.baseDistance,false,{regional:true});
        return;
      }
      axis.add(position(probe)).normalize();
    }
    this.frameWatch(f,axis,[position(probe,1.036),position(f.center,1.036)]);
  }
  focusWatch(f,source=null){
    if(this.geology?.section||this.geology?.curvedPath||this.xray)this.setXray(false);
    this.showWatchSource(source);
    if((!source||this.mobile)&&this.watchInspection?.forecast===f){
      this.frameWatch(f,position(source??f.center),[],null,!!source);
      return;
    }
    const {left,right,top,bottom}=this.labelBounds;
    const focal=this.container.clientHeight/(2*Math.tan(this.camera.fov*RAD/2));
    const extent=Math.max(90,Math.min(right-left,bottom-top)*.32);
    const footprint=Math.sin(Math.min(Math.PI/2,f.radiusKm/R));
    const comparing=this.resolvedWatch?.forecast===f&&this.resolvedWatch.review.basis;
    const distance=source?1+focal/(extent*3.2):(comparing?1.04:1)+focal*Math.max(comparing ? .10 : .20,footprint*1.25)/extent;
    this.focus(source??f.center,Math.min(this.baseDistance,Math.max(1.48,distance)),false,{regional:true});
  }
  traceWatch(watch){
    const view=this.watchInspection;
    if(view?.forecast!==watch||!view.segments.length)return;
    this.showWatchSource(null);
    view.tracing=true;
    this.routeHighlightStart=performance.now();
    this.routeHighlights=view.segments[0].userData.flow?[view.segments]:[];
    this.advanceRouteHighlights(this.routeHighlightStart);
    this.focusSourcePath(null,watch);
  }
  focusBranches(event,watches,bounds){
    // A Cartesian mean handles branches that straddle the date line.
    const axis=position(event),anchors=[position(event,1.02)];
    if(this.xray)anchors.push(position(event,Math.max(.04,1-event.depth/R*this.depthScale)));
    for(const f of watches){
      axis.add(position(f.center));
      for(let b=0;b<360;b+=10)anchors.push(position(dest(f.center,b,f.radiusKm),1.045));
    }
    for(const line of this.pathGroup.children){
      if(!line.userData.sourceHighlight||!watches.includes(line.userData.watch))continue;
      const pos=line.geometry.attributes.position;
      for(let i=0;i<pos.count;i+=2)anchors.push(new THREE.Vector3().fromBufferAttribute(pos,i));
    }
    if(axis.lengthSq()<1e-8)axis.copy(position(event));
    this.frameWatch(null,axis.normalize(),anchors,{event,bounds});
  }
  focusSourcePath(event,watch){
    if(this.geology?.section||this.geology?.curvedPath)return;
    // Fit the actual lifted arc vertices, source and target perimeter. The
    // optical center can be offset by the dashboard or a phone bottom sheet.
    const anchors=[position(watch.center,1.045)];
    const axis=position(watch.center);
    if(event){anchors.push(position(event,1.02));axis.add(position(event));}
    for(const p of watch.path??[])axis.add(position(p));
    if(axis.lengthSq()<1e-8)axis.copy(anchors[0]);
    axis.normalize();
    if(event&&this.xray)anchors.push(position(event,Math.max(.04,1-event.depth/R*this.depthScale)));
    for(const line of this.pathGroup.children){
      if(!line.userData.sourceHighlight&&!line.userData.inspection)continue;
      const pos=line.geometry.attributes.position;
      for(let i=0;i<pos.count;i+=2)anchors.push(new THREE.Vector3().fromBufferAttribute(pos,i));
    }
    this.frameWatch(watch,axis,anchors);
  }
  frameWatch(watch,axis,anchors,comparison=null,sourceOnly=false){
    if(watch&&!sourceOnly)for(let bearing=0;bearing<360;bearing+=10)anchors.push(position(dest(watch.center,bearing,watch.radiusKm),1.045));
    const right=new THREE.Vector3(axis.z,0,-axis.x);
    if(right.lengthSq()<1e-8)right.set(1,0,0);
    right.normalize();
    const up=new THREE.Vector3().crossVectors(axis,right);
    const box=comparison?.bounds??this.labelBounds,focal=this.container.clientHeight/(2*Math.tan(this.camera.fov*RAD/2));
    let cx=(box.left+box.right)/2,cy=(box.top+box.bottom)/2;
    const bounds={...box};
    const panel=document.querySelector('#selection');
    const sheet=this.mobile&&watch&&this.watchInspection?.forecast===watch&&panel&&!panel.hidden;
    if(!comparison&&panel&&!panel.hidden){
      const scene=this.container.getBoundingClientRect(),r=panel.getBoundingClientRect();
      if(sheet&&r.width>scene.width*.65)bounds.bottom=Math.min(bounds.bottom,r.top-scene.top-6);
      else if(r.top-scene.top>cy)bounds.bottom=Math.min(bounds.bottom,r.top-scene.top);
      else if(r.right-scene.left<=cx)bounds.left=Math.max(bounds.left,r.right-scene.left);
      else if(r.left-scene.left>=cx)bounds.right=Math.min(bounds.right,r.left-scene.left);
      if(sheet){
        cx=(bounds.left+bounds.right)/2;
        cy=(bounds.top+bounds.bottom)/2;
      }
    }
    let distance=comparison?1.31:1.55;
    for(const p of anchors){
      const dx=p.dot(right),dy=p.dot(up);
      const w=Math.max(48,(dx>0?bounds.right-cx:cx-bounds.left)-30);
      const h=Math.max(48,(dy>0?cy-bounds.top:bounds.bottom-cy)-38);
      distance=Math.max(distance,p.dot(axis)+focal*Math.max(Math.abs(dx)/w,Math.abs(dy)/h));
    }
    const full=this.labelBounds;
    const depthFrame=comparison||sheet?{guide:true,comparison:!!comparison,event:comparison?.event,watch:sheet?watch:null,
      shiftX:(full.left+full.right)/2-cx,shiftY:(full.top+full.bottom)/2-cy}:null;
    this.focus({lat:Math.asin(axis.y)/RAD,lon:Math.atan2(-axis.z,axis.x)/RAD},Math.min(this.controls.maxDistance,distance),false,{regional:true,depthFrame});
  }
  drawAssessment(f,event,color){
    const group=this.selectionGroup;
    const volume=this.watchVolume(f,color,false);
    group.add(volume);
    // Sample the actual small circle. The wall and rim share a radius in km.
    const perimeter=Array.from({length:129},(_,i)=>position(dest(f.center,360*i/128,f.radiusKm),1.038));
    const rim=this.ribbon([perimeter],color,1);
    rim.userData.sourceHighlight=true;
    group.add(rim);
    if(!event)return volume;
    const start=position(f.center),end=position(event);
    const angle=start.angleTo(end);
    if(angle<1e-7)return volume;
    // Great-circle ruler, with fixed endpoints. No directional flow.
    const ruler=Array.from({length:33},(_,i)=>start.clone().multiplyScalar(Math.sin(angle*(1-i/32)))
      .addScaledVector(end,Math.sin(angle*i/32)).normalize().multiplyScalar(1.026));
    const line=this.ribbon([ruler],0xffffff,1);
    line.userData.sourceHighlight=true;
    line.renderOrder=4;
    const locator=Array.from({length:65},(_,i)=>position(dest(event,360*i/64,70),1.026));
    const halo=this.ribbon([locator],color,1);
    halo.renderOrder=4;
    group.add(line,halo,this.ring(f.center,18,0xffffff,1.026,1));
    return volume;
  }
  replayAssessment(){
    const view=this.resolvedWatch;
    if(!view?.volume)return;
    const {forecast:f,review:{result:{event}}}=view;
    this.frameWatch(f,position(f.center),event?[position(event,1.026)]:[]);
    view.started=null;
    view.phase=this.reduced||this.scientific?-1:0;
    this.needsFrame=true;
  }
  advanceAssessment(time){
    const view=this.resolvedWatch;
    if(!(view?.phase>=0))return;
    if(this.reduced||this.scientific||this.spatialView?.active){view.phase=-1;return;}
    if(this.targetCamera)return;
    view.started??=time;
    const phase=(time-view.started)/1400;
    view.phase=phase>=1?-1:Math.max(0,phase);
  }
  showResolvedForecast(f,review,inspect){
    this.setXray(false);this.clear(this.selectionGroup);
    const color=review.result.status==='HIT'?0x72ddd0:review.result.status==='PARTIAL HIT'?0xffb85f:review.result.status==='MISS'?0xff8f9a:0xb6c4d0;
    const event=review.result.event;
    const volume=review.basis?this.drawAssessment(f,event,color):null;
    if(!review.basis)this.selectionGroup.add(this.ring(f.center,f.radiusKm,color,1.045,1));
    this.drawForecastPath(this.selectionGroup,f.path??[],color,.8);
    if(event){
      const points=this.eventPoints([event],position(event,1.02).toArray(),true);
      if(review.basis){
        points.geometry.attributes.alpha.setX(0,1);
        points.renderOrder=3;
        this.selectionGroup.add(points);
      }else this.selectionGroup.add(points,this.ring(event,70,color,1.04,1));
    }
    this.selectionGroup.userData.reviewEvent={reviewId:review.id,forecastId:f.id,createdAt:review.createdAt,observationCutoff:review.observationCutoff,status:review.result.status,event:event??null,policy:'Frozen target and retained assessment event revision; background catalog and drafts are revised-catalog context, not the saved outcome snapshot.'};
    this.resolvedWatch={forecast:f,review,inspect,volume};
    if(review.basis){
      Object.assign(this.selectionGroup.userData.reviewEvent,{basis:review.basis,engine:f.engine,mode:f.mode,spatialErrorKm:review.result.spatialErrorKm});
      this.replayAssessment();
    }else this.focus(f.center,this.mobile?this.baseDistance:2.6);
    this.syncPresentation();
  }
  captureFigure(width=2000,height=1300){
    this.sourcePulse?.sync(performance.now());
    this.advanceDeepFocus();this.geology?.advanceSlabFade();this.stressLayer?.sync();this.relief?.sync();this.slabSurfaces?.sync();this.volcanoActivity?.sync();this.weeklyVolcanoes?.sync();this.nasaVolcanoes?.sync();
    const textures=this.scientific?[this.surfaceMaterial.map]:[this.surfaceMaterial.map,this.surfaceMaterial.normalMap,this.surfaceMaterial.specularMap,this.night,...(this.clouds.visible?[this.clouds.material.uniforms.cloudMap.value]:[])];
    if(textures.filter(Boolean).some(texture=>!texture.image?.complete||!texture.image.naturalWidth))throw new Error('Earth imagery is still loading or unavailable. Try again after the textures load.');
    const renderer=this.renderer,previous=renderer.getRenderTarget(),ratio=renderer.getPixelRatio();
    // Keep the live canvas and its compositor surface intact on WebKit.
    // Three r180 uses the display-target flag to apply the screen's tone
    // mapping and sRGB transfer. Store the encoded bytes in a linear buffer.
    const target=new THREE.WebGLRenderTarget(width,height,{samples:Math.min(4,renderer.capabilities.maxSamples),internalFormat:'RGBA8',colorSpace:renderer.outputColorSpace});
    target.isXRRenderTarget=true;
    const camera=this.camera.clone();camera.clearViewOffset();camera.aspect=width/height;
    // A publication frame contains the whole Earth while retaining the chosen viewing direction.
    camera.position.normalize().multiplyScalar(3.8);camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const regional=this.relief?.regional,mix=regional?.uniforms.regionalMix,previousMix=mix?.value;
    const local=regional?.patch?.mesh.visible;
    const cursor=this.selectionGroup.children.find(c=>c.userData.inspectionCursor),showCursor=cursor?.visible;
    const scales=[],sizes=new Map();
    this.scene.traverse(child=>{
      const m=child.material,uniform=m?.uniforms?.pixelScale;
      if(uniform){scales.push([uniform,uniform.value]);uniform.value=height/(2*Math.tan(camera.fov*RAD/2));}
      if(m?.isPointsMaterial&&!sizes.has(m)){
        sizes.set(m,m.size);
        m.size=(child.userData.symbolSize??m.size)*(m.sizeAttenuation?height/renderer.domElement.height:1/ratio);
      }
    });
    try{
      if(cursor)cursor.visible=false;
      if(local){regional.showPatch(false);this.relief.drapeOverlays();}
      if(mix)mix.value=0;
      this.capturing=true;
      if(this.geology?.preview)this.geology.preview.visible=false;
      renderer.setRenderTarget(target);renderer.render(this.scene,camera);
      const pixels=new Uint8Array(width*height*4);
      renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d'),raster=ctx.createImageData(width,height);
      for(let y=0;y<height;y++){
        const row=(height-1-y)*width*4;
        raster.data.set(pixels.subarray(row,row+width*4),y*width*4);
      }
      ctx.putImageData(raster,0,0);
      const image=canvas.toDataURL('image/png');
      const labels=this.labelsEnabled!==false&&this.plates.visible&&!this.xray&&!this.geology?.section?this.labelPoints.flatMap(({el,p})=>{const v=p.clone().project(camera);return p.dot(camera.position)>1.08&&Math.abs(v.x)<.94&&Math.abs(v.y)<.94?[{text:el.textContent,x:(v.x*.5+.5)*width,y:(-v.y*.5+.5)*height}]:[];}):[];
      return {image,labels,focusAnnotation:this.focusAnnotation?.evidence(camera,width,height)??null,camera:{position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect},width,height};
    }finally{
      if(cursor)cursor.visible=showCursor;
      if(local){regional.showPatch(true);this.relief.drapeOverlays();}
      if(mix)mix.value=previousMix;
      this.capturing=false;
      if(this.geology?.preview)this.geology.preview.visible=!this.onRecordingFrame;
      for(const [material,size] of sizes)material.size=size;
      for(const [uniform,value] of scales)uniform.value=value;
      renderer.setRenderTarget(previous);target.dispose();
      this.needsFrame=true;
    }
  }
  focus(p,zoom=2.6,fromFlight=false,{regional=false,depthFrame=null}={}){
    this.quakeTour?.external();
    this.volcanoFocus=null;
    this.catalogVolcanoFocus=null;
    this.surfaceMarkers?.inspector?.close();
    if(!fromFlight){this.onExternalFocus?.();this.spatialLayer?.clear();}
    this.controls.autoRotate=false;
    const orbit=document.querySelector('#orbit-toggle');
    orbit?.classList.remove('active');orbit?.setAttribute('aria-pressed','false');
    this.targetCamera=position(p,this.mobile&&!regional?Math.max(this.baseDistance*.85,zoom):zoom);
    this.depthFrame=depthFrame;
    if(this.reduced||this.scientific)this.advanceCamera();
  }
  solarFlyby(sunrise){
    this.setSunlight(this.sunTime,true);
    const view=r=>solarView(this.sunPoint,this.baseDistance,sunrise,r);
    const end=view(sunrise?1.014:.999);
    if(this.reduced){
      this.focus(end,this.baseDistance);
      return;
    }
    this.focus(view(sunrise?.965:1.092),this.baseDistance);
    this.solarApproach={target:this.targetCamera,end:position(end,this.baseDistance)};
  }
  showTravelPath(points,offsets){
    if(!this.travelGroup){this.travelGroup=new THREE.Group();this.scene.add(this.travelGroup);}
    this.clear(this.travelGroup);this.travelPoints=points;
    this.flightLine=null;this.flightCursor=null;
    if(!points.length)return;
    const total=offsets.at(-1),spans=[],traces=[];
    for(let i=1;i<points.length;i++){
      const a=position(points[i-1]),b=position(points[i]),rotation=new THREE.Quaternion().setFromUnitVectors(a,b);
      const vertices=Array.from({length:81},(_,n)=>a.clone().applyQuaternion(new THREE.Quaternion().slerp(rotation,n/80)).multiplyScalar(1.022));
      traces.push(vertices);spans.push({from:offsets[i-1]/total,to:offsets[i]/total});
    }
    const line=this.flightLine=this.ribbon(traces,0x62ffe2,.98,{spans,flight:true});
    line.userData.inspection=true;line.renderOrder=4;
    const cursor=this.flightCursor=new THREE.Group();
    const dot=new THREE.Mesh(new THREE.SphereGeometry(.004,20,12),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true}));
    const halo=new THREE.Mesh(new THREE.RingGeometry(.007,.009,56),new THREE.MeshBasicMaterial({color:0x6cffe3,transparent:true}));
    const bezel=new THREE.Mesh(new THREE.RingGeometry(.003,.011,56),new THREE.MeshBasicMaterial({
      color:0x011525,transparent:true,opacity:.85,depthWrite:false
    }));
    bezel.renderOrder=5;bezel.userData.travelCursor=true;
    dot.renderOrder=halo.renderOrder=6;
    dot.userData.travelCursor=halo.userData.travelCursor=true;
    cursor.add(bezel,dot,halo);this.travelGroup.add(line,cursor);
  }
  setFlightPosition(vector,fraction){
    this.flightLine.material.uniforms.travel.value=fraction;
    const cursor=this.flightCursor;
    cursor.position.fromArray(vector).multiplyScalar(1.022);
    this.relief?.liftVector(cursor.position);
    cursor.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),cursor.position.clone().normalize());
    this.needsFrame=true;
  }
  advanceCamera(now=performance.now()){
    if(!this.targetCamera||this.solarApproach?.target!==this.targetCamera)this.solarApproach=null;
    if(!this.targetCamera){this.cameraMove=null;return;}
    if(this.solarApproach&&(!this.followTime||this.scientific||this.xray))this.solarApproach=null;
    if(this.reduced&&this.solarApproach){
      this.targetCamera=this.solarApproach.end;
      this.solarApproach=null;
    }
    if(this.reduced||this.scientific){
      this.camera.position.copy(this.targetCamera);this.targetCamera=null;this.cameraMove=null;
      this.applyDepthFrame(1);
      return;
    }
    if(this.cameraMove?.target!==this.targetCamera){
      const from=this.camera.position.clone(),target=this.targetCamera;
      const angle=from.angleTo(target),near=Math.min(from.length(),target.length());
      // Pull back before crossing a large angular distance at regional zoom.
      // The viewport's fitted globe distance also accounts for phone sheets.
      const overview=Math.min(this.baseDistance??3.35,this.controls.maxDistance);
      const lift=THREE.MathUtils.smoothstep(angle,.14,1.65);
      const duration=650+750*THREE.MathUtils.smoothstep(angle+Math.abs(from.length()-target.length())/near,0,1.6);
      this.cameraMove={target,from,rotation:new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(),target.clone().normalize()),start:now,lift,overview,duration,offset:this.depthOffset};
    }
    const move=this.cameraMove,t=THREE.MathUtils.clamp((now-move.start)/move.duration,0,1);
    const eased=THREE.MathUtils.smootherstep(t,0,1);
    const rotation=new THREE.Quaternion().slerp(move.rotation,eased);
    // Blend toward the fitted orbit only while below it. Adding a fixed
    // lift to a descending camera can briefly pull it past its start.
    const direct=THREE.MathUtils.lerp(move.from.length(),move.target.length(),eased);
    const radius=Math.min(this.controls.maxDistance,direct+Math.max(0,move.overview-direct)*move.lift*Math.sin(Math.PI*t)**2);
    this.camera.position.copy(move.from).normalize().applyQuaternion(rotation).multiplyScalar(radius);
    this.applyDepthFrame(eased,move.offset);
    if(t===1){
      this.camera.position.copy(move.target);this.targetCamera=null;this.cameraMove=null;
      if(this.solarApproach){
        this.targetCamera=this.solarApproach.end;
        this.solarApproach=null;
        const from=move.target,target=this.targetCamera;
        const rotation=new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(),target.clone().normalize());
        this.cameraMove={target,from,rotation,start:now,lift:0,overview:this.baseDistance,duration:3400};
      }
    }
  }
  nearestEarthquake(pointer,rect){
    const point=new THREE.Vector3();
    const x=pointer.clientX-rect.left,y=pointer.clientY-rect.top;
    const radius=pointer.pointerType==='touch'?22:9;
    const hits=[];
    for(const object of this.pickableEventObjects()){
      const positions=object.geometry.attributes.position;
      const events=object.userData.events;
      for(let i=0;i<positions.count;i++){
        if(object.groupReplay){
          const rank=object.geometry.attributes.groupRank.getX(i);
          if(!rank||rank>object.groupReplay.through)continue;
        }
        point.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld);
        if(object.userData.projection&&point.dot(this.camera.position)<=point.lengthSq())continue;
        point.project(this.camera);
        if(Math.abs(point.z)>1||Math.abs(point.x)>1||Math.abs(point.y)>1)continue;
        const dx=(point.x+1)*rect.width/2-x,dy=(1-point.y)*rect.height/2-y;
        const squared=dx*dx+dy*dy;
        if(squared<radius*radius)hits.push({event:events[i],squared});
      }
    }
    if(!hits.length)return null;
    const band=this.depthShell?.evidence;
    const outside=e=>band&&!(e.depth>=band.min&&e.depth<=band.max)?1:0;
    hits.sort((a,b)=>outside(a.event)-outside(b.event)||a.squared-b.squared);
    // One event can have both a section projection and an original point.
    const ids=[...new Set(hits.map(hit=>hit.event.id))];
    return {event:hits[0].event,distance:Math.sqrt(hits[0].squared),ids};
  }
  nearestVolcano(pointer,eventDistance=Infinity){
    const rect=this.renderer.domElement.getBoundingClientRect();
    const radius=Math.min(eventDistance,pointer.pointerType==='touch'?22:10);
    let nearest=null;
    // Preserve weekly, status, reference priority only for an exact screen-space tie.
    for(const layer of [this.weeklyVolcanoes,this.volcanoActivity,this.nasaVolcanoes,this.volcanoes]){
      if(!layer?.group.visible)continue;
      for(const record of layer.displayed){
        const point=position(record,1.015);
        this.relief?.liftVector(point);
        if(point.dot(this.camera.position)<=point.lengthSq())continue;
        if(this.geology?.section&&this.geology.planes.every(plane=>plane.distanceToPoint(point)<0))continue;
        point.project(this.camera);
        if(point.z< -1||point.z>1)continue;
        const x=rect.left+(point.x+1)*rect.width/2;
        const y=rect.top+(1-point.y)*rect.height/2;
        const distance=Math.hypot(x-pointer.clientX,y-pointer.clientY);
        if(distance<=radius&&(!nearest||distance<nearest.distance))nearest={layer,record,distance};
      }
    }
    return nearest;
  }
  pickVolcano(pointer,eventDistance=Infinity){
    const nearest=this.nearestVolcano(pointer,eventDistance);
    if(!nearest)return false;
    if(this.compareVolcano?.(nearest))return true;
    nearest.layer.select(nearest.record.id);
    nearest.layer.dialog.showModal();
    return true;
  }
  pickableEventObjects(){return [...this.eventGroup.children,...(this.geology?.curvedPoints?[this.geology.curvedPoints]:[])].filter(child=>child.visible&&child.userData.events);}
  advanceDeepFocus(now=performance.now()){
    const move=this.deepFocus;if(!move)return;
    if(move.cursor.parent!==this.selectionGroup){this.deepFocus=null;return;}
    const instant=this.reduced||this.scientific||!this.xray;
    if(move.arrival&&this.targetCamera===move.arrival&&!instant)return;
    move.start??=now;
    const t=instant?1:Math.max(0,Math.min(1,(now-move.start)/1400));
    move.progress=t*t*(3-2*t);
    move.cursor.position.lerpVectors(move.surface,move.hypocenter,move.progress);
    this.probeFraction=move.progress;
    this.onDepthProgress?.(move.progress);
    move.cursor.visible=this.xray;
    if(t===1)this.deepFocus=null;
  }
  seekDepth(km){
    const event=this.selected;
    if(!this.xray||!event||event.depth<=300||!Number.isFinite(km))return;
    const cursor=this.selectionGroup.children.find(c=>c.userData.inspectionCursor);
    if(!cursor)return;
    this.deepFocus=null;
    const depth=THREE.MathUtils.clamp(km,0,event.depth);
    cursor.position.copy(position(event,Math.max(.04,1-depth/R*this.depthScale)));
    this.probeFraction=depth/event.depth;
    this.onDepthProgress?.(this.probeFraction);
    this.needsFrame=true;
  }
  applyDepthFrame(t,from){
    if(!this.depthFrame&&!this.depthOffset&&!from)return;
    const {left,right,top,bottom}=this.labelBounds;
    const view=this.camera.view;
    if(!view?.enabled)return;
    const frame=this.depthFrame;
    const distance=this.camera.position.length();
    // Track perspective during the approach and manual zoom. A fixed lens
    // shift at orbital distance would move the entire planet off screen.
    const ratio=frame&&!frame.guide&&!frame.overlap?1/(distance-frame.z)+frame.radius/(distance-frame.radius*frame.z):0;
    const departure=from?Math.min(1,(from.distance-1)/(distance-1)):0;
    const x=THREE.MathUtils.lerp((from?.x??0)*departure,(frame?.shiftX??0)+(ratio?frame.x*ratio:0),t);
    const y=THREE.MathUtils.lerp((from?.y??0)*departure,(frame?.shiftY??0)+(ratio?frame.y*ratio:0),t);
    const {fullWidth:w,fullHeight:h}=view;
    this.camera.setViewOffset(w,h,(w-left-right)/2+x,(h-top-bottom)/2+y,w,h);
    this.depthOffset=x||y?{x,y,distance}:null;
    this.needsFrame=true;
  }
  resetDepthFrame(){
    if(this.depthFrame?.section){
      const button=this.geology?.caption?.querySelector('#section-fit');
      if(button)button.textContent='Fit profile';
    }
    this.depthFrame=null;
    this.applyDepthFrame(1);
    if(this.cameraMove)this.cameraMove.offset=null;
  }
  focusDepth(event,comparisonBox=null){
    // An epicentral view projects the whole radial depth line onto one pixel.
    // Keep both endpoints inside the unobstructed part of the viewport.
    const {left,right,top,bottom}=comparisonBox??this.labelBounds;
    const focal=this.container.clientHeight/(2*Math.tan(this.camera.fov*RAD/2));
    const oblique=event.depth>300&&this.camera.view?.enabled&&!this.spatialView?.active;
    const distance=event.depth>300?Math.max(oblique?1.22:1.36,this.controls.minDistance??0):
      Math.max(1.42,1+focal/(Math.max(320,right-left)*1.5));
    let angle=Math.min(28*RAD,Math.atan(.29*(right-left)*(distance-1)/focal));
    const east=new THREE.Vector3(-Math.sin(event.lon*RAD),0,-Math.cos(event.lon*RAD));
    let depthFrame=null;
    if(oblique){
      // At a grazing angle the surface and hypocenter project to different
      // lengths. Fit their perspective separation, then shift the lens so
      // the actual 3D endpoints straddle the center of the free viewport.
      const radius=Math.max(.04,1-event.depth/R*this.depthScale);
      const height=bottom-top;
      const span=Math.min(320,(right-left)*.43,height*.54);
      let lo=0,hi=Math.min(28*RAD,Math.acos(1/distance));
      for(let i=0;i<15;i++){
        angle=(lo+hi)/2;
        const z=Math.cos(angle);
        const pixels=focal*Math.sin(angle)*distance*(1-radius)/((distance-z)*(distance-radius*z));
        if(pixels<span)lo=angle;else hi=angle;
      }
      const n=position(event),axis=n.clone().multiplyScalar(Math.cos(angle)).addScaledVector(east,Math.sin(angle));
      const side=new THREE.Vector3(axis.z,0,-axis.x).normalize(),up=new THREE.Vector3().crossVectors(axis,side);
      depthFrame={event,z:Math.cos(angle),radius,x:n.dot(side)*focal*.5,y:-n.dot(up)*focal*.5};
      if(comparisonBox){
        const full=this.labelBounds;
        Object.assign(depthFrame,{comparison:true,shiftX:(full.left+full.right-left-right)/2,shiftY:(full.top+full.bottom-top-bottom)/2});
      }
    }
    const view=position(event,Math.cos(angle)).addScaledVector(east,Math.sin(angle));
    this.focus({lat:Math.asin(view.y)/RAD,lon:Math.atan2(-view.z,view.x)/RAD},distance,false,{regional:true,depthFrame});
    if(this.targetCamera&&this.camera.position.distanceToSquared(this.targetCamera)<1e-9){
      this.targetCamera=null;this.cameraMove=null;
      this.applyDepthFrame(1);
    }
    if(this.deepFocus&&this.targetCamera){
      this.deepFocus.arrival=this.targetCamera;
      this.deepFocus.start=null;
      this.deepFocus.progress=0;
      this.deepFocus.cursor.position.copy(this.deepFocus.surface);
    }
  }
  // Project the measured endpoints first so the trail stays on the radial
  // ruler under perspective, zoom and changes to vertical exaggeration.
  addProbeTrail(line,surface,cursor){
    const uniforms={surface:{value:surface},probe:{value:cursor.position},
      viewport:{value:new THREE.Vector2()},enabled:{value:true}};
    const trail=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms,transparent:true,depthTest:false,depthWrite:false,
      vertexShader:`
        uniform vec3 surface,probe;
        uniform vec2 viewport;
        uniform bool enabled;
        varying vec2 offset;
        varying float span;
        void main(){
          vec4 a=projectionMatrix*modelViewMatrix*vec4(surface,1.);
          vec4 b=projectionMatrix*modelViewMatrix*vec4(probe,1.);
          if(!enabled||min(a.w,b.w)<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
          vec2 delta=(b.xy/b.w-a.xy/a.w)*viewport*.5;
          span=length(delta);
          vec2 axis=delta/max(span,.001);
          offset=vec2(mix(-span-20.,20.,uv.x),position.y*20.);
          vec2 shift=axis*offset.x+vec2(-axis.y,axis.x)*offset.y;
          gl_Position=vec4(b.xy/b.w+2.*shift/viewport,b.z/b.w,1.);
        }`,
      fragmentShader:`
        varying vec2 offset;
        varying float span;
        void main(){
          float d=abs(offset.y);
          float along=smoothstep(-span-1.,-span+1.,offset.x)*(1.-smoothstep(-1.,1.,offset.x));
          float wake=exp(min(0.,offset.x)*.026);
          float core=1.-smoothstep(1.,3.+1.7*wake,d);
          float shaft=along*(.61*core+(.35+.34*wake)*exp(-.021*d*d));
          float r=length(offset);
          float rim=1.-smoothstep(.3,1.5,abs(r-10.));
          float glow=.65*exp(-.009*r*r)+.95*rim;
          vec3 color=mix(vec3(.01,.31,1.),vec3(.09,1.,.97),max(core,wake*.6));
          color=mix(color,vec3(.83,1.,1.),rim);
          gl_FragColor=vec4(color,clamp(shaft+glow,0.,1.)*smoothstep(2.,16.,span));
          #include <colorspace_fragment>
        }`
    }));
    trail.userData.depthProbe=true;
    trail.frustumCulled=false;trail.renderOrder=6.5;
    trail.raycast=()=>{};
    trail.onBeforeRender=renderer=>{
      uniforms.enabled.value=!this.scientific&&!this.capturing&&!renderer.xr.isPresenting&&cursor.visible&&
        (!this.branchView||this.branchView.stop===0);
      uniforms.viewport.value.set(this.renderWidth,this.renderHeight);
    };
    line.add(trail);
  }
  addDepthProbe(event){
    const surface=position(event),hypocenter=position(event,Math.max(.04,1-event.depth/R*this.depthScale));
    const geometry=new THREE.BufferGeometry().setFromPoints([surface,hypocenter]);
    const line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xe6faff,transparent:true,opacity:.94,depthTest:false,depthWrite:false}));
    line.userData.inspectionDepthLine=true;line.renderOrder=6;
    const marker=new THREE.Sprite(new THREE.SpriteMaterial({map:this.disc,color:0x78e0ff,transparent:true,depthTest:false,depthWrite:false}));
    marker.userData.depthProbe=true;marker.position.copy(surface);marker.scale.setScalar(event.depth>300?.006:.035);marker.renderOrder=7;
    this.selectionGroup.add(line,marker);
    if(event.depth>300){
      const cursor=new THREE.Mesh(new THREE.SphereGeometry(1,32,20),new THREE.ShaderMaterial({
        uniforms:{plain:{value:this.scientific}},
        vertexShader:`
          varying vec3 n;
          void main(){
            n=normalize(normalMatrix*normal);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec3 n;
          uniform bool plain;
          void main(){
            vec3 normalV=normalize(n);
            float edge=1.-clamp(normalV.z,0.,1.);
            float shine=pow(max(0.,dot(normalV,vec3(-.39,.48,.785))),18.);
            vec3 glass=mix(vec3(.005,.055,.22),vec3(.22,.92,1.),pow(edge,.75));
            glass+=vec3(.85,1.,1.)*(shine+.76*pow(1.-edge,11.));
            gl_FragColor=vec4(plain?vec3(.41,.92,1.):glass,1.);
            #include <colorspace_fragment>
          }`,transparent:true,depthTest:false,depthWrite:false
      }));
      cursor.position.copy(surface);cursor.userData.inspectionCursor=true;cursor.renderOrder=8;
      cursor.onBeforeRender=()=>{cursor.material.uniforms.plain.value=this.scientific;};
      cursor.scale.setScalar(.0018);
      this.selectionGroup.add(cursor);
      this.addProbeTrail(line,surface,cursor);
      this.deepFocus={cursor,surface,hypocenter,start:null,progress:0};
      if(this.reduced||this.scientific)this.advanceDeepFocus();
    }
    this.syncPresentation();
  }
  selectEvent(e,{autoDepth=true,keepZoom=false,regional=false}={}){
    this.selected=e;this.routeHighlightStart=performance.now();
    this.clear(this.selectionGroup,{retainLens:!!this.depthFrame?.section||!this.geology?.section&&!this.geology?.curvedPath});
    if(this.geology?.section||this.geology?.curvedPath){
      if(this.geology.section&&!this.geology.locked)this.geology.setSection(true,e);const projected=this.geology.projectEvent(e);if(!projected)return;
      const {point,surface}=projected;
      const marker=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glow,color:0xffffff,transparent:true,depthTest:false,depthWrite:false}));marker.position.copy(point);marker.scale.setScalar(.055);this.selectionGroup.add(marker);
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([surface,point]),new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthTest:false}));
      line.userData.sectionDepthLine=true;
      this.selectionGroup.add(line);this.syncPresentation();return;
    }
    const ring=this.ring(e,120,0xffffff,1.009,.9);
    ring.userData.eventSurface=true;ring.visible=!this.xray;
    this.selectionGroup.add(ring);
    const diving=autoDepth&&e.depth>300&&!this.xray;
    if(diving)this.setXray(true);
    else if(this.xray)this.addDepthProbe(e);
    if(e.depth>300&&this.xray){
      this.focusDepth(e);
      if(diving&&this.deepFocus)this.deepFocus.revealSurface=true;
    }
    else if(regional)this.focus(e,Math.max(1.62,1+(this.baseDistance-1)*.29),false,{regional:true});
    else if(keepZoom)this.focus(e,Math.min(this.camera.position.length(),this.mobile?Math.max(this.baseDistance*.85,2.25):2.25),false,{regional:true});
    else this.focus(e,2.25);
  }
  setXray(value){
    if(!value&&this.depthFrame?.event){
      const event=this.depthFrame.event;
      this.focus(event,2.25);
    }else if(!value)this.resetDepthFrame();
    if(!value)this.geology?.clearCurvedSection?.();
    if(value)this.spatialLayer?.clear();
    if(this.geology?.section)this.geology.setSection(false);
    this.xray=value;
    const parts=this.selectionGroup.children;
    for(const child of parts){
      const tags=child.userData;
      if(tags.inspectionCursor||tags.inspectionDepthLine||tags.depthProbe)child.visible=value;
      if(tags.eventSurface)child.visible=!value;
    }
    if(value&&this.selected&&parts.some(c=>c.userData.eventSurface)&&!parts.some(c=>c.userData.inspectionDepthLine))
      this.addDepthProbe(this.selected);
    this.surfaceMaterial.opacity=value?.36:1;
    this.surfaceMaterial.depthWrite=!value;
    this.interior.visible=value;
    this.setEvents(this.events,this.asOf);
    this.geology?.updateCaption();
    const button=document.querySelector('#xray-toggle');
    button?.classList.toggle('active',value);button?.setAttribute('aria-pressed',String(value));
  }
  setScientific(value){
    this.scientific=!!value;
    if(!this.scientific)this.relief?.prepareOcean();
    this.controls.enableDamping=!this.scientific&&!this.reduced;
    const old=this.surfaceMaterial,next=this.scientific?this.scientificMaterial:this.cinematicMaterial;
    for(const key of ['opacity','depthWrite','clippingPlanes','clipIntersection'])next[key]=old[key];next.needsUpdate=true;this.surface.material=this.surfaceMaterial=next;
    if(this.scientific){this.onExternalFocus?.();this.controls.autoRotate=false;if(this.targetCamera)this.advanceCamera();const orbit=document.querySelector('#orbit-toggle');orbit?.classList.remove('active');orbit?.setAttribute('aria-pressed','false');}
    const orbit=document.querySelector('#orbit-toggle');if(orbit)orbit.disabled=this.scientific||this.reduced;
    this.syncPresentation();
  }
  compareField(reference){
    const {previousTargets,previousCount}=this.field.material.uniforms;
    if(reference&&reference.drafts.length>previousTargets.value.length)throw Error('Too many earlier targets for this display.');
    previousCount.value=reference?.drafts.length??-1;
    reference?.drafts.forEach(({center,modelMatch},i)=>{
      const p=position(center);
      previousTargets.value[i].set(p.x,p.y,p.z,modelMatch/100);
    });
    this.fieldReference=reference;
    this.syncField();
  }
  activeFieldMode(){
    if(this.fieldReference)return 'change';
    return this.scientific||this.reduced&&this.fieldMode==='waves'?'contours':this.fieldMode;
  }
  syncField(){
    if(!this.field)return;
    const mode=this.activeFieldMode(),uniforms=this.field.material.uniforms;
    this.field.material.blending=this.scientific||mode==='change'?THREE.NormalBlending:THREE.AdditiveBlending;
    uniforms.waves.value=mode==='waves';
    uniforms.contours.value=mode==='contours';
    if(uniforms.shimmer)uniforms.shimmer.value=mode==='change'&&!this.scientific&&!this.reduced;
    if(!uniforms.waves.value&&!uniforms.shimmer?.value)uniforms.phase.value=0;
    this.needsFrame=true;
    this.onFieldStyle?.();
  }
  updateWatchDisplay(time){
    if(this.resolvedWatch?.phase>=0)this.advanceAssessment(time);
    this.flowClock=time/3200%1;
    const branchMode=this.points?.material?.uniforms?.branchMode;
    if(branchMode)branchMode.value=!!this.branchView&&!this.scientific;
    const context=this.points?.material?.uniforms?.contextAlpha;
    if(context)context.value=!this.scientific&&(this.sourcePulse?.draft||this.resolvedWatch?.review.basis&&this.selectionGroup.visible||
      this.watchInspection?.probe&&this.forecastGroup.visible) ? .28 : 1;
    // The field is additive. Reduce its brightness under the volume layer
    // without modifying field samples, contour levels or scientific views.
    const layered=this.forecastGroup.visible&&this.forecasts?.length&&!this.scientific&&this.activeFieldMode()==='waves';
    this.field.material.uniforms.contextOpacity.value=this.watchOpacity()*(layered?.52:1);
    const {waves,shimmer,phase}=this.field.material.uniforms;
    if((waves?.value||shimmer?.value)&&this.field.visible)phase.value=(time%6000)/6000*Math.PI*2;
    pulseForecasts(this.forecastGroup.children,time,this.watchDisplayTime??this.asOf,!this.scientific&&!this.reduced,f=>this.watchOpacity(f));
  }
  syncPresentation(){
    this.needsFrame=true;
    const mode=markerMode(this);
    this.clearGlobePreview?.();
    this.onEventColors?.(mode);
    this.advanceRouteHighlights();
    this.updateWatchDisplay(performance.now());
    this.lithosphere?.sync();
    const transparent=this.surfaceMaterial.opacity<1;if(this.surfaceMaterial.transparent!==transparent){this.surfaceMaterial.transparent=transparent;this.surfaceMaterial.needsUpdate=true;}
    const cinematic=!this.scientific,section=!!this.geology?.section;
    this.clouds.visible=cinematic&&!this.xray&&!section&&this.cloudsEnabled!==false;
    this.cloudShadow.value=Number(this.clouds.visible);
    this.atmosphere.visible=cinematic&&!section;this.halo.visible=cinematic&&!section;this.stars.visible=cinematic;
    if(this.sunDisc)this.sunDisc.visible=cinematic&&!section&&!this.xray;
    this.syncField();
    this.scene.traverse(child=>{for(const material of child.material?(Array.isArray(child.material)?child.material:[child.material]):[]){
      this.syncEventColors(child,mode);
      if(child.userData.forecastPulse)child.scale.setScalar(cinematic ? .012 : .006);
      if(material.uniforms?.earthquakeOutline)material.uniforms.earthquakeOutline.value=cinematic?1:0;
      const sprite=material.uniforms?.sprite,texture=sprite?.value??material.map;if(child.userData.depthProbe||!texture||texture.source!==this.glow.source&&texture.source!==this.disc.source)continue;
      material.userData.cinematicBlending??=material.blending;
      const desired=cinematic?this.glow:this.disc,blending=cinematic?material.userData.cinematicBlending:THREE.NormalBlending;
      if(texture!==desired||material.blending!==blending){if(sprite)sprite.value=desired;else material.map=desired;material.blending=blending;material.needsUpdate=true;}
    }});
  }
  presentationEvidence(){return {branchComparison:this.branchView?.evidence()??null,flight:this.flight?.evidence()??null,routeCorridors:this.corridors?.evidence()??null,depthShell:this.depthShell?.evidence??null,pathArrows:this.pathGroup.visible&&this.pathNetwork!==false&&!this.scientific,sourceTarget:this.sourceTarget?{key:this.sourceTarget.key,id:this.sourceTarget.id??null,sourceId:this.selected?.id,asOf:this.sourceTarget.asOf,kind:this.sourceTarget.kind,backgroundOpacity:this.watchOpacity()}:null,watchInspection:this.watchInspection&&this.forecastGroup.visible?{key:this.watchInspection.forecast.key,id:this.watchInspection.forecast.id??null,asOf:this.watchInspection.forecast.asOf,sourceId:this.watchInspection.source?.id??null,trace:this.watchInspection.tracing&&this.pathGroup.visible?{km:this.watchInspection.pathKm,legs:this.watchInspection.segments.length}:null,probe:this.watchInspection.probe??null,pathGlyph:this.scientific?null:watchAxis(this.watchInspection.forecast),backgroundOpacity:this.scientific?1:.16}:null,dimmedForDepthInspection:this.selected?.depth>300&&this.xray&&this.watchOpacity()<1?{source:this.selected.id,unlinkedOpacity:this.watchOpacity(),fieldOpacity:this.watchOpacity()}:null,plateTraces:this.plates.visible?this.plates.children.map(mesh=>mesh.userData.plateTrace):[],plateKey:'PB2002 • pink for tagged subduction, blue for other boundary traces',sky:this.stars.visible?'Illustrative star field and dust band':null,plateLabels:this.labelsEnabled!==false,style:this.scientific?'scientific':'cinematic',surfaceMaterial:this.surfaceMaterial.type,sun:this.scientific?null:{mode:this.followTime?'NOAA fractional year approximation':this.twilight?'camera-relative twilight':'fixed studio',utc:this.followTime?this.sunTime:null,...this.sunPoint},imageryWidth:{day:this.cinematicMaterial?.map?.image?.width??null,night:this.night?.image?.width??null,clouds:this.cloudMap?.image?.width??null},clouds:this.clouds.visible,atmosphere:this.atmosphere.visible,halo:this.halo.visible,stars:this.stars.visible,eventColor:markerMode(this),deepBrackets:!this.scientific&&!this.xray&&!this.geology?.section&&!this.geology?.curvedPath,arrivalAnimation:!this.scientific&&!this.reduced?'One symbolic pulse at initial detection during live monitoring or forward replay. No measured wavefront.':'Off',watchOverlap:this.scientific?null:'Overlap reduces unselected watch opacity for legibility. Match scores and target radii are unchanged.',markers:this.scientific?'solid earthquake discs and non-earthquake diamonds with alpha compositing':'spherically shaded magnitude symbols and outlined non-earthquake diamonds',sourceHalos:this.forecastGroup.visible?'Gold rim on earthquakes cited as sources by displayed watches':'Hidden with watch layer',hypothesisField:{comparison:this.fieldReference??null,targetCount:this.field?.material.uniforms.targetCount.value??0,sigma:fieldSigma,style:this.activeFieldMode(),contourLevels:this.activeFieldMode()==='intensity'?[]:[0.25,0.5,0.75],brightnessCycleMs:this.activeFieldMode()==='waves'||this.field?.material.uniforms.shimmer?.value?6000:null,phaseRadians:this.field?.material.uniforms.phase?.value??0,drafts:(this.fieldDrafts??[]).map(({key,center,modelMatch})=>({key,center,modelMatch})),method:this.fieldReference?'Current capped field minus earlier capped field. Orange indicates an increase and cyan a decrease.':'Sum of current draft kernels weighted by model match / 100; frozen overlays are excluded and displayed intensity is capped at one.'},eventTypePolicy:'Surface, X-ray and section markers distinguish provider-classified non-earthquake/unknown events with diamonds. Original classifications are retained in event records.',surfaceAppearance:this.relief?.enabled&&this.relief.colors?'ETOPO elevation colors':'Illustrative day imagery',lighting:this.scientific?'Unlit surface; no night-light, normal-map or specular shading':this.relief?.enabled||this.geology?.section?'Camera-following inspection light plus cinematic scene lighting':'Illustrative day/night composites with directional lighting and static cloud imagery',futureWatches:!!this.futureWatches,forecastAnimation:!this.scientific&&!this.reduced?'Active watch beacons pulse in opacity every 4.5 seconds; fixed target geometry':'Static forecast markers',automaticCameraMotionAllowed:!this.scientific&&!this.reduced};}
  setDepth(value){
    if(this.geology?.section||this.geology?.curvedPath)return;
    this.depthScale=value;this.deepFocus=null;
    const event=this.selected;
    if(event){
      if(this.depthFrame?.comparison&&this.branchView)this.branchView.fit();
      else if(this.depthFrame)this.focusDepth(event);
      if(event.depth*value>R*.96)this.probeFraction=1;
      for(const child of this.selectionGroup.children){
        if(child.userData.inspectionCursor){
          child.position.copy(position(event,Math.max(.04,1-event.depth*(this.probeFraction??1)/R*value)));
        }
        if(child.userData.inspectionDepthLine){
          const endpoint=position(event,Math.max(.04,1-event.depth/R*value));
          child.geometry.attributes.position.setXYZ(1,...endpoint.toArray());
          child.geometry.attributes.position.needsUpdate=true;child.geometry.computeBoundingSphere();
        }
      }
    }
    this.mechanisms?.update();this.setEvents(this.events,this.asOf);
    this.geology?.drawSlabs();this.geology?.updateCaption();
  }
  updateMotion(time,moving){
    // Only sample moving frames. Intentional 4/30 Hz idle draws are free
    // to keep the full glass treatment, even on a slow device.
    const elapsed=time-(this.lastMotion??-Infinity);
    if(moving)this.lastMotion=time;
    this.slowMoves=moving&&elapsed>26&&elapsed<500?(this.slowMoves??0)+1:0;
    const light=!!(this.adaptiveMotion&&(this.slowMoves>=4||this.lightGlass&&(moving||elapsed<200)));
    if(light===!!this.lightGlass)return;
    this.lightGlass=light;
    this.container.ownerDocument.body.classList.toggle('orbit-glass',light);
  }
  frameInterval(now){
    // Navigation, inspection and capture follow the display. Low-frequency
    // glows use wall time, so reducing their redraw rate never slows playback.
    if(this.onRecordingFrame||this.flight?.moving||this.branchView?.playing&&this.branchView.stop===0||this.targetCamera||this.resolvedWatch?.phase>=0||this.deepFocus||this.controls.autoRotate||
       this.routeHighlights?.length||this.geology?.slabFade)return 0;
    if(!this.reduced&&!this.scientific){
      const points=this.points;
      if(this.surfaceMarkers?.inspector?.playing||points?.groupReplay?.pulse&&now-points.groupReplay.started<650)return 1000/30;
      if(points?.visible&&points.userData.hasArrivals&&now-points.userData.started<(points.userData.pulseMs??1650))return 0;
      if(points?.visible&&points.userData.hasHighlights&&points.userData.projection&&this.eventGroup.visible)return 1000/30;
      if(this.sourcePulse?.playing||this.field?.visible&&(this.activeFieldMode()==='waves'&&this.fieldDrafts?.length||this.fieldReference)||
         this.corridors?.group.visible||this.pathGroup.visible&&this.pathGroup.children.some(p=>p.visible&&p.userData.animatedPath)||
         this.forecastGroup.visible&&this.forecastGroup.children.some(p=>p.visible&&p.userData.forecastPulse)||
         this.volcanoActivity?.pulses?.points?.visible||this.nasaVolcanoes?.pulses?.points?.visible||this.weeklyVolcanoes?.pulses?.points?.visible)return 1000/30;
    }
    // Check asynchronous layer loads and source expiry even without DOM input.
    return 250;
  }
  animate(time=performance.now(),frame){
    const spatial=this.spatialView?.active;
    if(this.watchFilm&&!spatial){
      if(!this.paused)this.watchFilm.tick(time);
      return;
    }
    if(!spatial){
      if(this.paused||this.lithosphere?.diving||this.raySectionOpen||this.terrainOpen)return;
      if(this.geology?.preview)this.geology.preview.visible=!this.onRecordingFrame;
      this.corridors?.sync();
      this.flight?.tick(time);
      this.quakeTour?.tick(time);
      this.surfaceMarkers?.inspector?.tick(time);
      const dt=this.lastOrbitTick==null?1/60:Math.min(.1,Math.max(0,(time-this.lastOrbitTick)/1000));
      this.lastOrbitTick=time;
      this.advanceCamera();
      // OrbitControls also integrates drag inertia. Run it before deciding
      // whether to skip a draw so a gesture never waits for an idle tick.
      // Preserve the original inertia at 60 Hz and the same decay per
      // second on slower and high-refresh displays. Pointer events call
      // update independently, so leave their input sensitivity unchanged.
      const damping=this.controls.dampingFactor;
      if(this.controls.enableDamping&&dt>0)this.controls.dampingFactor=1-(1-damping)**(60*dt);
      const moved=this.controls.update(dt);
      if(this.flightCursor){
        const focal=this.container.clientHeight/(2*Math.tan(this.camera.fov*RAD/2));
        this.flightCursor.scale.setScalar(1150*this.flightCursor.position.distanceTo(this.camera.position)/focal);
      }
      this.controls.dampingFactor=damping;
      this.updateMotion(time,moved||this.cameraChanged||this.targetCamera||this.controls.autoRotate);
      this.cameraChanged=false;
      if(!this.targetCamera&&this.depthFrame&&this.depthOffset&&Math.abs(this.camera.position.length()-this.depthOffset.distance)>1e-6)
        this.applyDepthFrame(1);
      const interval=this.frameInterval(time);
      const elapsed=time-this.lastDraw;
      const steady=this.lastDraw!=null&&!this.needsFrame&&!moved&&interval===this.lastInterval;
      if(steady&&elapsed>=0&&elapsed+0.5<interval)return;
      // Carry fractional frame time on displays whose refresh rate is not
      // divisible by 30. Never accumulate catch-up draws after a long stall.
      this.lastDraw=steady&&interval>0&&elapsed<2*interval?this.lastDraw+interval:time;
      this.lastInterval=interval;
      this.needsFrame=false;
    }else{
      this.lastDraw=null;
      this.lastOrbitTick=null;
    }
    this.sourcePulse?.sync(time);
    this.advanceDeepFocus();this.advanceRouteHighlights();this.updateWatchDisplay(time);
    this.geology?.advanceSlabFade();this.stressLayer?.sync();this.relief?.sync();this.slabSurfaces?.sync();
    this.volcanoActivity?.sync();this.weeklyVolcanoes?.sync();this.nasaVolcanoes?.sync();
    this.surfaceMarkers?.update();
    this.updateEventPreview?.();
    const rings=this.points?.children[0];
    if(rings?.userData.arrivals){
      const {started,pulseMs}=this.points.userData;
      const elapsed=performance.now()-started;
      rings.visible=!this.points.groupReplay&&elapsed<pulseMs&&!this.scientific&&!this.reduced&&!this.capturing&&!spatial;
      if(rings.visible)rings.syncArrivalGain();
      rings.material.uniforms.elapsed.value=1.65*elapsed/pulseMs;
    }
    if(spatial){this.updateFieldPin?.();this.spatialView.render(time,frame);return;}
    // Fade the crust during the approach. Keep the X-ray material at its
    // final opacity for exports, scientific views and interrupted flights.
    const reveal=this.deepFocus?.revealSurface&&this.deepFocus.arrival===this.targetCamera||
      this.branchView?.arrival===this.targetCamera;
    if(reveal&&this.targetCamera&&this.cameraMove&&
      !this.scientific&&!this.reduced&&!this.onRecordingFrame){
      const opacity=this.surfaceMaterial.opacity;
      const {start,duration}=this.cameraMove;
      const t=THREE.MathUtils.smootherstep((time-start)/duration,.12,.95);
      this.surfaceMaterial.opacity=THREE.MathUtils.lerp(.99,opacity,t);
      try{this.renderer.render(this.scene,this.camera);}
      finally{this.surfaceMaterial.opacity=opacity;}
    }else this.renderer.render(this.scene,this.camera);
    presentDisplay(this.renderer);
    if(this.onReplayDraw){const reveal=this.onReplayDraw;this.onReplayDraw=null;reveal();}
    this.updateFieldPin?.();
    this.branchView?.update();
    this.focusAnnotation?.update();this.onRecordingFrame?.(performance.now());this.updateGlobeLabels();
    this.reportDisplay?.(time);
  }
  updateGlobeLabels(){
    const camera=this.camera,show=this.labelsEnabled!==false&&this.plates.visible&&!this.xray&&!this.geology?.section;
    const sun=show&&this.sunDisc?.visible?this.localSun.value:null;
    if(this.labelView?.equals(camera.matrixWorld)&&this.labelProjection.equals(camera.projectionMatrix)&&
      this.showPlateLabels===show&&(sun?this.labelSun?.equals(sun):!this.labelSun))return;
    this.labelSun=sun?(this.labelSun??new THREE.Vector3()).copy(sun):null;
    (this.labelView??=new THREE.Matrix4()).copy(camera.matrixWorld);
    (this.labelProjection??=new THREE.Matrix4()).copy(camera.projectionMatrix);
    this.showPlateLabels=show;
    const width=this.container.clientWidth,height=this.container.clientHeight;
    const solar=sun&&sun.dot(camera.position)<0&&camera.position.clone().cross(sun).length()>.96
      ?camera.position.clone().add(sun).project(camera):null;
    for(const {el,p} of this.labelPoints){
      const v=p.clone().project(camera);
      const x=(v.x*.5+.5)*width,y=(-v.y*.5+.5)*height;
      const bounds=this.labelBounds??{left:0,right:width,top:0,bottom:height};
      const margin=this.mobile?52:67;
      const glare=solar&&Math.abs(solar.x-v.x)*width<2*margin&&Math.abs(solar.y-v.y)*height<40;
      const visible=show&&!glare&&p.dot(camera.position)>1.32&&x>bounds.left+margin&&x<bounds.right-margin&&y>bounds.top+20&&y<bounds.bottom-20;
      if(el.hidden===visible)el.hidden=!visible;
      if(visible)el.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
    }
    if(this.coordinates){
      const p=camera.position.clone().normalize();
      const text=`${(Math.asin(p.y)/RAD).toFixed(1)}° LAT / ${(Math.atan2(-p.z,p.x)/RAD).toFixed(1)}° LON`;
      if(this.coordinates.textContent!==text)this.coordinates.textContent=text;
    }
  }
}
