import * as THREE from 'three';

// Each row occupies one contiguous range, in the same publication order as
// the pulse sprites. Keep world anchors in position for relief and clipping.
export function volcanoBeacons(anchors){
 const steps=48,verticesPerSite=steps*6;
 const positions=[],colors=[],coords=[];
 const center=new THREE.Vector3(),tint=new THREE.Color();
 for(let i=0;i<anchors.attributes.position.count;i++){
  center.fromBufferAttribute(anchors.attributes.position,i);
  tint.fromBufferAttribute(anchors.attributes.color,i);
  for(let j=0;j<steps;j++){
   for(const corner of [0,1,2,2,1,3]){
    positions.push(center.x,center.y,center.z);
    colors.push(tint.r,tint.g,tint.b);
    coords.push((j+(corner&1))/steps,corner>>1);
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
 const material=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
  vertexColors:true,toneMapped:false,clipping:true,
  uniforms:{heightPx:{value:1},phase:{value:0}},
  vertexShader:`
   #include <clipping_planes_pars_vertex>
   uniform float heightPx,phase;
   varying vec2 coord;
   varying vec3 tint;
   void main(){
    vec3 n=normalize(position);
    vec3 east=normalize(cross(abs(n.y)>.999?vec3(0.,0.,1.):vec3(0.,1.,0.),n));
    float a=uv.x*6.2831853;
    vec3 spoke=cos(a)*east+sin(a)*cross(n,east);
    vec4 anchor=modelViewMatrix*vec4(position,1.);
    float pixel=-2.*anchor.z/(heightPx*projectionMatrix[1][1]);
    float lift=0.5-0.5*cos(phase*6.2831853);
    float radius=mix(8.,15.+2.*lift,uv.y);
    vec3 local=spoke*radius+n*(1.-uv.y)*(6.+3.*lift);
    vec3 p=normalize(position+pixel*local)*(length(position)+pixel*dot(n,local));
    vec4 mvPosition=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mvPosition;
    if(dot(anchor.xyz,mat3(modelViewMatrix)*position)>=0.)gl_Position=vec4(2.,2.,2.,1.);
    coord=uv;
    tint=color;
    #include <clipping_planes_vertex>
   }`,
  fragmentShader:`
   #include <clipping_planes_pars_fragment>
   uniform float phase;
   varying vec2 coord;
   varying vec3 tint;
   void main(){
    #include <clipping_planes_fragment>
    float u=coord.x,v=coord.y;
    float edge=min(v,1.-v);
    float rim=1.-smoothstep(.025,.09+min(.22,fwidth(v)),edge);
    float facets=cos(floor(u*24.)*1.571);
    float glint=pow(max(0.,cos((u-phase)*12.56637)),10.);
    float tick=step(.81,fract(u*12.))*smoothstep(.53,.8,v);
    vec3 rgb=tint*(.42+.19*facets+rim+.4*glint)+vec3(.45*glint*rim+.25*tick);
    gl_FragColor=vec4(rgb,min(1.,.25+.57*rim+.18*glint+.38*tick));
    #include <colorspace_fragment>
   }`
 });
 const mesh=new THREE.Mesh(geometry,material);
 mesh.frustumCulled=false;
 mesh.renderOrder=5;
 const viewport=new THREE.Vector4();
 mesh.onBeforeRender=(renderer,scene,camera)=>{
  material.uniforms.heightPx.value=renderer.getCurrentViewport(viewport).w/(camera.isArrayCamera?1:renderer.getPixelRatio());
 };
 mesh.userData.verticesPerSite=verticesPerSite;
 return mesh;
}
