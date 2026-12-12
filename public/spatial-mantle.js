import * as THREE from 'three';
import {vertical,coordinates,bearing,approach,catalogSnapshot,makeBoundaries,sampleColumn,markers,ruler,slabLines} from './mantle.js';
import {lithospherePositions} from './lithosphere.js';

const R=6371.0088;
export const kmPerMetre=100;
const up=new THREE.Vector3(0,1,0),forward=new THREE.Vector3(0,0,-1);

// Map a geocentric position (km) to the head in local XR space (metres).
// Align north with the viewer's horizontal heading. Pitch and roll remain
// entirely device-controlled, including after a jump to a hypocenter.
export function mantlePlacement(at,viewer){
 const heading=forward.clone().transformDirection(viewer);
 heading.y=0;
 if(heading.lengthSq()<1e-6)heading.copy(forward);
 heading.normalize();
 const radial=vertical(at),north=bearing(at,at.heading??0);
 const geographic=new THREE.Matrix4().makeBasis(north.clone().cross(radial),radial,north.negate());
 const room=new THREE.Matrix4().makeBasis(heading.clone().cross(up),up,heading.negate());
 const m=room.multiply(geographic.transpose()).scale(new THREE.Vector3().setScalar(1/kmPerMetre));
 const here=radial.multiplyScalar(R-at.depth).applyMatrix4(m);
 return m.setPosition(new THREE.Vector3().setFromMatrixPosition(viewer).sub(here));
}

export function mantleLocation(inverse,viewer){
 const point=new THREE.Vector3().setFromMatrixPosition(viewer).applyMatrix4(inverse);
 return {...coordinates(point),depth:R-point.length()};
}

// Keep the target above the head-relative control panel, including for
// near-surface events. No forced tilt or roll in the headset.
export function viewingPoint(event){
 const at=approach(event);
 at.depth=Math.min(800,event.depth+(event.depth>300?55:22));
 return at;
}

// Ignore hidden distant points, and prefer the smallest angular miss rather
// than the first vertex in the catalog. Tolerance subtends 1.25 degrees.
export function mantleHit(ray,positions,eye){
 let best=Math.tan(1.25*Math.PI/180)**2,index=-1;
 const point=new THREE.Vector3(),v=new THREE.Vector3();
 for(let i=0;i<positions.count;i++){
  point.fromBufferAttribute(positions,i);
  if(point.distanceToSquared(eye)>=1250**2)continue;
  const along=v.subVectors(point,ray.origin).dot(ray.direction);
  if(along<=0)continue;
  const error=ray.distanceSqToPoint(point)/(along*along);
  if(error<best){index=i;best=error;}
 }
 return index;
}

export function spatialMantle(source,snapshot){
 const {events,asOf,chosen,direction,mode}=snapshot;
 const quakes=catalogSnapshot(events,asOf);
 const focus=quakes.find(e=>e.id===chosen);
 const entry=focus??coordinates(direction);
 const scene=new THREE.Scene();
 scene.background=new THREE.Color(0x05111f);
 scene.matrixAutoUpdate=false;
 const meshes=makeBoundaries(source.nodes,source.faces,lithospherePositions,kmPerMetre);
 // Raycasting always uses the original kilometre frame. Clones share
 // vertices and materials, but are independent of the XR scene matrix.
 const probes=meshes.map(mesh=>{const probe=mesh.clone();probe.updateMatrixWorld();return probe;});
 const points=markers(quakes,kmPerMetre);
 points.renderOrder=4;
 scene.add(...meshes,points);
 const inverse=new THREE.Matrix4(),eye=new THREE.Vector3();
 let column=sampleColumn(probes,entry),current,selected,guide,slabs,disposed=false;
 let pending=focus?viewingPoint(focus):{...entry,depth:middle(1)};
 let slabStatus='loading';
 function middle(i){return (column[i].depth+column[i+1].depth)/2;}
 function choose(e){
  if(guide){
   scene.remove(guide);guide.geometry.dispose();guide.material.dispose();
   guide=null;
  }
  selected=e;points.material.uniforms.chosen.value=quakes.indexOf(e);
  if(e){guide=ruler(e).lines;scene.add(guide);}
 }
 choose(focus);
 source.earth.geology.load().then(()=>{
  if(disposed)return;
  slabs=slabLines(source.earth.geology.features,kmPerMetre);slabs.renderOrder=2;
  scene.add(slabs);slabStatus='visible';
 }).catch(()=>{slabStatus='unavailable';});
 const stamp=Number.isFinite(asOf)?new Date(asOf).toISOString().slice(0,16).replace('T',' ')+' UTC':'No catalog cutoff';
 return {
  scene,
  get current(){return current;},
  get selected(){return selected;},
  get slabs(){return slabs;},
  get canJump(){return !!selected;},
  get hasLid(){return column[1].depth-column[0].depth>.001;},
  jump(target){
   if(target==='quake'){if(selected)pending=viewingPoint(selected);return;}
   if(!current)return;
   const depth=target==='lid'?middle(0):target==='asthenosphere'?middle(1):
    THREE.MathUtils.clamp(current.depth+target,0,800);
   pending={...current,depth,heading:current.heading};
  },
  toggleSlabs(){if(slabs){slabs.visible=!slabs.visible;slabStatus=slabs.visible?'visible':'hidden';}},
  pick(ray){
   const i=mantleHit(ray.clone().applyMatrix4(inverse),points.geometry.attributes.position,eye);
   if(i>=0)choose(quakes[i]);
  },
  update(viewer,listener){
   if(pending){
    scene.matrix.copy(mantlePlacement(pending,viewer));scene.matrixWorldNeedsUpdate=true;
    inverse.copy(scene.matrix).invert();pending=null;
   }
   eye.setFromMatrixPosition(viewer).applyMatrix4(inverse);
   const at=mantleLocation(inverse,viewer);
   if(!current||at.lat!==current.lat||at.lon!==current.lon)column=sampleColumn(probes,at,column);
   const sight=forward.clone().transformDirection(viewer).transformDirection(inverse);
   const north=sight.dot(bearing(at,0)),east=sight.dot(bearing(at,90));
   const heading=Math.hypot(north,east)<.001?0:Math.atan2(east,north)*180/Math.PI;
   current={...at,heading};
   if(listener){
    inverse.clone().multiply(viewer).decompose(listener.position,listener.quaternion,new THREE.Vector3());
    listener.position.divideScalar(R);listener.updateMatrixWorld(true);
   }
   const layer=at.depth<0?'Above reference sphere':['Above lid','Mantle lid','Asthenosphere','Below LITHO1.0 layers'][column.filter(h=>at.depth>=h.depth).length];
   return [
    'INSIDE EARTH  /  VR     1× depth  ·  1 m = 100 km',
    mode+' · '+stamp,
    at.lat.toFixed(2)+'° lat  '+at.lon.toFixed(2)+'° lon  ·  '+at.depth.toFixed(1)+' km depth',
    layer+' · LITHO1.0 static facets',
    'Lid '+column[0].depth.toFixed(1)+'–'+column[1].depth.toFixed(1)+' km · Asth. base '+column[2].depth.toFixed(1)+' km',
    'Slab2 contours '+slabStatus+' · '+quakes.length+(quakes.length===1?' quake':' quakes')+' in snapshot',
    selected?'M'+selected.mag.toFixed(1)+' · '+selected.depth.toFixed(1)+' km deep · '+selected.id:'Select a pink point, then use Locate.',
    selected?new Date(selected.time).toISOString()+' · '+(selected.place??'').slice(0,30):'Depth controls move in 25 km steps.',
    selected?'Ruler every 10 km · rings at 25 / 50 / 100 km':'Globe returns to the current workspace.'
   ];
  },
  dispose(){
   disposed=true;
   for(const obj of scene.children){obj.geometry.dispose();obj.material.dispose();}
   scene.clear();
  }
 };
}
