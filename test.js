'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {size,world,frame,presets} = require('./planet');
const settings = {water:51, palette:'lagoon', clouds:true, rings:true};
const sample = world('Andromeda');
const first = frame(sample,settings);
test('Stable seed, including canonically equivalent Unicode', () => {
  assert.deepEqual(frame(world('Andromeda'),settings), first);
  assert.deepEqual(frame(world('e\u0301'),settings),frame(world('é'),settings));
  assert.notDeepEqual(frame(world('andromeda'),settings),first);
});
test('One complete rotation returns to frame zero', () => {
  assert.deepEqual(frame(sample,settings,1), first);
  assert.notDeepEqual(frame(sample,settings,0.5),first);
});
test('Transparent sprites keep the disk opaque', () => {
  const pixels = frame(sample,settings,0,true);
  assert.equal(pixels.length,4*size*size);
  assert.equal(pixels[3],0);
  assert.equal(pixels[(size/2*size+size/2)*4+3],255);
  assert.equal(first[3],255);
});
test('Changing the controls affects the picture', () => {
  for (const override of [{clouds:false},{rings:false},{water:69}]) {
    assert.notDeepEqual(frame(sample,{...settings,...override}),first);
  }
  const different = new Set(Object.keys(presets).map(palette =>
    Buffer.from(frame(sample,{...settings,palette})).toString('base64')));
  assert.equal(different.size,Object.keys(presets).length);
});

test('All materials tile across the seam with and without a sky', () => {
  for (const palette of Object.keys(presets)) {
    const s = {...settings,palette};
    assert.deepEqual(frame(sample,s,-.25,true),frame(sample,s,.75,true));
    const a=frame(sample,s,.25), b=frame(sample,s,1.25);
    assert.deepEqual(a,b);
    for(let i=3;i<a.length;i+=4)assert.equal(a[i],255);
  }
});
test('Lighting, rings and a fine atlas work without regenerating the seed', () => {
  const high = frame(sample,settings,0,true,576);
  assert.equal(high.length,576*576*4);
  const fields = sample.fields;
  const dark = frame(sample,{...settings,sun:137},0,true,576);
  assert.notDeepEqual(dark,high);
  const noRing = frame(sample,{...settings,rings:false},0,true,576);
  let extension=0;
  for(let i=3;i<high.length;i+=4) if(!noRing[i] && high[i]) extension++;
  assert.ok(extension>1000);
  assert.equal(sample.fields,fields);
  assert.deepEqual(frame(sample,settings,0,true,576),high);
});
test('A quick thumbnail cannot contaminate the final render', () => {
  const preview=world('Andromeda',{preview:true});
  const icon=frame(preview,settings,0,true,96);
  assert.equal(icon.length,96*96*4);
  assert.notDeepEqual(frame(preview,settings),first);
  assert.deepEqual(frame(sample,settings),first);
});
