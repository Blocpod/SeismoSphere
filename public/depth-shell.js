import * as THREE from 'three';
import {depthBand,depthDistribution} from './depth-band.js';

function shellMesh(){
  const material=new THREE.ShaderMaterial({
    uniforms:{scientific:{value:false}},
    transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec3 direction,eye,face;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.0);
        direction=normal;eye=-p.xyz;face=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform bool scientific;
      varying vec3 direction,eye,face;
      void main(){
        vec3 n=normalize(direction);
        float grazing=clamp(dot(normalize(face),normalize(eye)),0.0,1.0);
        // 15 degree graticule. Differentiate the continuous direction to
        // avoid a wide stripe across the longitude wrap.
        vec2 grid=vec2(atan(-n.z,n.x),asin(clamp(n.y,-1.0,1.0)))*3.81971863;
        vec2 cell=abs(fract(grid+0.5)-0.5);
        float pixel=max(0.00001,3.81971863*max(length(dFdx(n)),length(dFdy(n))));
        float line=min(cell.x*length(n.xz),cell.y)/pixel;
        float net=(1.0-smoothstep(0.12,0.86,line))*smoothstep(0.01,0.14,length(n.xz));
        float rim=exp(-grazing*grazing*164.0);
        float haze=scientific?0.0:0.024+0.18*exp(-grazing*4.0);
        vec3 color=mix(vec3(0.07,0.49,0.81),vec3(0.42,0.95,1.0),rim);
        gl_FragColor=vec4(color,haze+0.19*net+0.74*rim);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,160,96),material);
  mesh.visible=false;
  mesh.renderOrder=1;
  return mesh;
}

export function setupDepthShell(earth,selectEvent){
  const button=document.createElement('button');
  button.id='depth-shell-open';
  button.innerHTML='◍ <span>Depth shell</span>';
  button.setAttribute('aria-pressed','false');
  button.setAttribute('aria-controls','depth-shell');
  document.querySelector('.globe-toolbar').append(button);
  const panel=document.createElement('section');
  panel.id='depth-shell';panel.hidden=true;
  panel.setAttribute('aria-label','Earthquake depth shell');
  panel.innerHTML=`
    <div class="shell-scale">
      <output for="shell-depth"></output>
      <span class="shell-count"></span>
      <div class="shell-track">
        <svg viewBox="0 0 350 22" preserveAspectRatio="none" aria-hidden="true"><path/><rect y="0" height="22"/></svg>
        <input type="range" id="shell-depth" aria-label="Shell center depth in kilometers" min="0" max="700" step="1" value="300">
      </div>
    </div>
    <select aria-label="Depth range on each side of the shell">
      <option value="5">±5 km</option><option value="25" selected>±25 km</option><option value="50">±50 km</option><option value="100">±100 km</option>
    </select>
    <button class="shell-next" aria-label="Inspect next event in depth band" title="Inspect next event in depth band">Next</button>
    <button class="shell-close" aria-label="Close depth shell">×</button>`;
  document.querySelector('#workspace').append(panel);
  const slider=panel.querySelector('input'),width=panel.querySelector('select'),next=panel.querySelector('.shell-next');
  const output=panel.querySelector('output'),count=panel.querySelector('.shell-count');
  const bars=panel.querySelector('path'),span=panel.querySelector('rect');
  const mesh=shellMesh();
  const status=document.createElement('span');
  status.id='shell-status';status.hidden=true;
  document.querySelector('.scene-meta').append(status);
  // Join deep hypocenters to the reference sphere, using exactly the same
  // positions as the event layer, including its depth exaggeration and clamp.
  const guides=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({
    color:0xa4ecff,transparent:true,opacity:.86,depthTest:false,depthWrite:false
  }));
  guides.frustumCulled=false;
  guides.visible=false;guides.renderOrder=1;
  earth.scene.add(mesh,guides);
  let active=false,previousXray=false,points,distribution,band,lastId;

  // Point opacity is handled in the shader. Cache the age-weighted opacity
  // of the separate geographic rings once per catalog revision.
  function emphasize(){
    for(const part of earth.eventGroup.children){
      const rings=part.userData.ringEvents;
      if(!rings)continue;
      const attr=part.geometry.attributes.color;
      if(!part.userData.originalAlpha){
        if(!active)continue;
        part.userData.originalAlpha=Float32Array.from({length:attr.count},(_,i)=>attr.getW(i));
      }
      const original=part.userData.originalAlpha,stride=attr.count/rings.length;
      for(let j=0;j<rings.length;j++){
        const d=rings[j].depth;
        const factor=!active||d>=band.min&&d<=band.max?1:.075;
        for(let i=j*stride;i<(j+1)*stride;i++)attr.setW(i,original[i]*factor);
      }
      attr.needsUpdate=true;
      if(!active)delete part.userData.originalAlpha;
    }
  }
  function sync(initialDepth){
    if(!active)return;
    if(!earth.xray||earth.geology?.section||earth.geology?.curvedPath){close(false);return;}
    if(points!==earth.points){
      points=earth.points;
      distribution=depthDistribution(points.userData.events);
      const {min,max,bins}=distribution;
      slider.min=min;slider.max=max;
      guides.geometry.dispose();
      guides.geometry=new THREE.BufferGeometry();
      guides.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(points.userData.events.length*6),3).setUsage(THREE.DynamicDrawUsage));
      const height=22/Math.log1p(Math.max(1,...bins));
      bars.setAttribute('d',bins.map((n,i)=>`M${i*5+2.5} 22v-${Math.log1p(n)*height}`).join(''));
    }
    if(initialDepth==='deepest')initialDepth=distribution.deepest?.depth??300;
    if(Number.isFinite(initialDepth))slider.value=Math.round(initialDepth);
    band=depthBand(points.userData.events,slider.valueAsNumber,Number(width.value),earth.depthScale);
    const {center,min,max,indices,radius,clamped,...info}=band;
    earth.depthShell.evidence={...info,center,min,max,clamped};
    mesh.scale.setScalar(radius);
    mesh.visible=!clamped;
    earth.interior.visible=false;
    const vertices=guides.geometry.attributes.position,events=points.userData.events;
    const v=new THREE.Vector3(),weights=points.geometry.attributes.depthFocus;
    weights.array.fill(-1);
    let length=0;
    for(const i of indices){
      weights.setX(i,1);
      if(events[i].depth<=300)continue;
      v.fromBufferAttribute(points.geometry.attributes.position,i);
      vertices.setXYZ(length++,v.x,v.y,v.z);
      v.normalize();
      vertices.setXYZ(length++,v.x,v.y,v.z);
    }
    weights.needsUpdate=true;
    guides.visible=length>0;
    guides.geometry.setDrawRange(0,length);
    vertices.clearUpdateRanges();
    vertices.addUpdateRange(0,length*3);
    vertices.needsUpdate=true;
    emphasize();
    const x=d=>350*Math.min(1,Math.max(0,(d-distribution.min)/(distribution.max-distribution.min)));
    span.setAttribute('x',x(min));span.setAttribute('width',x(max)-x(min));
    output.textContent=center+' km'+(clamped?' · limit':earth.depthScale>1?' · '+earth.depthScale+'×':'');
    status.hidden=false;
    status.textContent=clamped?'SHELL HIDDEN · CORE LIMIT':`SHELL · ${center} ± ${band.halfWidth} km`;
    count.textContent=band.count.toLocaleString()+' / '+band.total.toLocaleString();
    const description=`${center} km depth. ${band.count} of ${band.total} events between ${min} and ${max} km. ${clamped?'Shell hidden at core clamp.':''}`;
    slider.setAttribute('aria-valuetext',description);
    panel.title=description;
    next.disabled=!indices.length;
    earth.onDepthChange?.();
    earth.needsFrame=true;
  }
  function open(event){
    if(!active)previousXray=earth.xray;
    if(earth.geology?.section||earth.geology?.curvedPath)return;
    if(!earth.xray)earth.setXray(true);
    const target=event??earth.selected;
    active=true;panel.hidden=false;
    button.setAttribute('aria-pressed','true');button.classList.add('active');
    lastId=target?.id;
    sync(target?.depth??'deepest');
    slider.focus({preventScroll:true});
  }
  function close(restore=true){
    active=false;panel.hidden=true;status.hidden=true;mesh.visible=false;guides.visible=false;
    button.setAttribute('aria-pressed','false');button.classList.remove('active');
    earth.depthShell.evidence=null;
    guides.geometry.dispose();
    guides.geometry=new THREE.BufferGeometry();
    emphasize();
    if(points===earth.points){
      const weights=points.geometry.attributes.depthFocus;
      weights.array.fill(0);weights.needsUpdate=true;
    }
    points=null;band=null;distribution=null;
    earth.interior.visible=earth.xray;
    if(restore&&!previousXray&&earth.xray&&!earth.selected)earth.setXray(false);
    earth.onDepthChange?.();
    earth.needsFrame=true;
  }
  function dismiss(){close();earth.renderer.domElement.focus({preventScroll:true});}
  button.onclick=()=>active?dismiss():open();
  panel.querySelector('.shell-close').onclick=dismiss;
  panel.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();dismiss();}};
  slider.oninput=width.onchange=()=>{lastId=null;sync();};
  next.onclick=()=>{
    const events=points.userData.events;
    const index=band.indices.findIndex(i=>events[i].id===lastId);
    const event=events[band.indices[(index+1)%band.count]];
    lastId=event.id;selectEvent(event);
  };
  mesh.onBeforeRender=()=>{mesh.material.uniforms.scientific.value=!!earth.scientific;};
  earth.depthShell={open,close,sync,evidence:null};
}
