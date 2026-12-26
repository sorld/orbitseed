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
