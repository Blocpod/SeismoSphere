import * as THREE from 'three';
import {unit} from './fault-geometry.js';
import {volcanoBeacons} from './volcano-beacons.js';
import {volcanoAnimationState,weeklyPulseRange} from './volcano-animation-state.js';
export class VolcanoPulses{
 constructor(owner,weekly=false){
  this.owner=owner;this.weekly=weekly;this.nasa=owner===owner.earth.nasaVolcanoes;this.enabled=true;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');ctx.strokeStyle='white';ctx.lineWidth=3;ctx.beginPath();ctx.arc(32,32,26,0,Math.PI*2);ctx.stroke();this.texture=new THREE.CanvasTexture(canvas);
  const label=document.createElement('label');label.className='check';const input=document.createElement('input');input.type='checkbox';input.checked=true;input.id=this.nasa?'nasa-animate':weekly?'weekly-animate':'volcano-activity-animate';label.append(input,document.createTextNode('Animate fresh source markers'));owner.dialog.querySelector('.form-grid').append(label);
  this.note=document.createElement('p');this.note.className='muted';this.note.setAttribute('role','status');label.parentElement.after(this.note);input.onchange=()=>{this.enabled=input.checked;this.tick();};
 }
 locate(record){
  const layer=this.owner,earth=layer.earth;
  if(!layer.eligible()||layer.selected!==record)return;
  earth.clearForVolcano();
  if(earth.mobile)document.querySelector('[data-mobile="earth"]')?.click();
  earth.setXray(false);
  earth.focus(record,1.28,false,{regional:true});
  earth.volcanoFocus={layer,record};
 }
 draw(rows,color){
  if(this.weekly||this.nasa){
   const dated=rows.map(row=>({row,time:this.nasa?row.date:Date.parse(row.publishedAt)})).filter(item=>Number.isFinite(item.time)).sort((a,b)=>a.time-b.time);
   this.times=dated.map(item=>item.time);
   rows=dated.map(item=>item.row);
   this.range=null;
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(rows.flatMap(v=>unit(v).map(x=>x*1.018)),3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(rows.flatMap(v=>new THREE.Color(color(v)).toArray()),3));
  this.points=this.owner.earth.surfacePoints(geometry,{map:this.texture,transparent:true,opacity:.5,size:30,sizeAttenuation:false,vertexColors:true,depthWrite:false,toneMapped:false});
  this.beacons=volcanoBeacons(geometry);
  this.owner.group.add(this.points,this.beacons);
  this.tick();
 }
 state(){
  const now=Date.now(),o=this.owner,s=o.getState();
  if((this.weekly||this.nasa)&&this.points&&(!this.range||now<this.range.checkedAt||now>=this.range.nextChange)){
   this.range={...weeklyPulseRange(this.times,now),checkedAt:now};
   this.points.geometry.setDrawRange(this.range.start,this.range.count);
   const stride=this.beacons.userData.verticesPerSite;
   this.beacons.geometry.setDrawRange(this.range.start*stride,this.range.count*stride);
  }
  const markerCount=this.weekly||this.nasa?this.range?.count:this.points?.geometry.attributes.position.count;
  const state=volcanoAnimationState({enabled:this.enabled&&o.enabled,eligible:o.eligible(),live:s.live,scientific:o.earth.scientific,reduced:o.earth.reduced,checkedAt:o.data?.checkedAt,nasa:this.nasa,weekly:this.weekly,publishedAt:Date.parse(o.data?.publication?.publishedAt),markerCount:markerCount??0,error:o.lastError||o.data?.feed?.error,now});
  return {...state,animatedMarkers:state.active?markerCount:0};
 }
 tick(){
  const state=this.state();
  if(this.points){
   const phase=(performance.now()%4000)/4000;
   this.points.visible=this.beacons.visible=state.active;
   this.beacons.material.uniforms.phase.value=phase;
   this.points.material.size=22+phase*30;
   this.points.material.opacity=.6*(1-phase);
  }
  const text=state.reason+'. '+state.meaning;
  if(this.note.textContent!==text)this.note.textContent=text;
 }
 evidence(){return {...this.state(),source:this.nasa?'NASA EONET point dates within nine days':this.weekly?'Smithsonian weekly reports':'USGS elevated ground alert or aviation code',periodSeconds:4,sizeCssPixels:[22,52]};}
}
