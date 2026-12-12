import * as THREE from 'three';
import {cutFaceMaterial} from './terrain-crust.js';

// Shared by the overview and the full terrain viewer. Heights are in metres,
// while horizontal distances and depth below the reference plane are km.
export function terrainMesh(plan,heights){
 const {steps,stride,spacing}=plan,mid=steps/2;
 const terrain=new THREE.BufferGeometry(),positions=new THREE.BufferAttribute(new Float32Array(heights.length*3),3);
 const colors=new THREE.BufferAttribute(new Float32Array(heights.length*3),3),indices=[];
 const stops=[[-11000,0x071729],[-4800,0x13466a],[-1500,0x167b9b],[-1,0x50d9db],[0,0x358771],[800,0x8eb88c],[2300,0xd8ac74],[4400,0xab8779],[6000,0xe3eaff],[8900,0xffffff]].map(([h,c])=>[h,new THREE.Color(c)]);
 const tint=new THREE.Color();
 for(let i=0;i<heights.length;i++){
   const h=heights[i],row=Math.floor(i/stride),col=i%stride;
   const upper=stops.findIndex(([limit])=>limit>=h);
   if(upper<=0)tint.copy(stops[upper<0?stops.length-1:0][1]);
   else{
     const [a,ca]=stops[upper-1],[b,cb]=stops[upper];
     tint.copy(ca).lerp(cb,(h-a)/(b-a));
   }
   colors.setXYZ(i,tint.r,tint.g,tint.b);
   positions.setXYZ(i,(col-mid)*spacing,h/1000,(row-mid)*spacing);
   if(col<steps&&row<steps)indices.push(i,i+stride,i+1,i+1,i+stride,i+stride+1);
 }
 terrain.setIndex(indices);terrain.setAttribute('position',positions);terrain.setAttribute('color',colors);
 return {terrain,positions};
}

export function terrainWalls(scene,plan,bottom,positions){
 const {stride}=plan;
 const sides=new THREE.Group();scene.add(sides);
 const wallMaterial=cutFaceMaterial(plan.frame,bottom);
 const edgeMaterial=new THREE.LineBasicMaterial({color:0x70cbe9,transparent:true,opacity:.7});
 function wall(){
   const geometry=new THREE.BufferGeometry(),outline=new THREE.BufferGeometry(),indices=[];
   const vertices=new THREE.BufferAttribute(new Float32Array(stride*6),3);
   const border=new THREE.BufferAttribute(new Float32Array((stride+3)*3),3);
   for(let k=2;k<stride*2;k+=2)indices.push(k-2,k-1,k,k,k-1,k+1);
   geometry.setAttribute('position',vertices);geometry.setIndex(indices);
   outline.setAttribute('position',border);
   sides.add(new THREE.Mesh(geometry,wallMaterial));
   sides.add(new THREE.Line(outline,edgeMaterial));
   return (start,step,end)=>{
     for(let j=0;j<=end;j++){
       const i=start+j*step;
       vertices.copyAt(j*2,positions,i);
       vertices.setXYZ(j*2+1,positions.getX(i),-bottom,positions.getZ(i));
       border.copyAt(j,positions,i);
     }
     border.copyAt(end+1,vertices,end*2+1);
     border.copyAt(end+2,vertices,1);
     border.copyAt(end+3,vertices,0);
     vertices.needsUpdate=border.needsUpdate=true;
     geometry.setDrawRange(0,end*6);outline.setDrawRange(0,end+4);
     geometry.computeBoundingSphere();outline.computeBoundingSphere();
   };
 }
 const back=wall(),front=wall(),west=wall(),east=wall();
 return {back,front,west,east,sides,wallMaterial};
}
