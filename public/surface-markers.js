import {eventColor,markerMode} from './event-colors.js';

// The main point buffer is sorted strongest first. Only compare a center
// against stronger neighbors. A fixed cell size keeps crowded swarms cheap.
export function surfaceLayout(points,camera,width,height){
 const {position,eventKind,pointSize,emphasis}=points.geometry.attributes;
 const project=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
 const eye=camera.position,grid=new Map(),visible=[],cell=16,cols=Math.ceil(width/cell)+4;
 emphasis.array.fill(1);
 for(let i=0;i<position.count;i++){
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
   if(x*eye.x+y*eye.y+z*eye.z<=x*x+y*y+z*z)continue;
   const w=project[3]*x+project[7]*y+project[11]*z+project[15];
   const u=(project[0]*x+project[4]*y+project[8]*z+project[12])/w;
   const v=(project[1]*x+project[5]*y+project[9]*z+project[13])/w;
   if(w<=0||Math.abs(u)>1||Math.abs(v)>1)continue;
   const px=(1+u)*width/2,py=(1-v)*height/2;
   const id=Math.floor(px/cell)+Math.floor(py/cell)*cols;
   let d2=cell*cell;
   for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
     const p=grid.get(id+j*cols+k);
     if(p)d2=Math.min(d2,(p.x-px)**2+(p.y-py)**2);
   }
   const weight=Math.min(1,Math.sqrt(d2)/cell);
   emphasis.setX(i,weight);
   const size=pointSize.getX(i);
   const point={x:px,y:py,index:i,space:weight,r:Math.min(36,Math.max(6,(size-.02)*700)),other:eventKind.getX(i)!==0};
   if(eventKind.getX(i)===0){
     if(!grid.has(id))grid.set(id,point);
   }
   visible.push(point);
 }
 emphasis.needsUpdate=true;
 return visible;
}

export function placeMagnitudes(visible,events,bounds,obstacles,mobile){
 const placed=[],boxes=obstacles.slice(),limit=mobile?3:5;
 for(const p of visible){
   const event=events[p.index];
   if(event.mag<4||placed.length===limit)break;
   if(p.other||p.space<.8||p.x<bounds.left||p.x>bounds.right||p.y<bounds.top||p.y>bounds.bottom)continue;
   if(placed.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<(mobile?82:108)))continue;
   const offset=Math.round(p.r*.8+16);
   for(const [dx,dy] of [[1,-1],[-1,-1],[1,1],[-1,1]]){
     const cx=Math.round(p.x+dx*(offset+25)),cy=Math.round(p.y+dy*offset);
     const left=cx-31,right=cx+31,top=cy-22,bottom=cy+22;
     if(left<bounds.left||right>bounds.right||top<bounds.top||bottom>bounds.bottom)continue;
     if(boxes.some(b=>b.left<right&&b.right>left&&b.top<bottom&&b.bottom>top))continue;
     if(visible.some(q=>q.x+q.r>left&&q.x-q.r<right&&q.y+q.r>top&&q.y-q.r<bottom))continue;
     placed.push({...p,event,cx,cy});
     boxes.push({left,right,top,bottom});
     break;
   }
 }
 return placed;
}

export class SurfaceMarkers{
 constructor(earth){
   this.earth=earth;
   this.root=document.createElement('div');
   this.root.className='magnitude-labels';
   this.root.hidden=true;
   earth.container.append(this.root);
   this.filters=document.querySelector('#event-filter-reset');
   this.enabled=true;
   try{this.enabled=localStorage.getItem('seismosphere-magnitude-labels')!=='off';}catch{}
 }
 toggle(){
   this.enabled=!this.enabled;
   try{localStorage.setItem('seismosphere-magnitude-labels',this.enabled?'on':'off');}catch{}
   this.earth.needsFrame=true;
 }
 update(){
   const e=this.earth,{points,camera}=e;
   if(!points?.visible||!points.userData.projection||e.xray||!e.eventGroup.visible||e.scientific||e.spatialView?.active){
     if(!this.root.hidden)this.root.hidden=true;
     this.layout=null;
     return;
   }
   camera.updateMatrixWorld();
   const attr=points.geometry.attributes.position;
   const width=e.renderWidth,height=e.renderHeight;
   if(!width||!height)return;
   const show=this.enabled&&!e.onSurfacePick&&!e.watchInspection&&!e.selected&&!e.resolvedWatch&&!e.spatialLayer?.active&&!e.travelPoints?.length&&!e.selectionGroup.children.length;
   const volcanoes=[e.volcanoActivity,e.weeklyVolcanoes,e.nasaVolcanoes,e.volcanoes].map(layer=>layer?.group.visible&&layer.group.children[0]?.geometry.attributes.position).filter(Boolean);
   const filtered=this.filters&&!this.filters.hidden;
   const key=[attr.version,width,height,show,markerMode(e),e.expanded,e.labelsEnabled,e.plates.visible,filtered,...volcanoes.map(a=>a.id+'-'+a.version)].join('|');
   if(this.layout===points&&this.key===key&&this.view.equals(camera.matrixWorld)&&this.projection.equals(camera.projectionMatrix))return;
   this.layout=points;this.key=key;
   (this.view??=camera.matrixWorld.clone()).copy(camera.matrixWorld);
   (this.projection??=camera.projectionMatrix.clone()).copy(camera.projectionMatrix);
   const visible=surfaceLayout(points,camera,width,height);
   if(!show){this.root.hidden=true;return;}
   const bounds={...e.labelBounds};
   bounds.top+=e.mobile?48:12;bounds.bottom-=e.mobile?26:6;
   const obstacles=[],point=camera.position.clone();
   if(filtered)bounds.top=Math.max(bounds.top,118);
   for(const positions of volcanoes)for(let i=0;i<positions.count;i++){
     point.fromBufferAttribute(positions,i);
     if(point.dot(camera.position)<=point.lengthSq())continue;
     point.project(camera);
     const x=(1+point.x)*width/2,y=(1-point.y)*height/2;
     obstacles.push({left:x-11,right:x+11,top:y-11,bottom:y+11});
   }
   if(e.labelsEnabled&&e.plates.visible)for(const {p} of e.labelPoints){
     if(p.dot(camera.position)<=1.32)continue;
     const v=p.clone().project(camera),x=(1+v.x)*width/2,y=(1-v.y)*height/2;
     obstacles.push({left:x-59,right:x+59,top:y-15,bottom:y+15});
   }
   const placements=placeMagnitudes(visible,points.userData.events,bounds,obstacles,e.mobile);
   this.root.hidden=!placements.length;
   for(let i=0;i<Math.max(this.root.children.length,placements.length);i++){
     let button=this.root.children[i];
     const hit=placements[i];
     if(!hit){button.hidden=true;continue;}
     if(!button){
       button=document.createElement('button');
       button.innerHTML='<i></i><span></span>';
       button.onclick=()=>{if(!e.onSurfacePick&&this.layout===e.points)e.onSelect(button.event);};
       this.root.append(button);
     }
     const {event,x,y,cx,cy}=hit;
     button.hidden=false;
     if(button.event!==event){
       button.event=event;
       button.lastChild.textContent='M'+event.mag.toFixed(1);
       const title=button.lastChild.textContent+' · '+event.place+' · '+event.depth.toFixed(1)+' km deep';
       button.title=title;button.setAttribute('aria-label','Inspect '+title);
     }
     button.style.setProperty('--tone',eventColor(event,markerMode(e)));
     button.style.transform='translate3d('+(cx-27)+'px,'+(cy-22)+'px,0)';
     button.firstChild.style.width=Math.max(0,Math.hypot(x-cx,y-cy)-hit.r)+'px';
     button.firstChild.style.transform='rotate('+Math.atan2(y-cy,x-cx)+'rad)';
   }
 }
}
