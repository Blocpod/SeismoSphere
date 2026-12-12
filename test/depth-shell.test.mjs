import test from 'node:test';
import assert from 'node:assert/strict';
import {depthBand,depthDistribution} from '../public/depth-band.js';
import {depthShellLegend} from '../public/figure.js';

test('the depth histogram retains shallow negative depths and includes its right endpoint',()=>{
  const events=[-2.1,0,70,300,601.71,730,NaN].map(depth=>Object.freeze({depth}));
  const {deepest,min,max,bins}=depthDistribution(events);
  assert.equal(deepest,events[5]);
  assert.deepEqual([min,max],[-10,730]);
  assert.equal(bins.at(-1),1);
  assert.equal(bins.reduce((a,b)=>a+b),6);
  assert.equal(depthDistribution([]).deepest,null);
});

test('a shell sweeps raw depths inclusively regardless of the visual scale or the core limit',()=>{
  const events=[-5,0,574.999,575,600.2,625,625.001].map(depth=>Object.freeze({depth}));
  assert.deepEqual(depthBand(events,0,5,1).indices,[0,1]);
  for(const scale of [1,5,10,25]){
    const band=depthBand(events,600,25,scale);
    assert.deepEqual(band.indices,[3,4,5]);
    assert.equal(band.count,3);
    assert.equal(band.total,7);
    assert.equal(band.clamped,scale===25);
    assert.equal(band.radius,scale===25?.04:1-600*scale/6371.0088);
    const label=depthShellLegend({depthShell:band});
    assert.match(label,/600 ± 25 km · 3 of 7 events/);
    assert.equal(label.includes('clamp'),band.clamped);
  }
  assert.equal(depthShellLegend({}), '');
  assert.deepEqual(depthBand([],300,50,1).indices,[]);
});
