import {curvedCoordinates} from './curved-section.js';
import * as THREE from 'three';
import {makeSection,sectionCoordinates,sectionVector,sectionSlabs,cutawayNormals} from './section-geometry.js';
import {setupSectionTools} from './section-tools.js';
const R=6371.0088,RAD=Math.PI/180;
function xyz(lat,lon,radius=1){return new THREE.Vector3(radius*Math.cos(lat*RAD)*Math.cos(lon*RAD),radius*Math.sin(lat*RAD),-radius*Math.cos(lat*RAD)*Math.sin(lon*RAD));}
const colorAt=depth=>new THREE.Color().setHSL(.48+Math.min(700,depth)/700*.3,.6,.6);

// Schematic shading follows radius in the cut plane. Only the mesh boundaries
// encode layer depths. The texture is deliberately absent in Scientific view.
function sectionFace(earth,layer,index,side){
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,toneMapped:false,
    uniforms:{
      base:{value:new THREE.Color(layer.color)},layer:{value:index},
      shade:{value:side ? .57 : 1},scientific:{value:earth.scientific}
    },
    vertexShader:`
      varying vec2 plane;
      void main(){
        plane=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      varying vec2 plane;
      uniform int layer;
      uniform float shade;
      uniform vec3 base;
      uniform bool scientific;
      float hash(vec2 p){
        vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        float r=length(plane);
        vec3 color=base;
        if(!scientific){
          float mantle=1.0-2900.0/6371.0088;
          float inner=1.0-5120.0/6371.0088;
          float crust=1.0-35.0/6371.0088;
          vec2 q=vec2(r*19.0,plane.y*5.0+plane.x*3.0);
          float grain=noise(plane*7.0)+0.55*noise(q*3.0)+0.24*noise(q*12.0);
          if(layer==0){
            color=mix(vec3(1.0,.92,.60),vec3(1.0,.51,.085),smoothstep(.0,inner,r));
          }else if(layer==1){
            float t=(r-inner)/(mantle-inner);
            color=mix(vec3(1.0,.39,.034),vec3(.38,.04,.008),t);
            color+=vec3(.85,.39,.08)*exp(-abs(r-inner)*48.0);
          }else if(layer==2){
            float t=(r-mantle)/(crust-mantle);
            color=mix(vec3(.22,.041,.028),vec3(.012,.042,.083),smoothstep(.0,.86,t));
            color+=vec3(.59,.14,.012)*exp(-abs(r-mantle)*42.0);
            color+=vec3(.035,.12,.16)*exp(-abs(r-crust)*26.0);
          }else color=vec3(.46,.69,.72);
          color*=.68+.39*grain;
          if(layer==2){
            // Fine, irregular rock shading at profile zoom. No inferred
            // fault, slab, temperature or pressure values enter this pass.
            float fleck=noise(plane*510.)+.48*noise(plane*1310.);
            float folded=noise(vec2(plane.y*70.,r*340.+grain*8.));
            color*=.58+.29*fleck+.41*folded;
            color+=vec3(.11,.044,.018)*pow(folded,4.)*fleck;
          }
          color+=vec3(.5,.23,.04)*exp(-abs(r-mantle)*240.0);
          color+=vec3(.18,.37,.52)*exp(-abs(r-crust)*295.0);
          color*=.76+.24*smoothstep(.0,.13,abs(plane.x));
        }
        gl_FragColor=vec4(color*shade,1.0);
        #include <colorspace_fragment>
      }`
  });
  return material;
}

export class Geology {
  constructor(earth,getContext=()=>null){
    this.earth=earth;this.getContext=getContext;earth.geology=this;this.section=false;this.cutawayMode='wedge';this.hemisphereSide=1;this.slabsEnabled=false;this.features=null;
    this.slabGroup=new THREE.Group();this.cap=new THREE.Group();earth.scene.add(this.slabGroup,this.cap);this.cap.visible=false;
    earth.renderer.localClippingEnabled=true;
    this.normal=new THREE.Vector3(0,0,1);
    this.caption=document.createElement('div');this.caption.className='geology-caption slab-caption';this.caption.hidden=true;document.querySelector('#workspace').appendChild(this.caption);
    document.querySelector('#xray-toggle').insertAdjacentHTML('afterend','<button id="section-toggle" aria-label="Geological cutaway" aria-pressed="false">◐ <span>Cutaway</span></button><button id="slabs-toggle" aria-label="Slab2 depth contours" aria-pressed="false">≋ <span>Slabs</span></button>');
    document.querySelector('#section-toggle').onclick=()=>this.section?this.exitCutaway():this.setSection(true,earth.selected??{lat:-22,lon:-177});
    document.querySelector('#slabs-toggle').onclick=async()=>{
      const button=document.querySelector('#slabs-toggle');button.disabled=true;
      try{
        const enabled=!this.slabsEnabled;
        await this.load();this.slabsEnabled=enabled;
        if(enabled&&!this.section&&!this.curvedPath)earth.setXray(true);
        this.drawSlabs();this.updateCaption();
        document.querySelector('#event-section')?.drawSection?.();
      }
      catch(e){this.caption.hidden=false;this.caption.textContent=e.message;}
      finally{button.disabled=false;}
    };
    setupSectionTools(this);
  }
  async load(){
    if(this.features)return;
    if(this.loading)return this.loading;
    this.caption.hidden=false;this.caption.textContent='Loading sourced USGS Slab2 contours…';
    this.loading=(async()=>{
      const response=await fetch('/assets/slab2-depth.json');if(!response.ok)throw new Error('Slab2 dataset unavailable. Run node scripts/setup-geology.mjs.');
      const data=await response.json();if(!Array.isArray(data.features)||!data.provenance)throw new Error('Invalid Slab2 dataset');
      this.features=data.features;this.provenance=data.provenance;
    })();
    try{await this.loading;}finally{this.loading=null;this.updateCaption();}
  }
  updateCaption(){
    for(const [id,value] of [['section-toggle',this.section],['slabs-toggle',this.slabsEnabled]]){const b=document.querySelector('#'+id);b.classList.toggle('active',value);b.setAttribute('aria-pressed',String(value));}
    if(this.curvedPath){this.caption.hidden=false;this.caption.innerHTML=`<strong>CURVED OBSERVATION PROFILE · TRUE DEPTH</strong><span>${this.curvedPath.segments.length} segments · ±${this.curvedPath.halfWidthKm} km · points projected onto path</span><small>Yellow line: selected path, not a fault or pressure route.${this.slabsEnabled?' Amber squares: projected Slab2 contour vertices.':''}</small><button class="secondary" id="curved-configure">Inspect curved profile</button><button class="secondary" id="curved-clear">Exit curved profile</button>`;this.caption.querySelector('#curved-configure').onclick=()=>this.openTools();this.caption.querySelector('#curved-clear').onclick=()=>this.clearCurvedSection(true);return;}
    this.caption.hidden=!this.section&&!this.slabsEnabled;
    this.caption.innerHTML=this.section?`<strong>${this.cutawayMode==='hemisphere'?'HEMISPHERE CUTAWAY':'OBLIQUE CUTAWAY'} · TRUE DEPTH</strong><span>${this.sectionEvents?.length??0} catalog ${(this.sectionEvents?.length===1)?'event':'events'} projected · ${this.frame.bearing.toFixed(1)}° bearing · ±${this.frame.halfWidthKm} km</span><span class="section-legend"><i style="background:#56666a"></i>Mantle <i style="background:#c18b42"></i>Outer core <i style="background:#edcf8d"></i>Inner core</span><small>${this.locked?'Fixed corridor.':'Follows selected event.'} Reference layers; uniform 35 km crust is schematic.${this.earth.lithosphere?.metadata&&this.earth.lithosphere.enabled.some(Boolean)?' LITHO1.0 section bands: '+(this.earth.lithosphere.enabled[0]?'teal mantle lid; ':'')+(this.earth.lithosphere.enabled[1]?'amber asthenosphere; ':'')+'static model.':''}${this.crustProfile?' CRUST1.0 sampled-column overlay · 1° source cells · true depth.':''}</small><button class="secondary" id="section-configure">Configure & inspect section</button>`:`<strong>USGS SLAB2 · ${this.features?.length??0} DEPTH CONTOURS</strong><span>Published slab geometry model · Hayes et al., 2018</span><small>Not a measured slab boundary. Depth scale ${this.earth.depthScale}×.</small>`;
    this.caption.querySelector('#section-configure')?.addEventListener('click',()=>this.openTools());
    if(this.section){
      if(this.frame.lengthKm<=3000){
        const configure=this.caption.querySelector('#section-configure');
        configure.textContent='Configure';
        const focus=document.createElement('button');
        focus.className='secondary';focus.id='section-fit';
        focus.textContent=this.earth.depthFrame?.section?'Whole Earth':'Fit profile';
        focus.onclick=()=>this.focusProfile(!this.earth.depthFrame?.section);
        configure.before(focus);
      }
      const exit=document.createElement('button');
      exit.className='secondary';exit.textContent='Exit cutaway';
      exit.onclick=()=>{this.exitCutaway();this.earth.renderer.domElement.focus({preventScroll:true});};
      this.caption.append(exit);
    }
    document.querySelector('#view-label').textContent=this.section?'GEOLOGICAL SECTION':this.earth.xray?'SUBSURFACE · X-RAY':'ORBITAL VIEW';
  }
  clearPreview(){
    if(!this.preview)return;
    const e=this.earth;
    e.clear(this.preview);
    this.preview.removeFromParent();
    this.previewOwner?.endGuide?.();
    this.preview=this.previewOwner=this.previewFrame=this.previewPick=null;
    if(e.depthFrame?.guide){
      e.targetCamera=null;e.cameraMove=null;
      e.resetDepthFrame();
    }
    e.needsFrame=true;
  }
  previewProfile(frame,refit=false){
    const e=this.earth;
    this.previewFrame=frame;
    // A spherical strip with constant cross-track width. Follow the same
    // great circle and normal as the profile membership and cutaway.
    const rows=8,cols=64,stride=cols+1;
    if(!this.preview){
      const group=this.preview=new THREE.Group();
      e.scene.add(group);
      const mesh=new THREE.BufferGeometry(),triangles=[];
      mesh.setAttribute('position',new THREE.BufferAttribute(new Float32Array((rows+1)*stride*3),3));
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const p=j*stride+i;
        triangles.push(p,p+1,p+stride,p+1,p+stride,p+stride+1);
      }
      mesh.setIndex(triangles);
      const surface=new THREE.Mesh(mesh,new THREE.MeshBasicMaterial({
        color:0x50f0ee,side:THREE.DoubleSide,transparent:true,opacity:.18,depthWrite:false,forceSinglePass:true
      }));
      surface.renderOrder=3;group.add(surface);
      // Keep the same GPU buffers while dragging the profile.
      const trace=(paths,color,alpha)=>{
        const ribbon=e.ribbon(paths.map(path=>path.map(()=>new THREE.Vector3())),color,alpha);
        ribbon.userData.paths=paths;ribbon.renderOrder=4;
        group.add(ribbon);
      };
      const across=i=>Array.from({length:rows+1},(_,j)=>j*stride+i);
      const along=j=>Array.from({length:stride},(_,i)=>j*stride+i);
      trace([along(0),along(rows)],0x57fffa,.96);
      trace([along(rows/2)],0xf0ffff,1);
      trace([across(0)],0x64ffbe,1);
      trace([across(cols),[cols-3+stride*2,cols+stride*4,cols-3+stride*6]],0xffba5c,1);
    }
    const [surface,...lines]=this.preview.children;
    const points=surface.geometry.attributes.position;
    const n=new THREE.Vector3().fromArray(frame.normal),v=new THREE.Vector3();
    for(let i=0;i<=cols;i++){
      const axis=new THREE.Vector3().fromArray(sectionVector(frame.lengthKm*(i/cols-.5),0,frame));
      for(let j=0;j<=rows;j++){
        const t=(j*2/rows-1)*frame.halfWidthKm/R;
        v.copy(axis).multiplyScalar(Math.cos(t)).addScaledVector(n,Math.sin(t)).multiplyScalar(1.004);
        e.relief?.liftVector(v);
        points.setXYZ(j*stride+i,v.x,v.y,v.z);
      }
    }
    points.needsUpdate=true;surface.geometry.computeBoundingSphere();
    const prev=new THREE.Vector3(),next=new THREE.Vector3();
    for(const mesh of lines){
      const {position,along}=mesh.geometry.attributes;
      let index=0;
      for(const path of mesh.userData.paths)for(let i=0;i<path.length;i++){
        next.fromBufferAttribute(points,path[Math.min(path.length-1,i+1)]);
        next.sub(prev.fromBufferAttribute(points,path[Math.max(0,i-1)])).normalize();
        for(let j=0;j<2;j++,index++){
          position.copyAt(index,points,path[i]);along.setXYZ(index,next.x,next.y,next.z);
        }
      }
      position.needsUpdate=along.needsUpdate=true;
      mesh.geometry.computeBoundingSphere();
    }
    if(refit)this.fitPreview();
    e.needsFrame=true;
  }
  fitPreview(){
    const e=this.earth,frame=this.previewFrame;
    const {left,right,top,bottom}=e.labelBounds,view=e.container.getBoundingClientRect();
    const card=this.previewOwner.closest('#selection').getBoundingClientRect();
    let l=left,r=right,t=top,b=bottom;
    if(card.top-view.top>(top+bottom)/2)b=Math.min(b,card.top-view.top);
    else if(card.right-view.left<(left+right)/2)l=Math.max(l,card.right-view.left);
    else if(card.left-view.left>(left+right)/2)r=Math.min(r,card.left-view.left);
    const focal=e.container.clientHeight/(2*Math.tan(e.camera.fov*RAD/2));
    const half=Math.max(48,Math.min(r-l,b-t)*.41);
    // Fit the swept extent so turning the slider never moves the camera.
    const span=Math.hypot(frame.lengthKm/2,500)/R;
    const distance=Math.min(e.controls.maxDistance,Math.max(1.24,1.025+focal*span/half));
    const depthFrame={guide:true,event:e.selected,shiftX:(left+right-l-r)/2,shiftY:(top+bottom-t-b)/2};
    e.focus(frame,distance,false,{regional:true,depthFrame});
  }
  focusProfile(close=true){
    if(!this.section)return;
    const e=this.earth,frame=this.frame;
    const radial=new THREE.Vector3().fromArray(frame.radial);
    const normal=this.normal.clone().multiplyScalar(this.hemisphereSide);
    const axis=radial.clone().multiplyScalar(close ? 1.52 : 2.6).addScaledVector(normal,close?1:1.3).normalize();
    const button=this.caption.querySelector('#section-fit');
    if(button)button.textContent=close?'Whole Earth':'Fit profile';
    let distance=e.baseDistance*1.06,depthFrame=null;
    if(close){
      // Use the same perspective lens shift as the deep-event ruler.
      // Fit both ends of the curved profile and its interior, including
      // the upper mantle, within the space left by the inspector.
      const {left,right,top,bottom}=e.labelBounds;
      const focal=e.container.clientHeight/(2*Math.tan(e.camera.fov*RAD/2));
      const side=new THREE.Vector3(axis.z,0,-axis.x);
      if(side.lengthSq()<1e-12)side.set(1,0,0);
      const up=new THREE.Vector3().crossVectors(axis,side.normalize());
      const radius=1-(this.sectionEvents??[]).reduce((max,row)=>Math.max(max,row.depth),700)/R;
      const z=radial.dot(axis);
      depthFrame={section:frame,radius,z,x:radial.dot(side)*focal*.5,y:-radial.dot(up)*focal*.5};
      const samples=[];
      for(let i=-8;i<=8;i++){
        for(const depth of [-10,(1-radius)*R]){
          const v=new THREE.Vector3().fromArray(sectionVector(frame.lengthKm*i/16,depth,frame));
          samples.push({x:v.dot(side)*focal,y:-v.dot(up)*focal,z:v.dot(axis)});
        }
      }
      let near=e.controls.minDistance,far=distance;
      for(let i=0;i<18;i++){
        const d=(near+far)/2,ratio=1/(d-z)+radius/(d-radius*z);
        const fits=samples.every(p=>Math.abs(p.x/(d-p.z)-depthFrame.x*ratio)<(right-left)*.40&&
          Math.abs(p.y/(d-p.z)-depthFrame.y*ratio)<(bottom-top)*.40);
        if(fits)far=d;else near=d;
      }
      distance=far;
    }
    e.focus({lat:Math.asin(axis.y)/RAD,lon:Math.atan2(-axis.z,axis.x)/RAD},distance,false,{regional:true,depthFrame});
  }
  exitCutaway(){
    const earth=this.earth;
    const event=earth.selected&&earth.events.find(e=>e.id===earth.selected.id);
    this.setSection(false);
    if(event)earth.selectEvent(event,{autoDepth:false});
  }
  setSection(value,anchor){
    this.clearPreview();
    const earth=this.earth;
    if(this.crustGroup){earth.clear(this.crustGroup);this.crustGroup.removeFromParent();this.crustGroup=null;}this.crustProfile=null;
    if(value){this.clearCurvedSection?.(true);earth.onExternalFocus?.();earth.spatialLayer?.clear();}
    earth.clear(earth.selectionGroup);
    if(value){
      if(!this.section){
        this.previous={xray:earth.xray,depth:earth.depthScale,clouds:earth.clouds.visible,atmosphere:earth.atmosphere.visible,grid:earth.grid.visible,field:earth.field.visible,paths:earth.pathGroup.visible,forecasts:earth.forecastGroup.visible};
        earth.setXray(false);
      }
      this.section=true;this.anchor=anchor??this.anchor??{lat:-22,lon:-177};
      this.frame=makeSection({...this.anchor,bearing:this.bearing??0,lengthKm:this.lengthKm??6000,halfWidthKm:this.halfWidthKm??100});
      this.normal.fromArray(this.frame.normal);
      const radial=new THREE.Vector3().fromArray(this.frame.radial),tangent=new THREE.Vector3().fromArray(this.frame.tangent);
      this.planes=cutawayNormals(this.frame,this.cutawayMode,this.hemisphereSide).map(n=>new THREE.Plane(new THREE.Vector3().fromArray(n),0));
      earth.surfaceMaterial.clippingPlanes=this.planes;earth.surfaceMaterial.clipIntersection=true;earth.surfaceMaterial.needsUpdate=true;
      earth.plates.traverse(child=>{if(child.material){child.material.clippingPlanes=this.planes;child.material.clipIntersection=true;child.material.needsUpdate=true;}});
      earth.depthScale=1;earth.clouds.visible=false;earth.atmosphere.visible=false;earth.grid.visible=false;earth.field.visible=false;earth.pathGroup.visible=false;earth.forecastGroup.visible=false;
      // Capped central planes expose a radial wedge or one hemisphere. Layer radii are schematic.
      earth.clear(this.cap);
      const layers=[{a:0,b:(R-5120)/R,color:0xedcf8d},{a:(R-5120)/R,b:(R-2900)/R,color:0xc18b42},{a:(R-2900)/R,b:(R-35)/R,color:0x56666a},{a:(R-35)/R,b:1,color:0xabc3bc}];
      const hemisphere=this.cutawayMode==='hemisphere',sweep=hemisphere?2*Math.PI:Math.PI;
      const removed=this.normal.clone().multiplyScalar(this.hemisphereSide);
      const faces=[[radial,this.normal,removed]];
      if(!hemisphere)faces.push([removed,radial.clone().multiplyScalar(-this.hemisphereSide),radial]);
      let faceIndex=0;
      for(const [x,z,offset] of faces){
        const face=new THREE.Group();
        for(const [i,l] of layers.entries()){
          const mesh=new THREE.Mesh(new THREE.RingGeometry(l.a,l.b,256,1,-Math.PI/2,sweep),sectionFace(earth,l,i,faceIndex));
          mesh.onBeforeRender=()=>{mesh.material.uniforms.scientific.value=earth.scientific;};
          face.add(mesh);
        }
        for(const radius of [(R-5120)/R,(R-2900)/R,(R-35)/R]){
          const pts=Array.from({length:193},(_,i)=>new THREE.Vector3(Math.cos(-Math.PI/2+i/192*sweep)*radius,Math.sin(-Math.PI/2+i/192*sweep)*radius,.001));
          face.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xd7dfd0,transparent:true,opacity:.22})));
        }
        face.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,tangent,z));face.position.copy(offset).multiplyScalar(.0002);this.cap.add(face);
        faceIndex++;
      }
      this.cap.visible=true;
      if(earth.mobile){this.updateCaption();earth.resize();}
      const look=this.normal.clone().multiplyScalar((hemisphere?1.4:1.3)*this.hemisphereSide).add(radial.clone().multiplyScalar(2.6)).add(tangent.clone().multiplyScalar(.5)).normalize();
      earth.targetCamera=look.multiplyScalar(earth.baseDistance*1.06);earth.controls.autoRotate=false;
      if(earth.reduced||earth.scientific){earth.camera.position.copy(earth.targetCamera);earth.targetCamera=null;}
      document.querySelector('#depth-scale').value='1';document.querySelector('#depth-scale').disabled=true;
      document.querySelector('#field-toggle').disabled=true;document.querySelector('#paths-toggle').disabled=true;
    }else{
      this.section=false;this.cap.visible=false;earth.surfaceMaterial.clippingPlanes=[];earth.surfaceMaterial.needsUpdate=true;
      earth.plates.traverse(child=>{if(child.material){child.material.clippingPlanes=[];child.material.needsUpdate=true;}});
      if(this.previous){earth.depthScale=this.previous.depth;earth.clouds.visible=this.previous.clouds;earth.atmosphere.visible=this.previous.atmosphere;earth.grid.visible=this.previous.grid;earth.field.visible=this.previous.field;earth.pathGroup.visible=this.previous.paths;earth.forecastGroup.visible=this.previous.forecasts;}
      document.querySelector('#depth-scale').disabled=false;document.querySelector('#depth-scale').value=String(earth.depthScale);
      document.querySelector('#field-toggle').disabled=false;document.querySelector('#paths-toggle').disabled=false;
      earth.setXray(this.slabsEnabled||this.previous?.xray||false);
      if(earth.mobile)earth.resize();
    }
    document.querySelector('.field-caption').hidden=this.section||!earth.field.visible;
    document.querySelector('#xray-toggle').classList.toggle('active',earth.xray);document.querySelector('#xray-toggle').setAttribute('aria-pressed',String(earth.xray));
    earth.setEvents(earth.events,earth.asOf);this.drawSlabs();this.updateCaption();earth.faults?.updateClipping();earth.instruments?.updateClipping();earth.volcanoes?.updateClipping();earth.volcanoActivity?.updateClipping();earth.weeklyVolcanoes?.updateClipping();earth.nasaVolcanoes?.updateClipping();earth.cratons?.updateClipping();earth.geodesy?.updateClipping();earth.mechanisms?.update();this.drawSectionTrack?.();earth.syncPresentation();earth.relief?.sync();
  }
  projectEvent(event){
    if(this.curvedPath){const c=curvedCoordinates(event,this.curvedPath);if(!c.inside)return null;const segment=this.curvedPath.segments[c.segmentIndex],along=c.alongKm+this.curvedPath.lengthKm/2-segment.offsetKm-segment.frame.lengthKm/2;return {point:new THREE.Vector3().fromArray(sectionVector(along,event.depth,segment.frame)),surface:new THREE.Vector3().fromArray(sectionVector(along,0,segment.frame))};}
    if(!this.contains(event))return null;
    return {point:this.projected(xyz(event.lat,event.lon,1-event.depth/R)),surface:this.projected(xyz(event.lat,event.lon,1))};
  }
  projected(point){const angle=Math.atan2(point.dot(new THREE.Vector3().fromArray(this.frame.tangent)),point.dot(new THREE.Vector3().fromArray(this.frame.radial)));return new THREE.Vector3().fromArray(sectionVector(angle*R,(1-point.length())*R,this.frame));}
  contains(event){return sectionCoordinates(event,this.frame).inside;}
  evidence(){return this.section?{schema:'seismosphere.section.v1',capturedAt:new Date().toISOString(),catalogContext:structuredClone(this.getContext()),frame:structuredClone(this.frame),cutaway:{mode:this.cutawayMode,appearance:this.earth.scientific?'Flat schematic layers':'Decorative shading on schematic layers, no temperature data',hemisphereSide:this.hemisphereSide,clippingPlanes:this.planes.map(p=>({normal:p.normal.toArray(),constant:p.constant})),capFaces:this.cap.children.filter(c=>c!==this.crustGroup).length,projection:'Corridor catalog events and slab contours projected onto the central section plane; other reference layers retain their own positions'},fixed:!!this.locked,asOf:this.earth.asOf,method:'Spherical great-circle corridor, surface cross-track distance; radial depth preserved on projection. Contour segments are clipped linearly in oblique coordinates.',events:(this.sectionEvents??[]).map(e=>({...e,...sectionCoordinates(e,this.frame)})),slabContours:this.slabsEnabled?{provenance:this.provenance,segments:this.sectionSlabs??[]}:null,crustProfile:this.crustProfile??null,lithosphere:this.earth.lithosphere?.evidence()??null,referenceDepthsKm:{schematicCrust:35,mantleCore:2900,outerInnerCore:5120}}:null;}
  updateSectionEvents(){
    this.drawCurvedSection?.();
    if(!this.section)return;
    const earth=this.earth;for(const child of earth.eventGroup.children)child.visible=false;
    const events=earth.events.filter(e=>this.contains(e)),positions=[];this.sectionEvents=events;
    for(const e of events)positions.push(...this.projected(xyz(e.lat,e.lon,1-e.depth/R)).toArray());
    const points=earth.eventPoints(events,positions);
    points.userData.events=events;points.userData.section=true;earth.eventGroup.add(points);this.updateCaption();earth.sonification?.checkContext();
  }
  drawSlabs(fade=false){
    this.slabFade=null;
    if(this.curvedPath){this.earth.clear(this.slabGroup);this.slabGroup.visible=false;this.drawCurvedSection?.();return;}
    this.earth.clear(this.slabGroup);this.sectionSlabs=[];this.slabGroup.visible=this.slabsEnabled;if(!this.slabsEnabled||!this.features)return;
    const positions=[],colors=[],scale=this.section?1:this.earth.depthScale;
    if(this.section){
      this.sectionSlabs=sectionSlabs(this.features,this.frame);
      for(const {depth,a,b} of this.sectionSlabs){
        const color=colorAt(depth);
        positions.push(...sectionVector(a.alongKm,depth,this.frame),...sectionVector(b.alongKm,depth,this.frame));
        colors.push(...color.toArray(),...color.toArray());
      }
    }else for(const f of this.features){
      const depth=f.properties.depth,color=colorAt(depth),radius=Math.max(.04,1-depth*scale/R);
      for(const line of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates){
        for(let i=1;i<line.length;i++){
          const a=xyz(line[i-1][1],line[i-1][0],radius),b=xyz(line[i][1],line[i][0],radius);
          positions.push(...a.toArray(),...b.toArray());colors.push(...color.toArray(),...color.toArray());
        }
      }
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    this.slabGroup.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:this.section?.95:.6,depthTest:!this.section,depthWrite:false})));
    if(fade&&!this.earth.reduced&&!this.earth.scientific){const material=this.slabGroup.children[0].material;this.slabFade={material,opacity:material.opacity,start:performance.now()};material.opacity=0;}
  }
  advanceSlabFade(now=performance.now()){
    const fade=this.slabFade;if(!fade)return;
    if(this.earth.deepFocus?.arrival&&!this.earth.scientific&&!this.earth.reduced){
      fade.start=(this.earth.deepFocus.start??now)+420;
    }
    const t=this.earth.reduced||this.earth.scientific?1:Math.max(0,Math.min(1,(now-fade.start)/700));
    fade.material.opacity=fade.opacity*t*t*(3-2*t);
    if(t===1)this.slabFade=null;
  }
}
