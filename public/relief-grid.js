export const RELIEF_RADIUS_M=6371008.8;
export const denseGrid={width:3600,height:1800,latitudeStart:-89.95,longitudeStart:-179.95,
 latitudeStep:.1,longitudeStep:.1,sha256:'d57148643b6fec909ca9728f685b0df27a8176eab88986ca20d6b639be33b84b',
 method:'Mean of each 6 × 6 block of rounded ETOPO 60″ cells, rounded to metres. South to north, west to east.'};
// Encode depth, east and north rise, and convexity once per grid. Filtering
// the signed channels at each mip level keeps broad ranges at orbital zoom.
// The original south-to-north signed grid remains the measurement source.
export function terrainPixels(values,width,height){
 const pixels=new Uint8ClampedArray(4*values.length);
 for(let y=0;y<height;y++){
  const row=y*width,south=Math.max(0,y-1)*width,north=Math.min(height-1,y+1)*width;
  const spacing=Math.max(.15,Math.sin(Math.PI*(y+.5)/height));
  for(let x=0;x<width;x++){
   const i=row+x,z=values[i],offset=4*i;
   const e=values[x===width-1?row:i+1],w=values[x===0?row+width-1:i-1];
   const n=values[north+x],s=values[south+x];
   pixels[offset]=-z*255/11000;
   pixels[offset+1]=128+(e-w)/spacing*.037;
   pixels[offset+2]=128+(n-s)*.037;
   pixels[offset+3]=128+(4*z-e-w-n-s)*.036;
  }
 }
 return new Uint8Array(pixels.buffer);
}
export function reliefGrid(bytes,metadata){
 const {width,height,latitudeStart,longitudeStart,latitudeStep,longitudeStep}=metadata;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width*height>4000000&&!(width===denseGrid.width&&height===denseGrid.height)||bytes.byteLength!==width*height*2||![latitudeStart,longitudeStart,latitudeStep,longitudeStep].every(Number.isFinite)||latitudeStep<=0||longitudeStep<=0||Math.abs(width*longitudeStep-360)>1e-7||Math.abs(height*latitudeStep-180)>1e-7)throw new Error('Invalid relief grid dimensions or global coverage.');
 const view=new DataView(bytes),values=new Int16Array(width*height);let south=0,north=0;for(let i=0;i<values.length;i++){values[i]=view.getInt16(i*2,true);if(values[i]<-12000||values[i]>10000)throw new Error('Invalid relief elevation.');}for(let x=0;x<width;x++){south+=values[x]/width;north+=values[(height-1)*width+x]/width;}
 const wrap=x=>(x%width+width)%width;
 function indices(lat,lon){if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw new Error('Enter latitude −90…90 and longitude −180…180.');return {x:((lon-longitudeStart)/longitudeStep%width+width)%width,y:(lat-latitudeStart)/latitudeStep};}
 function heightAt(lat,lon){const {x,y}=indices(lat,lon),x0=Math.floor(x),fx=x-x0,y0=Math.max(0,Math.min(height-1,Math.floor(y))),y1=Math.max(0,Math.min(height-1,y0+1)),fy=Math.max(0,Math.min(1,y-y0)),a=values[y0*width+x0]*(1-fx)+values[y0*width+wrap(x0+1)]*fx,b=values[y1*width+x0]*(1-fx)+values[y1*width+wrap(x0+1)]*fx;let value=a*(1-fy)+b*fy;
  if(lat<latitudeStart){const t=(latitudeStart-lat)/(latitudeStart+90);value=a*(1-t)+south*t;}
  const lastLat=latitudeStart+(height-1)*latitudeStep;if(lat>lastLat){const t=(lat-lastLat)/(90-lastLat);value=a*(1-t)+north*t;}return value;}
 function nearest(lat,lon){const {x,y}=indices(lat,lon),column=wrap(Math.round(x)),row=Math.max(0,Math.min(height-1,Math.round(y)));return {row,column,lat:latitudeStart+row*latitudeStep,lon:longitudeStart+column*longitudeStep,elevationM:values[row*width+column],interpolatedM:heightAt(lat,lon)};}
 return {values,heightAt,nearest};
}
export function reliefRadius(elevationM,scale,exposeSeafloor){if(!Number.isFinite(elevationM)||elevationM<-12000||elevationM>10000||![1,5,20,50].includes(scale))throw new Error('Invalid relief height or display scale.');return 1+(exposeSeafloor?elevationM:Math.max(0,elevationM))*scale/RELIEF_RADIUS_M;}
