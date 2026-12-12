export function pulseForecasts(children,time,asOf,enabled,opacity){
  const wave=enabled ? .88+.12*Math.sin(time/4500*Math.PI*2) : 1;
  for(const child of children){
    const watch=child.userData.forecast;
    if(watch&&child.userData.coreWave){
      const active=!watch.replayResult&&asOf>=watch.validFrom&&asOf<watch.validUntil;
      child.userData.coreWave.value=active?wave:1;
    }
    const pulse=child.userData.forecastPulse;if(!pulse)continue;
    const active=!pulse.watch?.replayResult&&asOf>=pulse.from&&asOf<pulse.until;
    child.material.opacity=pulse.opacity*(active?wave:1)*(opacity?.(pulse.watch)??1);
  }
}
