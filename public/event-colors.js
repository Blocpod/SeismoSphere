// Bands use the reported value before rounding. Sections and X-ray always
// share the depth scale with the profile alongside them.
export const eventKeys={
  magnitude:[['#72eaff','M <4'],['#ffd257','M4–<5'],['#ff7841','M5–<6'],['#ff365b','M6+']],
  depth:[['#7ce4d1','Shallow <70 km'],['#ffb85f','Intermediate 70–300 km'],['#b89aff','Deep >300 km']]
};
// Cap projection compression for legibility at grazing angles.
export const ringTilt=.66;
export function eventColor(event,mode){
  const index=mode==='magnitude'?
    (event.mag>=6?3:event.mag>=5?2:event.mag>=4?1:0):
    (event.depth>300?2:event.depth>=70?1:0);
  return eventKeys[mode][index][0];
}
export function markerMode(earth){
  return earth.scientific||earth.xray||earth.geology?.section||earth.geology?.curvedPath||earth.colorByDepth?'depth':'magnitude';
}
