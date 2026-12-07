import * as Compositor from 'Koya/Compositor';
import * as Texture from 'Koya/Image';
import * as Event from 'Helix/Event';
import * as Engine from 'Helix/Engine';
import * as Log from 'Helix/Log';
import * as Desktop from 'Module/desktop';
import * as Hypr from 'Module/hypr';
import * as Images from 'Module/image-viewer';
import { session as Bus } from 'Module/dbus';
import * as UI from './theme-ui.js';
import { button, children, text } from './touch-ui.js';
import { controlCursor, destroySurface, dragCursor } from './cursor.js';
import { chooseImage } from './portal.js';
import { windowLayout } from './window-layout.js';
import { AUTO, BORDER, CLEAR, FONT, FONT_STRONG, SPACE, SURFACE, TEXT, TYPE, configureTheme } from './theme.js';
import { imageTextureCache, imageView } from './image-viewer-model.js';

const TITLE = 'Koya Image Viewer', APP_ID = 'koya-image-viewer', TOOLBAR = 48, CONTROL = 34, CHROME = TOOLBAR + 1;
const IDLE_MESSAGE = 'Open a JPEG, PNG or WebP image';
const decimal = value => value < 10 ? Number(value.toFixed(1)) : Math.round(value);

async function start(source) {
  await configureTheme(Desktop.loadPreferences());
  const initialSize = { x: 1000, y: 700 };
  const win = await Compositor.createWindow({ role: 'window', appId: APP_ID, title: TITLE,
    size: initialSize, msaaSamples: 1, acceptPointerEvents: true });
  const view = imageView();
  let files = [], selected = -1, folderRevision = 0, wanted, loading = false, direction = 1;
  let current, picture, image, closed = false, choosing = false, drag, pinch, drawTimer, lastZoom, viewport;
  let fullscreen = false, fullscreenPending = false, toolbarVisible = true, trackingFullscreen = false;
  const report = error => { if (!closed) Log.error('Image viewer: ' + error); };
  const release = decoded => { if (!closed) return Texture.destroy(win, decoded.texture); };
  const textures = imageTextureCache({ load: (uri, maxPixels = 0) => Images.load(win, uri, maxPixels),
    version: Images.version, release, report });
  await UI.setClearColour(win, SURFACE.background);

  const stagePointer = controlCursor(win, () => view.canPan ? 'grab' : 'default');
  const [root, toolbar, header, stage] = await Promise.all([
    UI.createElement(win, { layout: { type: 'none' }, item: { size: AUTO }, onHover: event => {
      if (fullscreen && event.source === 'mouse') showToolbar(event.phase !== 'leave' && event.local.y < CHROME).catch(report);
    } }),
    UI.createElement(win, { layout: { type: 'column' }, item: { position: { x: 0, y: 0 }, size: { x: 'auto', y: CHROME }, order: 1 } }),
    UI.createElement(win, { renderable: { type: 'box', colour: SURFACE.card }, contentAlign: 'fill',
      layout: { type: 'row', alignItems: 'center', gap: SPACE.s, padding: { l: SPACE.m, r: SPACE.m } },
      item: { size: { x: 'auto', y: TOOLBAR }, order: 0 } }),
    UI.createElement(win, { renderable: { type: 'box', colour: CLEAR }, layout: { type: 'none' }, contentAlign: 'fill',
      item: { size: AUTO, margin: { t: CHROME } }, clipToBounds: true, onScroll: scroll, onDrag: pan, onTransform: transform,
      onHover: stagePointer,
      onActivate: event => { if (fullscreen && event.source === 'touch') showToolbar(event.local.y < CHROME).catch(report); } })
  ]);
  const dragPointer = dragCursor(win, 'grabbing');
  const controlLabels = new Map();
  const [open, captions, previous, next, position, fit, actual, screen, dismiss, separator, message] = await Promise.all([
    control('Open…', 74, openDialog),
    UI.createElement(win, { layout: { type: 'column', justifyContent: 'center' },
      item: { size: { x: 0, y: TOOLBAR }, flexGrow: 1, minSize: { x: 0, y: 0 } }, clipToBounds: true }),
    control('‹', CONTROL, () => step(-1), { size: 24 }),
    control('›', CONTROL, () => step(1), { size: 24 }),
    text(win, null, '', TYPE.caption, 75, TOOLBAR, TEXT.secondary),
    control('Fit', 44, () => { view.fit(); draw(); }),
    control('100%', 55, () => { view.actual(); draw(); }),
    control('Fullscreen', 114, () => setFullscreen(!fullscreen).catch(report)),
    control('×', CONTROL, () => close().catch(report), { size: 21, colour: CLEAR }),
    UI.createElement(win, { renderable: { type: 'box', colour: BORDER.divider },
      item: { size: { x: 'auto', y: 1 }, order: 1 }, contentAlign: 'fill' }),
    text(win, null, source ? 'Opening image…' : IDLE_MESSAGE, TYPE.body, 'auto', 'auto', TEXT.secondary)
  ]);
  const caption = (id, value, size, colour, font) => UI.createElement(win, { id,
    renderable: { type: 'text', string: value, size, colour, font, metricsBasis: 'line', justify: 'left', vAlign: 'center' },
    item: { size: { x: 'auto', y: 17 } }, contentAlign: { x: 'start', y: 'center' }, clipToBounds: true });
  const [filename, details] = await children(win, captions, [
    caption('viewer-filename', '', TYPE.detail, TEXT.primary, FONT_STRONG),
    caption('viewer-details', '', TYPE.caption, TEXT.secondary, FONT)
  ]);
  await Promise.all([
    children(win, header, [open, captions, previous, next, position, fit, actual, screen, dismiss]),
    children(win, toolbar, [header, separator]),
    children(win, root, [stage, toolbar]),
    UI.attach(win, stage, message),
    UI.setHitTarget(win, message, false)
  ]);
  await UI.attachRoot(win, root);
  const refreshViewport = async () => {
    const info = await Compositor.getWindowInfo(win);
    if (closed) return;
    const width = Number(info.width) || initialSize.x, height = Number(info.height) || initialSize.y;
    const fractional = Number(info.fractionalScale);
    const scale = fractional > 0 && fractional !== 1 ? fractional : Number(info.bufferScale) || 1;
    const canvasHeight = height - (fullscreen ? 0 : CHROME);
    const next = `${width}/${canvasHeight}/${scale}`;
    if (next === viewport) return;
    viewport = next;
    view.resize(width, canvasHeight, scale);
    draw();
  };
  await refreshViewport();
  const stopLayout = windowLayout(win, refreshViewport);
  // Wayland can change a surface's scale without a resize event.
  const scaleCheck = setInterval(() => { if (image) refreshViewport().catch(report); }, 500);
  const stateChanged = event => {
    if (event.interface === 'org.koya.Shell1' && event.member === 'StateChanged') configureTheme(Desktop.loadPreferences()).catch(report);
  };
  // Read saved colours even when the shell is stopped. The signal only keeps open viewers in sync.
  Bus.connect().then(() => {
    if (closed) return;
    Bus.onSignal(stateChanged);
    return Bus.addMatch("type='signal',sender='org.koya.Shell1',interface='org.koya.Shell1',member='StateChanged'");
  }).catch(() => {});
  let modifiers = 0;
  const onModifiers = event => { if (event.id === win) modifiers = event.depressed | event.latched; };
  async function close({ id } = { id: win }) {
    if (id !== win || closed) return;
    closed = true;
    textures.keep([]);
    clearTimeout(drawTimer);
    clearInterval(scaleCheck);
    stopLayout();
    if (trackingFullscreen) Hypr.off('fullscreen', fullscreenChanged);
    Bus.offSignal(stateChanged);
    Event.off('keyDown', key);
    Event.off('keyRepeat', repeat);
    Event.off('keyModifiers', onModifiers);
    Event.off('windowClosed', close);
    try { await destroySurface(win); } finally { Engine.quit(); }
  }
  Event.on('windowClosed', close);
  Event.on('keyModifiers', onModifiers);
  Event.on('keyDown', key);
  Event.on('keyRepeat', repeat);
  try {
    Hypr.connect();
    Hypr.on('fullscreen', fullscreenChanged);
    trackingFullscreen = true;
    fullscreenChanged();
  } catch (_) {} // The viewer can also request fullscreen directly on other compositors.
  await updateControls();
  if (source) openFile(source);

  async function control(label, width, activate, options = {}) {
    let caption;
    const id = await button(win, null, label, width, CONTROL, activate, { hover: SURFACE.controlHover,
      colour: SURFACE.control, font: FONT_STRONG, labelHeight: CONTROL, onLabel: id => { caption = id; }, ...options });
    controlLabels.set(id, caption);
    return id;
  }

  async function showToolbar(visible) {
    if (closed || visible === toolbarVisible) return;
    toolbarVisible = visible;
    await UI.setEnabled(win, toolbar, visible);
  }

  async function applyFullscreen(value) {
    if (closed || value === fullscreen) return;
    fullscreen = value;
    await Promise.all([
      showToolbar(!value),
      UI.setMargin(win, stage, { t: value ? 0 : CHROME }),
      UI.setTextString(win, controlLabels.get(screen), value ? 'Exit fullscreen' : 'Fullscreen')
    ]);
    await refreshViewport();
  }

  async function setFullscreen(value) {
    if (closed || fullscreenPending || fullscreen === value) return;
    fullscreenPending = true;
    try {
      if (!await Compositor.setFullscreen(win, value)) throw new Error('Could not change fullscreen mode');
      await applyFullscreen(value);
    } finally { fullscreenPending = false; }
  }

  function fullscreenChanged() {
    // Hyprland can also toggle fullscreen from a window shortcut or gesture.
    Hypr.clients().then(clients => {
      if (closed || fullscreenPending) return;
      const client = clients.find(client => client.pid === Desktop.processId() && client.class === APP_ID);
      if (client) return applyFullscreen(!!(Number(client.fullscreen) & 2));
    }).catch(report);
  }

  function updateControls() {
    if (closed) return;
    const enable = (id, enabled) => Promise.all([UI.setHitTarget(win, id, enabled),
      UI.setTextColour(win, controlLabels.get(id), enabled ? TEXT.primary : TEXT.disabled)]);
    const index = files.findIndex(file => file.uri === current?.uri);
    return Promise.all([
      enable(previous, selected > 0), enable(next, selected >= 0 && selected < files.length - 1),
      enable(fit, !!image), enable(actual, !!image),
      UI.setTextString(win, position, index >= 0 ? `${index + 1} of ${files.length}` : '')
    ]);
  }

  function draw() {
    if (closed || picture === undefined || drawTimer !== undefined) return;
    drawTimer = setTimeout(() => {
      drawTimer = undefined;
      if (closed || picture === undefined) return;
      const zoom = decimal(view.percent);
      const changes = [UI.setLayoutAABB(win, picture, view.rect)];
      if (zoom !== lastZoom) {
        lastZoom = zoom;
        changes.push(UI.setTextString(win, details, `${image.width} × ${image.height}  ·  ${zoom}%`));
      }
      Promise.all(changes).catch(report);
    }, 0);
  }

  function scroll(event) {
    if (!image || !event.scroll?.y) return;
    view.zoom(Math.exp(-event.scroll.y * (event.unit === 'step' ? 0.21 : 0.008)), event.local);
    draw();
  }

  function pan(event) {
    if (event.phase === 'start' && view.canPan) drag = { id: event.interactionId, point: event.start || event.canvas };
    if (!drag || drag.id !== event.interactionId) return;
    dragPointer(event);
    if (image && event.phase !== 'cancel') {
      view.pan(event.canvas.x - drag.point.x, event.canvas.y - drag.point.y);
      drag.point = event.canvas;
      draw();
    }
    if (event.phase === 'end' || event.phase === 'cancel') drag = undefined;
  }

  function transform(event) {
    if (event.phase === 'start' && image) pinch = { id: event.interactionId, point: event.local, scale: 1 };
    if (!pinch || pinch.id !== event.interactionId) return;
    if (event.phase === 'change' && event.scale > 0) {
      view.zoom(event.scale / pinch.scale, pinch.point, event.local);
      pinch = { ...pinch, point: event.local, scale: event.scale };
      draw();
    }
    if (event.phase === 'end' || event.phase === 'cancel') pinch = undefined;
  }

  async function present(file, decoded, error = '') {
    const previousPicture = picture, previousImage = image, previousFile = current;
    let replacement;
    if (decoded) {
      await refreshViewport();
      if (closed) return;
      const size = { x: decoded.width, y: decoded.height };
      replacement = await UI.createElement(win, { renderable: { type: 'panel', mode: 'stretched', texture: decoded.texture,
        frame: { size, aabb: { min: { x: 0, y: 0 }, max: size }, colour: [1, 1, 1, 1] } },
        item: { size }, contentAlign: 'fill' });
    }
    if (closed) return;
    current = file;
    image = decoded;
    pinch = undefined;
    view.setImage(image);
    lastZoom = undefined;
    picture = replacement;
    await Promise.all([
      ...(replacement === undefined ? [] : [UI.setLayoutAABB(win, replacement, view.rect),
        UI.setHitTarget(win, replacement, false), UI.attach(win, stage, replacement)]),
      ...(previousPicture === undefined ? [] : [UI.destroyElement(win, previousPicture)]),
      UI.setTextString(win, message, error), UI.setTextString(win, filename, file.name),
      UI.setTextString(win, details, ''), Compositor.setTitle(win, `${file.name} — ${TITLE}`), updateControls()
    ]);
    draw();
    if (previousImage && !closed) {
      if (neighbors().includes(previousFile.uri)) textures.remember(previousFile.uri, previousImage);
      else await release(previousImage);
    }
  }

  function neighbors() {
    const index = files.findIndex(file => file.uri === current?.uri);
    return index < 0 ? [] : [files[index + direction]?.uri, files[index - direction]?.uri];
  }

  function preloadNeighbor() {
    if (closed || loading) return;
    const nearby = neighbors();
    textures.keep(nearby);
    if (image) textures.prefetch(nearby.find(Boolean), image);
  }

  async function loadSelection() {
    if (loading) return;
    loading = true;
    try {
      while (wanted && !closed) {
        const file = wanted;
        wanted = undefined;
        let decoded, error;
        try { decoded = await textures.take(file.uri); }
        catch (failure) { error = String(failure.message || failure); }
        if (closed) return;
        if (wanted) {
          if (decoded) await release(decoded);
          continue;
        }
        await present(file, decoded, error);
      }
    } finally { loading = false; preloadNeighbor(); }
  }

  function openFile(path) {
    let file;
    try { file = Images.file(path); }
    catch (error) { UI.setTextString(win, message, String(error.message || error)).catch(report); return; }
    const revision = ++folderRevision;
    textures.keep([]);
    direction = 1;
    files = [file]; selected = 0; wanted = file;
    updateControls()?.catch(report);
    loadSelection().catch(report);
    Images.folder(file.uri).then(siblings => {
      if (closed || revision !== folderRevision) return;
      const index = siblings.findIndex(entry => entry.uri === file.uri);
      if (index >= 0) { files = siblings; selected = index; }
      preloadNeighbor();
      return updateControls();
    }).catch(report);
  }

  async function openDialog() {
    if (choosing || closed) return;
    choosing = true;
    try {
      const path = await chooseImage('Open an image', ['image/jpeg', 'image/png', 'image/webp']);
      if (path && !closed) openFile(path);
    } catch (error) {
      if (!closed) await UI.setTextString(win, message, 'Could not open the file chooser');
      report(error);
    } finally { choosing = false; }
  }

  function step(delta) {
    const target = selected + delta;
    if (closed || choosing || target < 0 || target >= files.length) return;
    direction = delta;
    selected = target;
    wanted = files[target];
    updateControls()?.catch(report);
    loadSelection().catch(report);
  }

  function repeat(event) {
    if (event.id !== win || choosing || modifiers & 4) return;
    if (event.key === 105) step(-1);
    if (event.key === 106) step(1);
  }

  function key(event) {
    if (event.id !== win || choosing) return;
    const { key } = event;
    if (modifiers & 4) {
      if (key === 24) openDialog().catch(report); // Ctrl+O
      if (key === 17) close().catch(report); // Ctrl+W
      return;
    }
    if (key === 1) (fullscreen ? setFullscreen(false) : close()).catch(report); // Escape
    else if (key === 87) setFullscreen(!fullscreen).catch(report); // F11
    else if (key === 11) { view.fit(); draw(); }
    else if (key === 2) { view.actual(); draw(); }
    else repeat(event);
  }
}

export default args => {
  const source = (args[0] === '--' ? args[1] : args[0]) || '';
  // Native file requests and portal replies need the running event loop.
  setTimeout(() => start(source).catch(error => {
    Log.error('Image viewer: ' + error + (error.stack ? '\n' + error.stack : ''));
    Engine.quit();
  }), 0);
};
