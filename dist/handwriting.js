// Authored centre lines are drawing guides, not handwriting recognition data.
// Each entry follows standard stroke order in a shared 320 × 320 square.
const stroke = (path, start, end) => Object.freeze({ path, start: Object.freeze(start), end: Object.freeze(end) });
const character = (id, value, strokes) => Object.freeze({ id, character: value, label: value, strokes: Object.freeze(strokes) });
export const WRITING_CHARACTERS = Object.freeze([
  character('yi', '一', [stroke('M 66 164 L 254 164', [66, 164], [254, 164])]),
  character('er', '二', [stroke('M 91 112 L 229 112', [91, 112], [229, 112]), stroke('M 60 218 L 260 218', [60, 218], [260, 218])]),
  character('san', '三', [stroke('M 81 86 L 239 86', [81, 86], [239, 86]), stroke('M 101 160 L 219 160', [101, 160], [219, 160]), stroke('M 59 238 L 261 238', [59, 238], [261, 238])]),
  character('shi', '十', [stroke('M 65 137 L 255 137', [65, 137], [255, 137]), stroke('M 160 64 L 160 256', [160, 64], [160, 256])]),
  character('ren', '人', [stroke('M 166 66 Q 162 185 69 250', [166, 66], [69, 250]), stroke('M 160 125 Q 193 212 253 250', [160, 125], [253, 250])]),
  character('da', '大', [stroke('M 72 126 L 247 126', [72, 126], [247, 126]), stroke('M 165 65 Q 169 193 65 252', [165, 65], [65, 252]), stroke('M 164 142 Q 198 220 255 250', [164, 142], [255, 250])]),
  character('kou', '口', [stroke('M 82 88 L 88 244', [82, 88], [88, 244]), stroke('M 82 88 L 238 88 L 232 244', [82, 88], [232, 244]), stroke('M 88 244 L 232 244', [88, 244], [232, 244])]),
]);

const MIN_INK_LENGTH = 8 / 320;
const clamp = value => Math.min(1, Math.max(0, value));
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const length = points => points.slice(1).reduce((total, point, index) => total + distance(points[index], point), 0);
const cloneStrokes = strokes => strokes.map(points => points.map(({ x, y }) => ({ x, y })));

/** Return a clamped, resolution-independent point, or null for invalid bounds. */
export function normalizedWritingPoint(event, bounds) {
  if (!bounds || ![event?.clientX, event?.clientY, bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite) || bounds.width <= 0 || bounds.height <= 0) return null;
  return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
}

function checkedStrokes(value) {
  if (!Array.isArray(value)) throw new TypeError('Writing strokes must be an array');
  for (const points of value) {
    if (!Array.isArray(points) || !points.every(point => point && Number.isFinite(point.x) && Number.isFinite(point.y) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1)) throw new TypeError('Writing points must use normalized coordinates');
  }
  return cloneStrokes(value.filter(points => points.length >= 2 && length(points) >= MIN_INK_LENGTH));
}

/**
 * A transparent ink layer over the app's SVG guide. No recognition or scoring.
 * getStrokes/setStrokes use arrays of normalized {x,y} points; inputs and output
 * are detached so resizing or a UI render can restore the same child's work.
 */
export function createWritingBoard({ canvas, onChange = () => {}, onStroke = () => {}, color = '#347ec6', width = 12, strokes: initialStrokes = [] } = {}) {
  const context = canvas?.getContext?.('2d');
  const document = canvas?.ownerDocument;
  if (!context || !canvas?.addEventListener || !document?.addEventListener) throw new TypeError('A canvas attached to a document is required');
  const view = document.defaultView || globalThis.window;
  const listeners = [];
  let strokes = checkedStrokes(initialStrokes), active = null, destroyed = false;
  const oldTouchAction = canvas.style.touchAction;
  canvas.style.touchAction = 'none';
  let cssWidth = 320, cssHeight = 320;

  function state() { return { hasInk: strokes.length > 0, strokeCount: strokes.length, canUndo: strokes.length > 0, strokes: cloneStrokes(strokes) }; }
  function notify() { if (!destroyed) onChange(state()); }
  function draw(points) {
    if (!points.length) return;
    context.beginPath();
    context.moveTo(points[0].x * cssWidth, points[0].y * cssHeight);
    for (const point of points.slice(1)) context.lineTo(point.x * cssWidth, point.y * cssHeight);
    context.stroke();
  }
  function redraw() {
    context.clearRect(0, 0, cssWidth, cssHeight);
    context.strokeStyle = color;
    context.lineWidth = (Number.isFinite(width) && width > 0 ? width : 12) * Math.min(cssWidth, cssHeight) / 320;
    context.lineCap = 'round'; context.lineJoin = 'round';
    strokes.forEach(draw);
    if (active) draw(active.points);
  }
  function resize() {
    if (destroyed) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    cssWidth = bounds.width; cssHeight = bounds.height;
    const ratio = Math.min(4, Math.max(1, view?.devicePixelRatio || 1));
    canvas.width = Math.max(1, Math.round(cssWidth * ratio));
    canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    redraw();
  }
  function listen(target, name, handler, options) {
    target?.addEventListener?.(name, handler, options);
    listeners.push(() => target?.removeEventListener?.(name, handler, options));
  }
  function release(pointerId) { try { canvas.releasePointerCapture?.(pointerId); } catch { /* A cancelled pointer may already have lost capture. */ } }
  function cancel() {
    if (!active) return;
    const previous = active; active = null; release(previous.id); redraw(); notify();
  }
  function addPoint(event) {
    const point = normalizedWritingPoint(event, canvas.getBoundingClientRect());
    if (point && distance(active.points.at(-1), point) > .0005) active.points.push(point);
  }
  function down(event) {
    if (destroyed || active || event.isPrimary === false || event.button !== 0 || !Number.isFinite(event.pointerId)) return;
    const bounds = canvas.getBoundingClientRect();
    const point = normalizedWritingPoint(event, bounds);
    if (!point || event.clientX < bounds.left || event.clientX > bounds.left + bounds.width || event.clientY < bounds.top || event.clientY > bounds.top + bounds.height) return;
    event.preventDefault();
    active = { id: event.pointerId, points: [point] };
    try { canvas.setPointerCapture?.(event.pointerId); } catch { /* Document listeners also finish pointers outside the canvas. */ }
    redraw();
  }
  function move(event) {
    if (destroyed || !active || event.pointerId !== active.id) return;
    event.preventDefault();
    const coalesced = event.getCoalescedEvents?.() || [];
    for (const sample of coalesced) addPoint(sample);
    addPoint(event); redraw();
  }
  function up(event) {
    if (destroyed || !active || event.pointerId !== active.id) return;
    event.preventDefault(); addPoint(event);
    const previous = active; active = null; release(previous.id);
    const meaningful = previous.points.length >= 2 && length(previous.points) >= MIN_INK_LENGTH;
    if (meaningful) strokes.push(previous.points);
    redraw(); notify();
    if (meaningful) onStroke(state());
  }
  function cancelled(event) { if (active && event.pointerId === active.id) cancel(); }
  listen(canvas, 'pointerdown', down, { passive: false });
  listen(document, 'pointermove', move, { passive: false });
  listen(document, 'pointerup', up, { passive: false });
  listen(document, 'pointercancel', cancelled);
  listen(canvas, 'lostpointercapture', cancelled);
  listen(view, 'blur', cancel);
  listen(view, 'resize', resize);
  const Observer = view?.ResizeObserver || globalThis.ResizeObserver;
  const observer = Observer ? new Observer(resize) : null;
  observer?.observe(canvas);
  resize(); notify();
  return {
    clear() { if (destroyed) return; cancel(); strokes = []; redraw(); notify(); },
    undo() { if (destroyed) return false; cancel(); const removed = Boolean(strokes.pop()); redraw(); notify(); return removed; },
    hasInk: () => strokes.length > 0,
    getStrokes: () => cloneStrokes(strokes),
    setStrokes(value) { if (destroyed) return; const next = checkedStrokes(value); cancel(); strokes = next; redraw(); notify(); },
    resize,
    destroy() {
      if (destroyed) return;
      destroyed = true; cancel(); observer?.disconnect(); listeners.forEach(remove => remove());
      canvas.style.touchAction = oldTouchAction;
    },
  };
}
