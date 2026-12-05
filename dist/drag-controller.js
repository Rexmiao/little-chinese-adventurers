const SOURCE = '[data-drag-choice]';
const TARGET = '[data-drop-target]';
const THRESHOLD_SQUARED = 8 * 8;

/** Inclusive bounds, with optional extra space on each edge. */
export function pointInRect({ x, y }, rect, slop = 0) {
  if (!rect || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const { left, top } = rect;
  const right = Number.isFinite(rect.right) ? rect.right : left + rect.width;
  const bottom = Number.isFinite(rect.bottom) ? rect.bottom : top + rect.height;
  const padding = Number.isFinite(slop) ? slop : 0;
  return [left, top, right, bottom].every(Number.isFinite) &&
    x >= left - padding && x <= right + padding && y >= top - padding && y <= bottom + padding;
}

const closest = (element, selector) => (element?.nodeType === 3 ? element.parentElement : element)?.closest?.(selector) || null;
const attribute = (element, name, key) => element?.dataset?.[key] ?? element?.getAttribute?.(name) ?? null;

export function getDropTargetId(element) {
  const id = attribute(closest(element, TARGET), 'data-drop-target', 'dropTarget');
  return typeof id === 'string' && id.length ? id : null;
}

// A ghost never duplicates document ids. Flatten SVG paint references before
// stripping their gradient ids so the snapshot keeps its original main colors.
function makeGhost(source) {
  const ghost = source.cloneNode(true);
  const paints = new Map();
  const identified = [...ghost.querySelectorAll('[id]')];
  for (const element of identified) {
    if (/^(lineargradient|radialgradient)$/i.test(element.tagName || '')) {
      const stops = [...element.querySelectorAll('[stop-color]')];
      const color = stops[Math.floor(stops.length / 2)]?.getAttribute('stop-color');
      if (color) paints.set(element.getAttribute('id'), color);
    }
  }
  for (const element of [ghost, ...ghost.querySelectorAll('[fill],[stroke],[filter],[mask],[clip-path]')]) {
    for (const name of ['fill', 'stroke', 'filter', 'mask', 'clip-path']) {
      const value = element.getAttribute?.(name);
      const match = value?.match(/^url\(["']?#([^\s)"']+)["']?\)$/);
      if (!match) continue;
      if ((name === 'fill' || name === 'stroke') && paints.has(match[1])) element.setAttribute(name, paints.get(match[1]));
      else element.removeAttribute(name);
    }
  }
  for (const element of [ghost, ...identified]) element.removeAttribute('id');
  ghost.classList.add('drag-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('tabindex', '-1');
  ghost.inert = true;
  return ghost;
}

/** Delegate Pointer Events; ordinary clicks remain available for two-step play. */
export function createDragController({
  root = globalThis.document,
  canInteract = () => true,
  onPick = () => {},
  onDrop = () => {},
  onOutside = () => {}
} = {}) {
  const document = root?.nodeType === 9 ? root : root?.ownerDocument;
  if (!root?.addEventListener || !document?.addEventListener) throw new TypeError('A document or DOM root is required');
  const view = document.defaultView || globalThis.window;
  const captureElement = root.nodeType === 9 ? document.documentElement : root;
  const host = document.body || document.documentElement || root;
  const listeners = [];
  let active = null, suppressedClick = null, destroyed = false;

  const insideRoot = element => Boolean(element && (root.nodeType === 9 || element === root || root.contains?.(element)));
  const listen = (element, type, listener, options) => {
    if (!element?.addEventListener) return;
    element.addEventListener(type, listener, options);
    listeners.push(() => element.removeEventListener(type, listener, options));
  };
  const point = event => ({ x: event.clientX, y: event.clientY });
  const targetAt = position => {
    const target = closest(document.elementFromPoint?.(position.x, position.y), TARGET);
    return insideRoot(target) && getDropTargetId(target) !== null ? target : null;
  };
  const highlight = (drag, target) => {
    if (drag.target === target) return;
    drag.target?.classList.remove('drag-over');
    drag.target = target;
    target?.classList.add('drag-over');
  };
  const moveGhost = (drag, position) => {
    drag.position = position;
    if (drag.ghost) drag.ghost.style.transform = `translate3d(${position.x - drag.start.x}px,${position.y - drag.start.y}px,0)`;
    highlight(drag, targetAt(position));
  };
  const clean = () => {
    const drag = active;
    active = null; // Releasing capture may dispatch lostpointercapture immediately.
    if (!drag) return;
    drag.target?.classList.remove('drag-over');
    drag.ghost?.remove();
    for (const { element, existed } of drag.marked || []) if (!existed) element.classList.remove('dragging');
    if (drag.captured) {
      try { captureElement.releasePointerCapture(drag.pointerId); } catch { /* Capture may already be gone. */ }
    }
  };
  const rememberClick = drag => {
    suppressedClick = { choiceId: drag.choiceId, source: drag.source, position: drag.position, until: Date.now() + 650 };
  };
  const cancel = () => {
    if (active?.dragging) rememberClick(active);
    clean();
  };

  function down(event) {
    // A new physical gesture must never inherit the previous drag's click guard.
    suppressedClick = null;
    if (destroyed || active || event.isPrimary === false || (typeof event.button === 'number' && event.button !== 0) || !canInteract()) return;
    const source = closest(event.target, SOURCE);
    const choiceId = attribute(source, 'data-drag-choice', 'dragChoice');
    if (!insideRoot(source) || typeof choiceId !== 'string' || !choiceId || source.disabled) return;
    const start = point(event);
    if (!Number.isFinite(start.x) || !Number.isFinite(start.y)) return;
    active = { source, choiceId, pointerId: event.pointerId, start, position: start, dragging: false, target: null, ghost: null, captured: false };
  }

  function move(event) {
    const drag = active;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!canInteract()) { cancel(); return; }
    const position = point(event);
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) return;
    if (!drag.dragging) {
      if ((position.x - drag.start.x) ** 2 + (position.y - drag.start.y) ** 2 <= THRESHOLD_SQUARED) return;
      drag.dragging = true;
      const bounds = drag.source.getBoundingClientRect();
      drag.ghost = makeGhost(drag.source);
      Object.assign(drag.ghost.style, { position: 'fixed', left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px`, margin: '0', opacity: '.84', pointerEvents: 'none', zIndex: '1000', willChange: 'transform' });
      host.appendChild(drag.ghost);
      drag.marked = [...new Set([captureElement, document.body].filter(element => element?.classList))].map(element => ({ element, existed: element.classList.contains('dragging') }));
      for (const { element } of drag.marked) element.classList.add('dragging');
      if (typeof captureElement.setPointerCapture === 'function') {
        // Touch starts with implicit capture on the source. Mark the new owner
        // before requesting transfer, so source lostcapture cannot cancel it.
        drag.captured = true;
        try { captureElement.setPointerCapture(drag.pointerId); }
        catch { drag.captured = false; /* Document listeners still track the pointer. */ }
      }
      moveGhost(drag, position);
      event.preventDefault();
      try { onPick(drag.choiceId); } catch (error) { cancel(); throw error; }
      return;
    }
    event.preventDefault();
    moveGhost(drag, position);
  }

  function up(event) {
    const drag = active;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.dragging) { clean(); return; }
    event.preventDefault();
    if (!canInteract()) { cancel(); return; }
    const position = point(event);
    if (Number.isFinite(position.x) && Number.isFinite(position.y)) drag.position = position;
    const target = targetAt(drag.position), targetId = getDropTargetId(target);
    rememberClick(drag);
    clean();
    if (targetId !== null) onDrop({ choiceId: drag.choiceId, targetId });
    else onOutside(drag.choiceId);
  }

  function interrupted(event) {
    if (!active || (event.pointerId !== undefined && event.pointerId !== active.pointerId)) return;
    if (event.type === 'lostpointercapture' && active.captured && event.target !== captureElement) return;
    cancel();
  }

  function click(event) {
    if (!suppressedClick || event.detail === 0) return; // Keyboard/assistive clicks stay usable.
    if (Date.now() > suppressedClick.until) { suppressedClick = null; return; }
    const source = closest(event.target, SOURCE);
    const sameSource = source === suppressedClick.source || attribute(source, 'data-drag-choice', 'dragChoice') === suppressedClick.choiceId;
    const atEnd = Number.isFinite(event.clientX) && Number.isFinite(event.clientY) &&
      (event.clientX - suppressedClick.position.x) ** 2 + (event.clientY - suppressedClick.position.y) ** 2 <= 24 ** 2;
    if (!sameSource && !atEnd) return;
    suppressedClick = null;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  listen(root, 'pointerdown', down);
  // Also see gestures outside a scoped root, such as a newly opened modal.
  listen(document, 'pointerdown', () => { suppressedClick = null; }, true);
  listen(document, 'pointermove', move, { passive: false });
  listen(document, 'pointerup', up, { passive: false });
  listen(document, 'pointercancel', interrupted);
  listen(document, 'lostpointercapture', interrupted);
  listen(document, 'click', click, true);
  listen(root, 'dragstart', event => { if (insideRoot(closest(event.target, SOURCE))) event.preventDefault(); });
  listen(view, 'blur', cancel);
  return {
    cancel,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancel(); suppressedClick = null;
      for (const remove of listeners) remove();
    }
  };
}
