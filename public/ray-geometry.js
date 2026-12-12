import {surfaceVector} from './section-geometry.js';

// Rotate the great circle into the cut face. The source is on the left,
// and increasing epicentral distance moves clockwise through the receiver.
export function rayFrame({event,receiver,distanceDegrees}){
 const a=surfaceVector(event),b=surfaceVector(receiver);
 const unit=v=>{const length=Math.hypot(...v);if(length<1e-8)throw new Error('Ambiguous section plane');return v.map(x=>x/length);};
 const x=unit(b.map((v,i)=>v-a[i])),y=unit(b.map((v,i)=>v+a[i]));
 const z=x.map((_,i)=>x[(i+1)%3]*y[(i+2)%3]-x[(i+2)%3]*y[(i+1)%3]);
 return {x,y,z,half:distanceDegrees*Math.PI/360};
}

export function rayPosition(sample,half,radius){
 const angle=sample[1]-half,r=1-sample[2]/radius;
 return [r*Math.sin(angle),r*Math.cos(angle),0];
}

export function rayAt(samples,time){
 if(time<=0)return samples[0];
 if(time>=samples.at(-1)[0])return samples.at(-1);
 let a=0,b=samples.length-1;
 while(b-a>1){
   const i=(a+b)>>1;
   if(samples[i][0]<=time)a=i;else b=i;
 }
 const t=(time-samples[a][0])/(samples[b][0]-samples[a][0]);
 return samples[a].map((v,i)=>v+(samples[b][i]-v)*t);
}

export function presetReceiver(event,degrees){
 const a=surfaceVector(event),angle=degrees*Math.PI/180,lon=event.lon*Math.PI/180;
 const east=[-Math.sin(lon),0,-Math.cos(lon)];
 const [x,y,z]=a.map((v,i)=>v*Math.cos(angle)+east[i]*Math.sin(angle));
 return {lat:Math.asin(y)*180/Math.PI,lon:Math.atan2(-z,x)*180/Math.PI};
}
