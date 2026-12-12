import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import * as THREE from '../public/vendor/three.module.js';import {makeSection} from '../public/section-geometry.js';
const source=readFileSync(new URL('../public/crust-profile.js',import.meta.url),'utf8').replace("'three'",JSON.stringify(new URL('../public/vendor/three.module.js',import.meta.url).href)).replace("'./section-geometry.js'",JSON.stringify(new URL('../public/section-geometry.js',import.meta.url).href));
const {showCrustProfile,crustProfileSvg}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('crust overlay preserves layer radii and drops late section responses',async t=>{
 const frame=makeSection({lat:0,lon:179,bearing:90,lengthKm:100,halfWidthKm:10}),data={samples:[-50,50].map(alongKm=>({alongKm,layers:Array.from({length:8},(_,i)=>({present:i===0,topDepthKm:-2,bottomDepthKm:10}))}))};let finish;
 t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>finish=()=>resolve({ok:true,json:async()=>data})));
 const geology={section:true,frame,cap:new THREE.Group(),earth:{clear(group){for(const child of [...group.children]){child.geometry.dispose();child.material.dispose();group.remove(child);}}},updateCaption(){}};
 const pending=showCrustProfile(geology);finish();assert.equal(await pending,true);const vertices=geology.crustGroup.children[0].geometry.attributes.position;
 assert.equal(vertices.count,12);for(let i=0;i<vertices.count;i++){const radius=new THREE.Vector3().fromBufferAttribute(vertices,i).length();assert.ok(Math.min(Math.abs(radius-(1+2/6371.0088)),Math.abs(radius-(1-10/6371.0088)))<1e-7);}
 const original=geology.crustGroup,late=showCrustProfile(geology);geology.frame={...frame};finish();assert.equal(await late,false);assert.equal(geology.crustGroup,original);
});

test('the inspector can hand off a pending model only to its original corridor',async()=>{
 const frame=makeSection({lat:4,lon:176,bearing:90,lengthKm:1600,halfWidthKm:100});
 const geology={section:true,frame,cap:new THREE.Group(),earth:{},updateCaption(){}};
 const data={frame,samples:[-800,800].map(alongKm=>({alongKm,layers:Array.from({length:8},()=>({present:false}))}))};
 assert.equal(await showCrustProfile(geology,Promise.resolve(null)),false);
 assert.equal(await showCrustProfile(geology,{...data,frame:{...frame,bearing:0}}),false);
 const late=showCrustProfile(geology,Promise.resolve(data));
 geology.frame={...frame};
 assert.equal(await late,false);
 assert.equal(geology.cap.children.length,0);
 assert.equal(await showCrustProfile(geology,Promise.resolve(data)),true);
 assert.equal(geology.crustProfile,data);
 assert.equal(geology.earth.needsFrame,true);
});
test('SVG crust bands preserve sample bins, source depths and absent layers',()=>{
 const profile={samples:[-50,50].map(alongKm=>({alongKm,layers:[{present:true,topDepthKm:-2,bottomDepthKm:10},{present:false,topDepthKm:10,bottomDepthKm:10}]}))};
 const svg=crustProfileSvg(profile,x=>x+50,y=>y*2+4);
 assert.equal((svg.match(/<rect /g)??[]).length,2);
 assert.match(svg,/x="0" y="0" width="50" height="24"/);
 assert.match(svg,/x="50" y="0" width="50" height="24"/);
 assert.equal(crustProfileSvg(null,x=>x,y=>y),'');
});
