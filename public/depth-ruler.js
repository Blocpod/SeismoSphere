export function inspectionRuler(depth){
 if(!Number.isFinite(depth)||depth<=300)return '';
 const max=Math.max(700,Math.ceil(depth/100)*100);
 return `<div class="depth-inspection">
  <div id="depth-track" style="--depth:${100*depth/max}%" role="img" aria-label="Catalog depth ${depth.toFixed(1)} km on a linear scale from zero to ${max} km">
   <i></i><span>0</span><span>${max/2}</span><span>${max} km</span>
  </div>
  <button type="button" class="secondary" id="replay-depth">Replay depth</button>
 </div>
 <div class="depth-scrubber" hidden>
  <span>Depth probe</span><strong></strong>
  <input type="range" id="probe-depth" min="0" max="${depth}" step="any" value="${depth}" aria-label="Probe depth in kilometers">
  <button class="secondary" id="probe-layers" type="button">Locate mantle boundaries</button>
  <div id="probe-reference" hidden></div>
 </div>`;
}

export function depthRuler(depth){
 if(!Number.isFinite(depth))return '';
 const min=Math.min(0,Math.floor(depth/100)*100),max=Math.max(700,Math.ceil(depth/100)*100),y=value=>20+(value-min)/(max-min)*140;
 const step=max-min>1000?500:100,ticks=[];
 for(let value=min;value<=max;value+=step)ticks.push(`<path d="M62 ${y(value)}h12"/><text x="54" y="${y(value)+4}" text-anchor="end">${value} km</text>`);
 const label=`${depth.toFixed(1)} km catalog depth`,point=y(depth);
 return `<figure class="event-depth-ruler"><svg viewBox="0 0 250 185" role="img" aria-label="${label}. Linear kilometer scale, independent of globe depth exaggeration."><path d="M68 20V160"/>${ticks.join('')}<path class="depth-indicator" d="M80 ${point}H222"/><circle class="depth-indicator" cx="68" cy="${point}" r="4"/><text class="depth-value" x="92" y="${Math.max(14,point-8)}">${depth.toFixed(1)} km</text></svg><figcaption>Catalog depth below surface · linear km scale</figcaption></figure>`;
}
