import * as THREE from 'three';
import {SECTION_EARTH_KM} from './section-geometry.js';
import {strata,loadBoundaries,sampleWall} from './crust-grid.js';

// Use terrainFrame.location's local coordinate frame on each
// wall fragment. Fetch the containing source column with no blending across cells.
export function cutFaceMaterial(frame,base){
 const uniforms={
   base:{value:base},stepKm:{value:base<40?5:base<80?10:base>250?100:base>100?50:20},
   showCrust:{value:false},bounds:{value:null},
   basis:{value:new THREE.Matrix3().fromArray([...frame.east,...frame.radial,...frame.north])},
   palette:{value:strata.map(([,color])=>new THREE.Color(color).convertLinearToSRGB())}
 };
 return new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms,
   vertexShader:`
    varying vec3 point;
    void main(){
      point=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying vec3 point;
    uniform float base,stepKm;
    uniform bool showCrust;
    uniform mat3 basis;
    uniform highp sampler2D bounds;
    uniform vec3 palette[9];
    void main(){
      float depth=-point.y;
      float f=clamp(depth/base,0.,1.);
      vec3 color=mix(vec3(.08,.23,.33),vec3(.085,.07,.18),f);
      float px=max(.001,fwidth(depth));
      if(showCrust){
        float km=length(point.xz);
        float a=km/${SECTION_EARTH_KM};
        float k=sin(a)/max(.00001,km);
        vec3 v=normalize(basis*vec3(point.x*k,cos(a),-point.z*k));
        float lon=length(v.xz)<1e-7?0.:degrees(atan(-v.z,v.x));
        float lat=degrees(atan(v.y,length(v.xz)));
        ivec2 cell=ivec2(mod(floor(lon+180.),360.),clamp(floor(90.-lat),0.,179.));
        cell.x*=3;
        vec4 upper=texelFetch(bounds,cell,0);
        vec4 lower=texelFetch(bounds,cell+ivec2(1,0),0);
        float moho=texelFetch(bounds,cell+ivec2(2,0),0).r;
        int band=-1;
        for(int i=0;i<4;i++)if(depth>=upper[i])band=i;
        for(int i=0;i<4;i++)if(depth>=lower[i])band=i+4;
        if(depth>=moho)band=8;
        if(band>=0){
          color=palette[band]*(.96-.42*f);
          float side=abs(normalize(cross(dFdx(point),dFdy(point))).x);
          color*=1.-.17*side;
        }
        float line=abs(depth-moho)/px;
        color+=vec3(.92,.48,.20)*(.55*exp(-line*.42)+.52*(1.-smoothstep(.2,1.4,line)));
      }
      float dist=abs(fract(depth/stepKm+.5)-.5)*stepKm;
      float grid=1.-smoothstep(0.,px*1.2,dist);
      color+=grid*vec3(.08,.16,.20);
      gl_FragColor=vec4(color,1.);
    }`
 });
}

export function crustControls({find,material,plan,signal,render,scene,positions}){
 const button=find('[data-crust]'),panel=find('.crust-probe'),status=find('.crust-state');
 const slider=panel.querySelector('input'),info=panel.querySelector('output'),list=panel.querySelector('ul');
 const {bounds,showCrust,base}=material.uniforms,help=find('.terrain-help'),defaultHelp=help.textContent;
 const guide=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({
   color:0xffffff,dashSize:plan.width*.011,gapSize:plan.width*.006,depthTest:false,depthWrite:false,transparent:true
 }));
 const vertices=new THREE.BufferAttribute(new Float32Array(6),3),distance=new THREE.BufferAttribute(new Float32Array(2),1);
 guide.geometry.setAttribute('position',vertices);
 guide.geometry.setAttribute('lineDistance',distance);
 guide.visible=false;guide.renderOrder=1.6;guide.frustumCulled=false;scene.add(guide);
 let grid,z=0,row=0;
 const mid=plan.steps/2;
 slider.min=-mid;slider.max=mid;slider.value=0;
 const pin=new THREE.Mesh(new THREE.OctahedronGeometry(plan.width*.009),
   new THREE.MeshBasicMaterial({color:0xffcf90,depthTest:false,depthWrite:false,transparent:true}));
 pin.visible=false;pin.renderOrder=1.7;scene.add(pin);
 function inspect(){
   if(!showCrust.value)return;
   const x=slider.valueAsNumber*plan.spacing;
   vertices.copyAt(0,positions,row*plan.stride+mid+slider.valueAsNumber);
   vertices.setXYZ(1,x,-base.value,z);
   vertices.needsUpdate=true;
   distance.setX(1,base.value+vertices.getY(0));distance.needsUpdate=true;
   const {cell,layers,moho}=sampleWall(grid,plan.frame,x,z);
   pin.position.set(x,-moho,z);
   pin.visible=moho<=base.value&&moho>=-vertices.getY(0);
   const offset=x?Math.abs(x).toFixed(1)+' km '+(x<0?'west':'east'):'Center';
   slider.setAttribute('aria-valuetext',offset);
   info.textContent=offset+' · Moho '+moho.toFixed(1)+' km'+(moho>base.value?' (below block)':'');
   const details=panel.querySelector('details');
   if(details.dataset.cell===String(cell.index))return;
   details.dataset.cell=cell.index;
   details.querySelector('summary').textContent='CRUST1.0 · 1° cell at '+cell.lat+'°, '+cell.lon+'°';
   list.replaceChildren();
   for(const {index,top,bottom} of layers){
     const row=document.createElement('li'),value=document.createElement('span');
     row.style.setProperty('--band',strata[index][1]);
     value.textContent=bottom===null?'from '+top.toFixed(2)+' km':top.toFixed(2)+' to '+bottom.toFixed(2)+' km';
     row.append(strata[index][0],value);list.append(row);
   }
 }
 slider.oninput=()=>{inspect();render();};
 button.onclick=async()=>{
   if(!grid){
     button.disabled=true;status.textContent='Verifying CRUST1.0…';
     try{
       grid=await loadBoundaries(signal);
       if(signal.aborted)return;
       bounds.value=new THREE.DataTexture(grid,1080,180,THREE.RGBAFormat,THREE.FloatType);
       bounds.value.needsUpdate=true;
       status.textContent='';
     }catch(error){
       if(!signal.aborted)status.textContent=error.message+' Depth grid retained. Select Crust to retry.';
       return;
     }finally{button.disabled=false;}
   }
   showCrust.value=!showCrust.value;
   guide.visible=showCrust.value;
   if(!showCrust.value)pin.visible=false;
   help.textContent=showCrust.value?'Tap terrain to move the cut and probe':defaultHelp;
   button.setAttribute('aria-pressed',String(showCrust.value));
   panel.hidden=!showCrust.value;
   inspect();render();
 };
 return {
   get active(){return showCrust.value;},
   pointAt(hit){
     const col=Math.round(hit.x/plan.spacing);
     slider.value=col;
     return Math.max(1,Math.min(plan.steps,Math.round(hit.z/plan.spacing)+mid));
   },
   move(cutZ,cutRow){z=cutZ;row=cutRow;inspect();},
   reset(){slider.value=0;},
   dispose(){bounds.value?.dispose();}
 };
}
