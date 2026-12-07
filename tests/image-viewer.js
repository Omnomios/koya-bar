import assert from './assert.js';
import { imageTextureCache, imageView } from '../apps/image-viewer-model.js';

export function test() {
  const view = imageView();
  view.resize(800, 600, 2);
  view.setImage({ width: 2000, height: 1000 });
  assert.deepEqual(view.rect, { min: { x: 0, y: 100 }, max: { x: 800, y: 500 } });
  assert.equal(view.percent, 80);
  assert.equal(view.canPan, false);

  view.zoom(1.25, { x: 600, y: 300 });
  assert.deepEqual(view.rect, { min: { x: -150, y: 50 }, max: { x: 850, y: 550 } });
  assert.equal(view.canPan, true);
  view.pan(-1000, 0);
  assert.equal(Math.round(view.rect.max.x), 800);

  view.fit();
  view.zoom(1.25, { x: 600, y: 300 }, { x: 630, y: 300 });
  assert.deepEqual(view.rect, { min: { x: -120, y: 50 }, max: { x: 880, y: 550 } });

  view.actual();
  assert.equal(view.percent, 100);
  assert.deepEqual(view.rect, { min: { x: -100, y: 50 }, max: { x: 900, y: 550 } });
  view.resize(800, 600, 1);
  assert.equal(view.percent, 100);
  assert.deepEqual(view.rect, { min: { x: -600, y: -200 }, max: { x: 1400, y: 800 } });

  view.setImage({ width: 320, height: 200 });
  assert.equal(view.percent, 100);
  assert.deepEqual(view.rect, { min: { x: 240, y: 200 }, max: { x: 560, y: 400 } });
}

export async function testTextureCache() {
  const calls = [], released = [];
  const versions = new Map([['next', '1'], ['old-folder', '1']]);
  let finishOldFolder;
  const cache = imageTextureCache({
    load: (uri, limit) => {
      calls.push([uri, Boolean(limit)]);
      const image = { texture: `${uri}-${versions.get(uri)}`, version: versions.get(uri), width: 2000, height: 1500 };
      return uri === 'old-folder' ? new Promise(resolve => { finishOldFolder = () => resolve(image); }) : Promise.resolve(image);
    },
    release: image => released.push(image.texture),
    version: uri => versions.get(uri),
    report: error => assert.fail(String(error))
  });

  const imageSize = { width: 2000, height: 1500 };
  cache.prefetch('next', imageSize);
  const hit = await cache.take('next');
  assert.deepEqual(calls, [['next', true]]);
  cache.remember('next', hit);
  versions.set('next', '2');
  assert.equal((await cache.take('next')).texture, 'next-2');
  assert.deepEqual(calls, [['next', true], ['next', false]]);

  cache.prefetch('oversized', { width: 6000, height: 4000 });
  cache.prefetch('old-folder', imageSize);
  await Promise.resolve();
  cache.keep([]);
  finishOldFolder();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls, [['next', true], ['next', false], ['old-folder', true]]);
  assert.deepEqual(released, ['next-1', 'old-folder-1']);
}
