import * as THREE from 'three';

// One texel per mesh vertex. Only lighting uses half precision. Geometry,
// measurement, contour elevations and the cut all retain the original samples.
export function terrainLight({terrain,plan,heights,cluster,find,render,reduced,signal}){
 const {stride,spacing,steps}=plan;
 const grid=new THREE.DataTexture(Uint16Array.from(heights,h=>THREE.DataUtils.toHalfFloat(h/1000)),
   stride,stride,THREE.RedFormat,THREE.HalfFloatType);
 grid.minFilter=grid.magFilter=THREE.LinearFilter;
 grid.needsUpdate=true;
 const uniforms={
   relief:{value:grid},pitch:{value:spacing},edge:{value:steps},
   gain:{value:1},sun:{value:new THREE.Vector3()}
 };
 terrain.setAttribute('metres',new THREE.BufferAttribute(heights,1));
 const material=new THREE.ShaderMaterial({
   side:THREE.DoubleSide,uniforms,vertexColors:true,
   defines:cluster?{CLUSTER:1}:{},
   vertexShader:`
    uniform highp sampler2D relief;
    uniform float pitch,edge,gain;
    uniform vec3 sun;
    attribute float metres;
    varying float elevation;
    varying vec3 slope,albedo;
    varying vec2 lightField;
    float rise(vec2 cell,float last,float z){
      if(any(lessThan(cell,vec2(0.)))||cell.x>last||cell.y>edge)return 0.;
      return (textureLod(relief,(cell+.5)/(last+1.),0.).r-z)*gain;
    }
    void main(){
      float last=float(textureSize(relief,0).x-1);
      vec2 cell=floor(position.xz/pitch+last*.5+.5);
      float z=texelFetch(relief,ivec2(cell),0).r;
      vec2 ray=normalize(sun.xz);
      float horizon=0.;
      // March more densely near the sample. Never cast shadows across a cut.
      for(int i=1;i<=28;i++){
        float d=float(i)+.052*float(i*(i-1));
        horizon=max(horizon,rise(cell+d*ray,last,z)/(pitch*d));
      }
      float angle=sun.y/length(sun.xz);
      float direct=1.-smoothstep(angle-.015,angle+.065,horizon);
      float walls=0.;
      for(int i=0;i<8;i++){
        float a=float(i)*.78539816;
        vec2 dir=vec2(cos(a),sin(a));
        float ridge=max(rise(cell+dir*2.,last,z)*.5,rise(cell+dir*7.,last,z)/7.);
        walls+=smoothstep(.0,.62,ridge/pitch);
      }
      lightField=vec2(direct,1.-walls*.082);
      slope=normal;
      elevation=metres;
      albedo=color;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying vec3 slope,albedo;
    varying float elevation;
    varying vec2 lightField;
    uniform vec3 sun;
    float contour(float interval,float px){
      float dist=abs(fract(elevation/interval+.5)-.5)*interval;
      return (1.-smoothstep(.12,1.05,dist/px))*(1.-smoothstep(.13,.43,px/interval));
    }
    void main(){
      vec3 n=normalize(slope);
      float px=max(.05,fwidth(elevation));
      float incident=max(0.,dot(n,sun));
      float direct=lightField.x*min(1.65,incident/(.22+.76*sun.y));
      vec3 sky=vec3(.22,.36,.54)*lightField.y*(.55+.45*n.y);
      vec3 beam=mix(vec3(1.31,.96,.68),vec3(1.,1.03,1.08),smoothstep(.07,.52,sun.y));
      vec3 pigment=albedo;
      #ifdef CLUSTER
       vec3 sea=mix(vec3(.001,.009,.035),vec3(.008,.141,.224),exp(min(0.,elevation)/1800.));
       vec3 land=mix(vec3(.012,.112,.111),vec3(.13,.21,.25),smoothstep(0.,2300.,elevation));
       land=mix(land,vec3(.58,.49,.34),smoothstep(2200.,5700.,elevation));
       pigment=mix(sea,land,smoothstep(-.5,.5,elevation));
      #endif
      vec3 base=pigment*(sky+beam*direct);
      float lines=.085*contour(100.,px)+.15*contour(500.,px);
      #ifndef CLUSTER
       lines*=.36;
      #endif
      float coast=1.-smoothstep(.1,1.25,abs(elevation)/px);
      gl_FragColor=vec4(base+vec3(.22,.75,1.)*(lines+coast*.49),1.);
      #include <colorspace_fragment>
    }`
 });
 const button=find('[data-light]'),panel=find('.terrain-light'),play=find('[data-orbit-light]');
 const bearing=panel.querySelector('[data-bearing]'),angle=panel.querySelector('[data-angle]');
 button.hidden=false;play.hidden=!!reduced;
 let frame=0;
 function update(degrees=bearing.valueAsNumber){
   const a=degrees*Math.PI/180,b=angle.valueAsNumber*Math.PI/180;
   uniforms.sun.value.set(Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b));
   for(const control of [bearing,angle]){
     if(control.nextElementSibling.textContent===control.value+'°')continue;
     control.nextElementSibling.textContent=control.value+'°';
     control.setAttribute('aria-valuetext',control.value+' degrees');
   }
 }
 function pause(){
   cancelAnimationFrame(frame);frame=0;
   play.textContent='Orbit';play.setAttribute('aria-pressed','false');
 }
 function reset(){
   pause();bearing.value=310;angle.value=16;update();
 }
 button.onclick=()=>{
   panel.hidden=!panel.hidden;
   button.setAttribute('aria-expanded',String(!panel.hidden));
   if(panel.hidden)pause();
   else panel.scrollIntoView({block:'nearest'});
 };
 bearing.oninput=angle.oninput=()=>{pause();update();render();};
 play.onclick=()=>{
   if(frame)return pause();
   if(reduced)return;
   play.textContent='Pause';play.setAttribute('aria-pressed','true');
   const start=performance.now(),initial=bearing.valueAsNumber;
   let last=-Infinity;
   function tick(time){
     if(time-last<1000/30-1){frame=requestAnimationFrame(tick);return;}
     last=time;
     const next=(initial+Math.max(0,time-start)*.018)%360;
     if(Math.round(next)%360!==bearing.valueAsNumber)bearing.value=Math.round(next)%360;
     update(next);render();
     frame=requestAnimationFrame(tick);
   }
   frame=requestAnimationFrame(tick);
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();},{signal});
 signal.addEventListener('abort',()=>{pause();grid.dispose();},{once:true});
 reset();
 return {material,reset,cut(rows,gain){uniforms.edge.value=rows;uniforms.gain.value=gain;}};
}
