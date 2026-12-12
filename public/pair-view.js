import * as THREE from 'three';
import {surfaceVector,SECTION_EARTH_KM as R} from './section-geometry.js';
import {sceneBitmap} from './scene-bitmap.js';

const position=p=>new THREE.Vector3(...surfaceVector(p));
const w=960,h=476;
function circle(point,radiusKm){
 const center=position(point),east=new THREE.Vector3(-Math.sin(point.lon*Math.PI/180),0,-Math.cos(point.lon*Math.PI/180));
 const north=center.clone().cross(east);
 const angle=radiusKm/R,ring=[];
 for(let i=0;i<=128;i++){
   const t=i*Math.PI/64;
   ring.push(center.clone().multiplyScalar(Math.cos(angle))
     .addScaledVector(east,Math.sin(angle)*Math.cos(t)).addScaledVector(north,Math.sin(angle)*Math.sin(t)));
 }
 return {ring,north,center};
}
function frame(row,radiusKm,tilt,compare){
 const {ring,north,center}=circle(row.center,radiusKm);
 const alternative=compare?circle(row.sources[1],radiusKm).ring:[];
 const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,6);
 camera.position.copy(center).multiplyScalar(3).addScaledVector(north,tilt?-3:0);
 camera.up.copy(north);
 camera.lookAt(center);
 camera.updateMatrixWorld();
 const bounds=new THREE.Box3().setFromPoints([...ring,...alternative,...row.sources.map(position)]
   .map(v=>v.clone().applyMatrix4(camera.matrixWorldInverse)));
 return {camera,ring,alternative,bounds};
}

// Equal orthographic scale, with each camera looking at its own geodesic midpoint.
// Only the day markers change while playing, so cache the two WebGL passes.
export function pairView(earth,canvases,rows,radiusKm,tilt,compare=false){
 const frames=rows.map(row=>frame(row,radiusKm,tilt,compare));
 const half=Math.max(...frames.map(({bounds})=>{
   const size=bounds.getSize(new THREE.Vector3());
   return Math.max(size.x*h/w,size.y)*.68;
 }));
 const paint=frames.map(({camera,ring,alternative,bounds},index)=>{
   const canvas=canvases[index],row=rows[index],ctx=canvas.getContext('2d');
   canvas.width=w;canvas.height=h;
   const {x,y}=bounds.getCenter(new THREE.Vector3());
   camera.left=x-half*w/h;camera.right=x+half*w/h;camera.top=y+half;camera.bottom=y-half;
   camera.updateProjectionMatrix();
   function xy(v){
     const p=v.clone().project(camera);
     return [(1+p.x)*w/2,(1-p.y)*h/2];
   }
   const base=earth?.relief?.originalMaterial??earth?.cinematicMaterial;
   if(base?.map?.image&&!earth.renderer.getContext().isContextLost()){
     const scene=new THREE.Scene();
     const material=new THREE.MeshPhongMaterial({map:base.map,normalMap:base.normalMap,normalScale:new THREE.Vector2(.6,.6),shininess:8,specular:0x030609});
     if(earth.oceanDepth?.value)material.onBeforeCompile=shader=>{
       shader.uniforms.bathymetry=earth.oceanDepth;
       shader.fragmentShader='uniform sampler2D bathymetry;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
         #include <map_fragment>
         vec4 cell=texture2D(bathymetry,vMapUv);
         vec3 slope=cell.gba-128./255.;
         float hill=dot(normalize(vec3(-4.*slope.xy,1.)),vec3(-.64,.6,.48));
         float delta=texture2D(bathymetry,vMapUv,3.).r-cell.r;
         float relief=clamp(.44+hill+1.4*slope.z+delta*2.,.22,2.3);
         vec3 sea=mix(vec3(.008,.18,.225),vec3(.0009,.008,.036),smoothstep(.02,.56,cell.r));
         sea+=vec3(.004,.032,.057)*max(0.,relief-.72);
         diffuseColor.rgb=mix(diffuseColor.rgb*1.45,sea,smoothstep(.0,.025,cell.r))*relief;
       `);
     };
     const sun=new THREE.DirectionalLight(0xfff2e1,3.2);
     sun.position.set(-1,2,3).applyQuaternion(camera.quaternion);
     scene.add(new THREE.Mesh(earth.relief?.originalGeometry??earth.surface.geometry,material),sun,new THREE.AmbientLight(0x77bdff,1.1));
     try{sceneBitmap(earth.renderer,canvas,scene,camera);}
     finally{material.dispose();}
   }else{
     ctx.fillStyle='#0a2033';ctx.fillRect(0,0,w,h);
     ctx.fillStyle='#bee0f8';ctx.font='22px system-ui';ctx.fillText('Geometry only',22,36);
   }
   const shade=ctx.createRadialGradient(w/2,h/2,h*.12,w/2,h/2,w*.58);
   shade.addColorStop(0,'#0010220c');shade.addColorStop(1,'#010916ce');
   ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
   function line(points,color,fill){
     ctx.beginPath();
     for(const v of points)ctx.lineTo(...xy(v));
     if(fill){ctx.fillStyle=fill;ctx.fill();}
     ctx.shadowColor=color;ctx.shadowBlur=14;ctx.strokeStyle=color;ctx.lineWidth=3;ctx.stroke();
     ctx.shadowBlur=0;
   }
   line(ring,'#55e9ff','#26ceff21');
   if(compare)line(alternative,'#ffb870','#ffab6615');
   const [a,b]=row.sources.map(position);
   ctx.setLineDash([11,9]);
   line(Array.from({length:65},(_,i)=>a.clone().lerp(b,i/64).normalize()),'#ffffff');
   ctx.setLineDash([]);
   function pin(e,color,label){
     const [x,y]=xy(position(e));
     ctx.save();ctx.translate(x,y);
     ctx.shadowColor=color;ctx.shadowBlur=22;ctx.strokeStyle=color;ctx.lineWidth=3;
     ctx.beginPath();ctx.arc(0,0,label?25:15,0,2*Math.PI);ctx.stroke();
     ctx.beginPath();ctx.arc(0,0,label?18:8,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
     if(label){
       ctx.font='bold 23px system-ui';ctx.fillStyle='#03111b';ctx.textAlign='center';ctx.textBaseline='middle';
       ctx.fillText(label,0,0);
     }
     ctx.restore();
   }
   pin(row.center,'#77eaff');
   row.sources.forEach((e,i)=>pin(e,'#ffbd70',i?'B':'A'));
   if(!index)return;
   const bitmap=ctx.getImageData(0,0,w,h);
   return days=>{
     ctx.putImageData(bitmap,0,0);
     for(const {example:e,sourceExample:b} of days){
       if(e)pin(e,e.inBand?'#6cffe0':'#c6c9fc');
       if(compare&&b)pin(b,b.id===e?.id?'#efcaff':'#ffae58');
     }
   };
 });
 return paint[1];
}
