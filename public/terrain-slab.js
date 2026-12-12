import * as THREE from 'three';
import {compareSlabDepth} from './slab-surface-geometry.js';
import {localSlabMesh,terrainSlabBounds} from './terrain-slab-geometry.js';

export function slabSurface(data,width,bottom,interval,sign=0){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(data.positions,3));
 geometry.setAttribute('deviation',new THREE.BufferAttribute(data.sd,1));
 geometry.setIndex(new THREE.BufferAttribute(sign?data.boundsIndices:data.indices,1));
 const material=new THREE.ShaderMaterial({
   uniforms:{bound:{value:sign},halfSpan:{value:width/2},floorKm:{value:bottom},cut:{value:width/2},interval:{value:interval}},
   transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,
   vertexShader:`
    attribute float deviation;
    uniform float bound;
    varying vec3 local;
    void main(){
      local=position;
      if(bound!=0.)local.y-=bound*deviation;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
    }`,
   fragmentShader:`
    uniform float bound;
    varying vec3 local;
    uniform float halfSpan,floorKm,cut,interval;
    void main(){
      float depth=-local.y;
      float edge=min(halfSpan-abs(local.x),min(local.z+halfSpan,floorKm-depth));
      float front=cut-local.z;
      float pixels=max(.00001,fwidth(front));
      float dz=max(.00001,fwidth(depth));
      vec3 normal=normalize(cross(dFdx(local),dFdy(local)));
      float light=abs(dot(normal,normalize(vec3(-.55,1.,.45))));
      if(min(edge,front)<0.)discard;
      float t=clamp(depth/floorKm,0.,1.);
      vec3 tint=mix(vec3(.08,.96,.98),vec3(.16,.42,1.),smoothstep(.03,.54,t));
      tint=mix(tint,vec3(.85,.36,1.),smoothstep(.48,1.,t));
      float dist=abs(fract(depth/interval+.5)-.5)*interval;
      float line=(1.-smoothstep(.18,1.1,dist/dz))*(1.-smoothstep(.16,.5,dz/interval));
      float lip=1.-smoothstep(.75,2.65,front/pixels);
      tint=tint*(.54+.54*light)+vec3(.35,.58,.64)*line;
      tint=mix(tint,vec3(1.,.82,.45),lip);
      gl_FragColor=bound==0.?vec4(tint,.48+.35*line+.49*lip):
        vec4(.54,.9,1.,.14+.75*lip);
    }`
 });
 material.forceSinglePass=true;
 const mesh=new THREE.Mesh(geometry,material);
 mesh.renderOrder=1.2-sign*.05;
 return mesh;
}

export function terrainSlab({scene,source,center,plan,bottom,signal,find,render,cutoff,regionId,fromPreview}){
 const button=find('[data-slab]'),panel=find('.local-slab');
 if(!source||center.fault)return;
 button.hidden=false;
 const select=panel.querySelector('select'),note=panel.querySelector('output');
 const label=panel.querySelector('small'),boundsButton=panel.querySelector('button');
 const envelope=[];
 let data;
 boundsButton.onclick=()=>{
   const on=boundsButton.getAttribute('aria-pressed')!=='true';
   if(on&&!envelope.length)for(const sign of [1,-1]){
     const bound=slabSurface(data,plan.width,bottom,interval,sign);
     bound.material.uniforms.cut=mesh.material.uniforms.cut;
     scene.add(bound);envelope.push(bound);
   }
   for(const surface of envelope)surface.visible=on;
   boundsButton.setAttribute('aria-pressed',String(on));
   describe();render();
 };
 const interval=bottom>300?50:bottom>120?20:bottom>50?10:5;
 const pin=new THREE.Mesh(new THREE.OctahedronGeometry(1),new THREE.MeshBasicMaterial({
   color:0xffde83,transparent:true,depthWrite:false,depthTest:false
 }));
 const guide=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),
   new THREE.LineDashedMaterial({color:0xffda76,transparent:true,depthWrite:false,depthTest:false}));
 pin.renderOrder=3.3;guide.renderOrder=3.2;guide.frustumCulled=false;
 pin.visible=guide.visible=false;scene.add(pin,guide);
 let mesh,cells,region,options,request=0,cut=plan.width/2,hit,active=false,later=false;
 function describe(){
   pin.visible=guide.visible=false;
   if(!active||!mesh)return;
   const row=hit?.row??center;
   const point=hit??{x:0,z:0};
   const visible=point.z<=cut+1e-7;
   const result=compareSlabDepth(region,cells,{...row,type:'earthquake',depth:row.depth??0});
   const name=hit?'Picked quake':center.cluster||center.volcano?'Center':'Epicenter';
   if(!result){
     note.textContent=name+' · No complete depth and uncertainty cell here.';
     return;
   }
   const {depthKm,sdKm,signedOffsetKm}=result;
   const inside=depthKm<=bottom;
   const event=hit||row.type==='earthquake';
   const offset=Math.abs(signedOffsetKm);
   const delta=event?(offset<.05?' · Same depth to 0.1 km':' · Quake '+offset.toFixed(1)+' km '+(signedOffsetKm>0?'deeper':'shallower')):'';
   note.textContent=name+' · Slab '+depthKm.toFixed(1)+' km ± '+sdKm.toFixed(1)+' km (1 SD)'+delta+
     (event&&boundsButton.getAttribute('aria-pressed')==='true'?(result.withinEnvelope?' · Within ±1 SD':' · Outside ±1 SD'):'')+
     (!visible?' · Outside cut':!inside?' · Below block':'');
   pin.visible=visible&&inside;
   pin.position.set(point.x,-depthKm,point.z);
   guide.visible=pin.visible&&!!event&&offset>.01;
   if(guide.visible){
     const attr=guide.geometry.attributes.position;
     attr.setXYZ(0,point.x,-row.depth,point.z);attr.setXYZ(1,point.x,-depthKm,point.z);
     attr.needsUpdate=true;
     guide.material.dashSize=guide.material.gapSize=offset/18;
     guide.computeLineDistances();
   }
 }
 function clear(){
   for(const surface of [mesh,...envelope])if(surface){
     scene.remove(surface);surface.geometry.dispose();surface.material.dispose();
   }
   envelope.length=0;data=null;
   boundsButton.hidden=true;boundsButton.setAttribute('aria-pressed','false');
   mesh=cells=region=null;
   pin.visible=guide.visible=false;
 }
 async function load(){
   const id=++request;
   const stale=()=>signal.aborted||id!==request;
   clear();label.textContent='';note.textContent='Checking USGS Slab2 grids…';render();
   try{
     if(!options){
       const meta=await source.manifest();
       if(stale())return;
       later=Date.parse(meta.source.receivedAt)>cutoff;
       options=slabOptions(meta,center,plan.width);
       select.replaceChildren(...options.map(({r})=>new Option(r.name,r.id)));
       if(regionId&&options.some(({r})=>r.id===regionId))select.value=regionId;
       select.hidden=options.length<2;
     }
     if(!options.length){note.textContent='No regional Slab2 grid near this block.';return;}
     const {r,bounds}=options[select.selectedIndex];
     note.textContent='Verifying '+r.name+' grid…';
     const grid=await source.readGrid(r);
     if(stale())return;
     data=localSlabMesh(r,grid,bounds,plan,bottom);
     label.textContent=r.name+' · USGS Slab2 · Regular grid'+(later?' · Received after cutoff':'');
     if(!data.indices.length){
       note.textContent='No complete surface in this block.'+(options.length>1?' Try another region.':'');
       return;
     }
     boundsButton.hidden=!data.boundsIndices.length;
     cells=grid;region=r;mesh=slabSurface(data,plan.width,bottom,interval);
     mesh.material.uniforms.cut.value=cut;scene.add(mesh);
     label.textContent+=' · '+interval+' km contours · Gold marks the cut and model depth';
     describe();render();
   }catch(error){
     if(!stale())note.textContent=error.message;
   }
 }
 function toggle(on){
   active=on;panel.hidden=!on;button.setAttribute('aria-pressed',String(on));
   if(on)void load();
   else{request++;clear();render();}
 }
 select.onchange=load;button.onclick=()=>toggle(!active);
 // A click can precede the preview's optional Slab2 download. Resolve the
 // same central region without delaying terrain or overriding manual choices.
 if(fromPreview&&crypto.subtle&&!navigator.connection?.saveData){
   source.manifest().then(meta=>{
     if(signal.aborted||request||!(Date.parse(meta.source.receivedAt)<=cutoff))return;
     const option=slabOptions(meta,center,plan.width).find(({r,bounds})=>regionId?r.id===regionId:bounds.central);
     if(!option)return;
     regionId=option.r.id;
     toggle(true);
   }).catch(()=>{}); // Terrain remains available when the optional grid is offline.
 }
 return {
   scale(pixels){pin.scale.setScalar(6/pixels);},
   move(z){
     const target=hit?.z??0,wasInside=target<=cut+1e-7;
     cut=z;
     if(mesh)mesh.material.uniforms.cut.value=z;
     if(wasInside!==(target<=cut+1e-7))describe();
   },
   pick(point){if(hit!==point){hit=point;describe();}},
   reset(){if(active)toggle(false);else request++;}
 };
}

export function slabOptions(meta,center,width){
 return meta.regions.map(r=>({r,bounds:terrainSlabBounds(r,center,width)}))
   .filter(o=>o.bounds).sort((a,b)=>Number(b.bounds.central)-Number(a.bounds.central));
}
