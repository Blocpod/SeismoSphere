import {makeSection,SECTION_EARTH_KM as R} from './section-geometry.js';
import {watchLayout} from './forecast-sources.js';

export function regionAt(data,{lat,lon}){
 if(!data||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
 const west=lon<0&&lon!==-180;
 const band=data.bands[(lat<0?182:0)+(west?91:0)+Math.floor(Math.abs(lat))];
 let i=0;
 while(i+2<band.length&&band[i+2]<=Math.abs(lon))i+=2;
 const number=band[i+1];
 const name=data.names[number-1].toLowerCase().replace(/\b[a-z]+/g,(s,index)=>{
  if(index&&['of','the','and','in','off'].includes(s))return s;
  if(['nw','ne','sw','se','usa'].includes(s))return s.toUpperCase();
  return s[0].toUpperCase()+s.slice(1);
 });
 return {name,number};
}

// Inverse of watchLayout's north-up azimuthal equidistant projection.
// x and y are screen offsets from the target, in kilometres.
export function watchLocation(center){
 const {radial,tangent,normal}=makeSection({lat:center.lat,lon:center.lon});
 return (x,y)=>{
  const distance=Math.hypot(x,y);
  if(!distance)return center;
  if(distance>=Math.PI*R)return null;
  const c=Math.cos(distance/R),s=Math.sin(distance/R)/distance;
  const component=i=>radial[i]*c-(normal[i]*x+tangent[i]*y)*s;
  const a=component(0),b=component(1),d=component(2);
  return {lat:Math.atan2(b,Math.hypot(a,d))*180/Math.PI,lon:Math.atan2(-d,a)*180/Math.PI};
 };
}

// Shade only the verified static global grid. The geography is context, never
// an input to the watch model or a replacement for a missing route.
export function terrain(ctx,center,kmPerPixel,grid){
 const {width:w,height:h}=ctx.canvas,at=watchLocation(center);
 const image=ctx.createImageData(w,h),pixels=image.data;
 const previous=new Float32Array(w);
 let left=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=at((x+.5-w/2)*kmPerPixel,(y+.5-h/2)*kmPerPixel);
  if(!p)continue;
  const m=grid.heightAt(p.lat,p.lon),i=4*(y*w+x);
  const gradient=(x?m-left:0)+(y?m-previous[x]:0);
  const light=1+Math.min(.55,Math.max(-.55,gradient/Math.max(720,kmPerPixel*45)));
  left=previous[x]=m;
  if(m>=0){
   const t=Math.min(1,m/3900);
   pixels[i]=(63+139*t)*light;
   pixels[i+1]=(126+62*t)*light;
   pixels[i+2]=(101+44*t)*light;
  }else{
   const shelf=Math.exp(m/2460);
   pixels[i]=(6+8*shelf)*light;
   pixels[i+1]=(25+91*shelf)*light;
   pixels[i+2]=(55+108*shelf)*light;
  }
  pixels[i+3]=255;
 }
 ctx.putImageData(image,0,0);
}

function tile(canvas,f,grid){
 const ctx=canvas.getContext('2d'),half=canvas.width/2;
 const radius=half*.48,scale=radius/f.radiusKm;
 if(grid)terrain(ctx,f.center,1/scale,grid);
 ctx.translate(half,half);
 const {axis,traces}=watchLayout(f);
 const glow=ctx.createRadialGradient(0,0,0,0,0,radius*1.4);
 glow.addColorStop(0,'#ffce72ac');glow.addColorStop(.56,'#ff72302e');
 glow.addColorStop(.71,'#ff863766');glow.addColorStop(1,'#f94f2300');
 ctx.fillStyle=glow;ctx.fillRect(-half,-half,2*half,2*half);
 ctx.beginPath();
 for(const points of traces){
  ctx.moveTo(points[0].x*scale,points[0].y*scale);
  for(const p of points)ctx.lineTo(p.x*scale,p.y*scale);
 }
 ctx.strokeStyle='#021a30';ctx.lineWidth=5;ctx.stroke();
 ctx.strokeStyle='#66efff';ctx.lineWidth=2.5;ctx.stroke();
 ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);
 ctx.strokeStyle='#ffd68a';ctx.lineWidth=2;ctx.stroke();
 if(axis){
  ctx.beginPath();
  ctx.ellipse(0,0,axis.minorKm*scale,axis.majorKm*scale,axis.bearing*Math.PI/180,0,Math.PI*2);
  ctx.fillStyle='#ffb4348c';ctx.fill();
  ctx.strokeStyle='#fff2be';ctx.stroke();
 }
 ctx.rotate(Math.PI/4);ctx.fillStyle='#fff6ca';ctx.fillRect(-5,-5,10,10);
}

export function setupWatchMaps(earth,list){
 let regions;
 function label(canvas){
  const f=canvas.watch;
  if(!regions||!f.region?.startsWith('Fulcrum near '))return;
  const region=regionAt(regions,f.center);
  if(!region)return;
  const heading=canvas.parentElement.querySelector('strong');
  heading.textContent=region.name;
  heading.title=f.region+' · Flinn–Engdahl '+region.number;
  const coordinates=document.createElement('span');
  coordinates.className='watch-coords';
  const {lat,lon}=f.center;
  coordinates.textContent=Math.abs(lat).toFixed(1)+'°'+(lat<0?'S':'N')+' '+Math.abs(lon).toFixed(1)+'°'+(lon<0?'W':'E');
  heading.append(coordinates);
 }
 fetch('/assets/watch-regions.json').then(r=>r.ok?r.json():null).then(data=>{
  if(data?.bands?.length!==364||data.names?.length!==757)return;
  regions=data;
  list.querySelectorAll('canvas').forEach(label);
 }).catch(()=>{}); // Original model labels remain usable offline.
 const cache=new Map();
 function draw(canvas){
  const f=canvas.watch,grid=earth?.relief?.grid;
  const key=JSON.stringify([!!grid,f.center.lat,f.center.lon,f.radiusKm,f.engine,f.path]);
  let image=cache.get(key);
  if(!image){
   image=document.createElement('canvas');
   image.width=image.height=144;
   tile(image,f,grid);
   if(cache.size>=40)cache.delete(cache.keys().next().value);
   cache.set(key,image);
  }
  canvas.getContext('2d').drawImage(image,0,0);
 }
 const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting&&target.isConnected){
   draw(target);observer.unobserve(target);
  }
 },{root:list,rootMargin:'100px 0px'});
 function preview(row){
  if(!earth)return;
  const watch=row?.querySelector('canvas')?.watch??null;
  if(earth.previewWatch===watch)return;
  earth.previewWatch=watch;
  earth.needsFrame=true;
 }
 const row=el=>el?.closest?.('.forecast-row');
 list.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')preview(row(e.target));});
 list.addEventListener('pointerout',e=>{if(e.pointerType!=='touch')preview(row(e.relatedTarget));});
 list.addEventListener('focusin',e=>preview(row(e.target)));
 list.addEventListener('focusout',e=>preview(row(e.relatedTarget)));
 let inspector;
 function paint(){
  const grid=earth?.relief?.grid;
  if(!grid||!inspector?.canvas.isConnected)return;
  const {canvas,center,extent}=inspector;
  terrain(canvas.getContext('2d'),center,extent/134,grid);
 }
 if(earth){
  earth.watchRegion=f=>f.region?.startsWith('Fulcrum near ')?regionAt(regions,f.center)?.name:null;
  earth.onWatchRelief=()=>{
   for(const c of list.querySelectorAll('canvas'))observer.observe(c);
   paint();
  };
 }
 return {
  bind(watches){
   preview(null);
   observer.disconnect();
   list.querySelectorAll('canvas').forEach((c,i)=>{c.watch=watches[i];label(c);observer.observe(c);});
  },
  region:center=>regionAt(regions,center),
  inspect(svg,center,extent,measure){
   inspector=null;
   if(!svg||!(extent>0))return;
   const canvas=document.createElement('canvas');
   canvas.width=600;canvas.height=332;canvas.setAttribute('aria-hidden','true');
   svg.before(canvas);
   inspector={canvas,center,extent};paint();
   const at=watchLocation(center);
   svg.addEventListener('click',e=>{
    if(e.target.closest('[data-source]'))return;
    const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const p=at((pos.x-150)*extent/67,(pos.y-83)*extent/67);
    if(!p)return;
    measure(p);
   });
  }
 };
}
