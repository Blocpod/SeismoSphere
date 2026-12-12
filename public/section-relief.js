import {sectionVector,SECTION_EARTH_KM} from './section-geometry.js';

// Along-track distance follows the same great circle as the 3D wedge.
// Positive cross-track distance points to the left of the bearing.
export function sectionLocation(frame,alongKm,crossKm=0){
 const v=sectionVector(alongKm,0,frame),a=crossKm/SECTION_EARTH_KM;
 const [x,y,z]=v.map((n,i)=>n*Math.cos(a)+frame.normal[i]*Math.sin(a));
 return {lat:Math.asin(Math.max(-1,Math.min(1,y)))*180/Math.PI,lon:Math.atan2(-z,x)*180/Math.PI};
}

// An oblique relief strip above the linear depth chart. Draw back to front
// so intervening ridges occlude valleys. Its front edge is the centerline.
export function sectionRelief(frame,grid){
 const cols=271,rows=21,heights=new Float32Array(rows*cols);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const p=sectionLocation(frame,frame.lengthKm*(i/270-.5),frame.halfWidthKm*(1-j/20));
   heights[j*cols+i]=grid.heightAt(p.lat,p.lon);
 }
 return heights;
}

export function paintRelief(canvas,heights){
 const ctx=canvas.getContext('2d');
 ctx.scale(2,2);
 const tint=(m,light)=>{
   const t=m<0?Math.exp(m/2600):Math.min(1,m/3750);
   const rgb=m<0?[8+23*t,36+137*t,82+128*t]:[56+181*t,126+106*t,98+122*t];
   return 'rgb('+rgb.map(c=>Math.round(c*light)).join(',')+')';
 };
 const y=(j,m)=>15+j*1.15-m*.00142;
 for(let j=0;j<=20;j++){
   const shift=16*(1-j/20);
   for(let i=0;i<=270;i++){
     const k=j*271+i,m=heights[k],top=y(j,m);
     const slope=(m-heights[i?k-1:k])+(m-heights[j?k-271:k]);
     const light=1+Math.max(-.65,Math.min(.7,slope/1350));
     ctx.fillStyle=tint(m,light);
     ctx.fillRect(shift+i,top,1.2,j===20?56-top:Math.max(2,y(j+1,heights[k+271])-top+1));
     if(j===20){
       ctx.fillStyle='#00102396';ctx.fillRect(i,top+1,1.1,56-top);
       ctx.fillStyle=m>=0?'#d8ffd9':'#79eaff';ctx.fillRect(i,top,1.2,.8);
     }
   }
 }
}

export function crustBands(samples,x,y){
 const colors=['#2282c8','#d0efff','#f3cf8a','#dca05b','#bd7856','#53bdb2','#377f99','#345688'];
 // One path per material. Keep the one-degree reference columns stepped.
 const paths=colors.map(()=>'');
 for(const [i,s] of samples.entries()){
   const left=x(((samples[i-1]??s).alongKm+s.alongKm)/2);
   const right=x(((samples[i+1]??s).alongKm+s.alongKm)/2);
   s.layers.slice(0,8).forEach((layer,j)=>{
     if(layer.present)paths[j]+='M'+left+' '+y(layer.topDepthKm)+'H'+right+'V'+y(layer.bottomDepthKm)+'H'+left+'Z';
   });
 }
 return paths.map((path,i)=>path?'<path d="'+path+'" fill="'+colors[i]+'"/>':'').join('');
}
