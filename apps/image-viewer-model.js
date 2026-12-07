const clamp = (value, lo, hi) => Math.max(lo, Math.min(value, hi));
// RGBA textures under this limit use at most 64 MiB each with mipmaps.
const CACHE_PIXELS = 12 * 1024 * 1024;
const canCache = image => image.width * image.height <= CACHE_PIXELS;

export function imageTextureCache({ load, release, version, report }) {
  const entries = new Map();
  let prefetching = false;
  const discard = pending => pending?.then(image => image && release(image)).catch(report);
  return {
    async take(uri) {
      const pending = entries.get(uri);
      if (pending) {
        entries.delete(uri);
        const cached = await pending;
        if (cached && cached.version === version(uri)) return cached;
        if (cached) discard(Promise.resolve(cached));
      }
      return load(uri);
    },
    prefetch(uri, current) {
      // Adjacent files often share a resolution. Paging through oversized
      // photos should not repeatedly start a speculative decode that won't fit.
      if (!uri || !canCache(current) || prefetching || entries.has(uri)) return;
      prefetching = true;
      entries.set(uri, Promise.resolve().then(() => load(uri, CACHE_PIXELS))
        .catch(() => undefined).finally(() => { prefetching = false; }));
    },
    remember(uri, image) {
      if (!canCache(image)) { discard(Promise.resolve(image)); return; }
      discard(entries.get(uri));
      entries.set(uri, Promise.resolve(image));
    },
    keep(nearby) {
      for (const [uri, pending] of entries) {
        if (nearby.includes(uri)) continue;
        entries.delete(uri);
        discard(pending);
      }
    }
  };
}

export function imageView() {
  let viewport = { x: 1, y: 1 }, size, outputScale = 1;
  let scale = 1, offset = { x: 0, y: 0 }, mode = 'fit';
  const actual = () => 1 / outputScale;
  const fit = () => Math.min(actual(), viewport.x / size.x, viewport.y / size.y);
  const bounds = () => {
    const width = size.x * scale, height = size.y * scale;
    return { x: Math.max(0, (width - viewport.x) / 2), y: Math.max(0, (height - viewport.y) / 2) };
  };
  const constrain = () => {
    const limit = bounds();
    offset = { x: clamp(offset.x, -limit.x, limit.x), y: clamp(offset.y, -limit.y, limit.y) };
  };
  const reset = next => {
    mode = next;
    if (size) scale = mode === 'fit' ? fit() : actual();
    offset = { x: 0, y: 0 };
  };
  return {
    setImage(image) { size = image && { x: image.width, y: image.height }; reset('fit'); },
    resize(width, height, nextScale) {
      viewport = { x: Math.max(1, width), y: Math.max(1, height) };
      // Keep the same physical zoom when the surface moves between outputs.
      scale *= outputScale / nextScale;
      outputScale = nextScale;
      if (!size) return;
      if (mode === 'fit') reset(mode);
      else { scale = mode === 'actual' ? actual() : clamp(scale, fit(), 8 * actual()); constrain(); }
    },
    fit() { reset('fit'); },
    actual() { reset('actual'); },
    zoom(factor, point = { x: viewport.x / 2, y: viewport.y / 2 }, destination = point) {
      if (!size) return;
      const next = clamp(scale * factor, fit(), 8 * actual());
      if (next === fit()) { reset('fit'); return; }
      const ratio = next / scale;
      const x = point.x - viewport.x / 2, y = point.y - viewport.y / 2;
      offset = { x: destination.x - viewport.x / 2 - (x - offset.x) * ratio,
        y: destination.y - viewport.y / 2 - (y - offset.y) * ratio };
      scale = next;
      mode = 'zoom';
      constrain();
    },
    pan(x, y) { offset = { x: offset.x + x, y: offset.y + y }; constrain(); },
    get canPan() { if (!size) return false; const limit = bounds(); return limit.x > 0 || limit.y > 0; },
    get percent() { return scale * outputScale * 100; },
    get rect() {
      const x = (viewport.x - size.x * scale) / 2 + offset.x;
      const y = (viewport.y - size.y * scale) / 2 + offset.y;
      return { min: { x, y }, max: { x: x + size.x * scale, y: y + size.y * scale } };
    }
  };
}
