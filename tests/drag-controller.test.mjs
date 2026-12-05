import test from 'node:test';
import assert from 'node:assert/strict';
import { createDragController, pointInRect, getDropTargetId } from '../dist/drag-controller.js';

class Classes {
  constructor() { this.values = new Set(); }
  add(name) { this.values.add(name); }
  remove(name) { this.values.delete(name); }
  contains(name) { return this.values.has(name); }
}

class ElementStub extends EventTarget {
  constructor(tagName = 'DIV', attributes = {}) {
    super(); this.nodeType = 1; this.tagName = tagName; this.attributes = new Map();
    this.dataset = {}; this.classList = new Classes(); this.style = {}; this.children = [];
    this.bounds = { left: 10, top: 20, right: 90, bottom: 80, width: 80, height: 60 };
    for (const [name, value] of Object.entries(attributes)) this.setAttribute(name, value);
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = String(value);
  }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  matches(selector) { return selector.split(',').some(part => /^\[[\w-]+\]$/.test(part) && this.attributes.has(part.slice(1, -1))); }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null; }
  contains(element) { return element === this || this.children.some(child => child.contains(element)); }
  querySelectorAll(selector) { return this.children.flatMap(child => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]); }
  appendChild(child) { child.remove(); child.parentElement = this; child.ownerDocument = this.ownerDocument; this.children.push(child); return child; }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); this.parentElement = null; }
  cloneNode(deep) {
    const clone = new ElementStub(this.tagName, Object.fromEntries(this.attributes));
    clone.ownerDocument = this.ownerDocument;
    for (const value of this.classList.values) clone.classList.add(value);
    if (deep) for (const child of this.children) clone.appendChild(child.cloneNode(true));
    return clone;
  }
  getBoundingClientRect() { return this.bounds; }
  setPointerCapture(id) { this.captureId = id; }
  releasePointerCapture(id) { if (this.captureId === id) this.captureId = null; }
}

class DocumentStub extends EventTarget {
  constructor() {
    super(); this.nodeType = 9; this.defaultView = new EventTarget();
    this.documentElement = new ElementStub('HTML'); this.documentElement.ownerDocument = this;
    this.body = new ElementStub('BODY'); this.documentElement.appendChild(this.body);
    this.hit = null;
  }
  elementFromPoint() { return this.hit; }
}

function event(target, type, options = {}) {
  const value = new Event(type, { cancelable: true });
  Object.defineProperty(value, 'target', { value: target });
  Object.assign(value, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, clientX: 30, clientY: 40, detail: 1 }, options);
  return value;
}

function setup(t, { scoped = false, onPick } = {}) {
  const document = new DocumentStub();
  const area = new ElementStub(); document.body.appendChild(area);
  const source = new ElementStub('BUTTON', { 'data-drag-choice': 'apple', id: 'original-source' }); area.appendChild(source);
  const target = new ElementStub('BUTTON', { 'data-drop-target': 'dino' }); area.appendChild(target);
  const inner = new ElementStub('SPAN'); target.appendChild(inner);
  const calls = { picks: [], drops: [], outside: [] };
  let allowed = true;
  const root = scoped ? area : document;
  const controller = createDragController({ root, canInteract: () => allowed,
    onPick: id => { calls.picks.push(id); onPick?.({ document, area, source, target }); },
    onDrop: value => calls.drops.push(value), onOutside: id => calls.outside.push(id) });
  t.after(() => controller.destroy());
  const send = (type, targetElement = source, options = {}) => {
    const value = event(targetElement, type, options);
    (type === 'pointerdown' || type === 'dragstart' ? root : document).dispatchEvent(value);
    return value;
  };
  return { document, area, root, source, target, inner, controller, calls, send,
    setAllowed: value => { allowed = value; },
    ghosts: () => document.body.children.filter(child => child.classList.contains('drag-ghost')) };
}

test('pointInRect includes edges, supports slop and width/height, and rejects invalid bounds', () => {
  const bounds = { left: 10, top: 20, right: 30, bottom: 40 };
  assert.equal(pointInRect({ x: 10, y: 40 }, bounds), true);
  assert.equal(pointInRect({ x: 9, y: 30 }, bounds), false);
  assert.equal(pointInRect({ x: 8, y: 30 }, bounds, 2), true);
  assert.equal(pointInRect({ x: 30, y: 40 }, { left: 10, top: 20, width: 20, height: 20 }), true);
  assert.equal(pointInRect({ x: NaN, y: 20 }, bounds), false);
  assert.equal(pointInRect({ x: 20, y: 20 }, null), false);
  assert.equal(pointInRect({ x: 20, y: 20 }, {}), false);
});

test('getDropTargetId finds nested targets and handles unrelated nodes and text nodes', () => {
  const target = new ElementStub('BUTTON', { 'data-drop-target': 'house' }), inner = new ElementStub('SPAN');
  target.appendChild(inner);
  assert.equal(getDropTargetId(inner), 'house');
  assert.equal(getDropTargetId({ nodeType: 3, parentElement: inner }), 'house');
  assert.equal(getDropTargetId(new ElementStub()), null);
  assert.equal(getDropTargetId(null), null);
});

test('short taps and moves up to eight pixels preserve ordinary clicks without picking or dropping', t => {
  const h = setup(t);
  h.send('pointerdown');
  const move = h.send('pointermove', h.source, { clientX: 38 });
  h.document.hit = h.target;
  h.send('pointerup', h.target, { clientX: 38 });
  assert.equal(move.defaultPrevented, false);
  assert.deepEqual(h.calls, { picks: [], drops: [], outside: [] });
  assert.equal(h.ghosts().length, 0);
  assert.equal(h.send('click').defaultPrevented, false);
});

test('mouse, touch, and pen drags create one ghost, highlight the hit target, and drop once', t => {
  for (const pointerType of ['mouse', 'touch', 'pen']) {
    const h = setup(t);
    h.send('pointerdown', h.source, { pointerType });
    h.document.hit = h.inner;
    assert.equal(h.send('pointermove', h.source, { pointerType, clientX: 45 }).defaultPrevented, true);
    assert.deepEqual(h.calls.picks, ['apple']);
    assert.equal(h.ghosts().length, 1);
    assert.equal(h.ghosts()[0].style.position, 'fixed');
    assert.equal(h.ghosts()[0].style.pointerEvents, 'none');
    assert.equal(h.ghosts()[0].getAttribute('aria-hidden'), 'true');
    assert.equal(h.ghosts()[0].getAttribute('id'), null);
    assert.equal(h.target.classList.contains('drag-over'), true);
    assert.equal(h.document.body.classList.contains('dragging'), true);
    assert.equal(h.document.documentElement.classList.contains('dragging'), true);
    h.send('pointermove', h.source, { pointerType, clientX: 54 });
    assert.equal(h.calls.picks.length, 1);
    h.send('pointerup', h.inner, { pointerType, clientX: 54 });
    assert.deepEqual(h.calls.drops, [{ choiceId: 'apple', targetId: 'dino' }]);
    assert.equal(h.ghosts().length, 0);
    assert.equal(h.target.classList.contains('drag-over'), false);
    assert.equal(h.document.body.classList.contains('dragging'), false);
    assert.equal(h.document.documentElement.captureId, null);
  }
});

test('ghost strips nested SVG ids while retaining a usable solid gradient color', t => {
  const h = setup(t);
  const svg = new ElementStub('SVG', { id: 'svg-original' });
  const gradient = new ElementStub('linearGradient', { id: 'paint-original' });
  gradient.appendChild(new ElementStub('stop', { 'stop-color': '#88bb99' }));
  svg.appendChild(gradient);
  svg.appendChild(new ElementStub('path', { id: 'path-original', fill: 'url(#paint-original)' }));
  h.source.appendChild(svg);
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 });
  const ghost = h.ghosts()[0];
  assert.equal(ghost.querySelectorAll('[id]').length, 0);
  assert.equal(ghost.querySelectorAll('[fill]')[0].getAttribute('fill'), '#88bb99');
  assert.equal(h.source.getAttribute('id'), 'original-source');
  assert.equal(svg.getAttribute('id'), 'svg-original');
});

test('dropping outside reports the choice and scoped roots reject foreign targets', t => {
  const h = setup(t, { scoped: true });
  const foreign = new ElementStub('BUTTON', { 'data-drop-target': 'foreign' }); h.document.body.appendChild(foreign);
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 });
  h.document.hit = foreign;
  h.send('pointerup', foreign, { clientX: 200, clientY: 200 });
  assert.deepEqual(h.calls.outside, ['apple']);
  assert.deepEqual(h.calls.drops, []);
  assert.equal(foreign.classList.contains('drag-over'), false);
  assert.equal(h.area.classList.contains('dragging'), false);
});

test('non-primary pointers, other buttons, busy UI and mismatched pointer ids cannot drag', t => {
  const h = setup(t);
  for (const options of [{ isPrimary: false }, { button: 2 }]) {
    h.send('pointerdown', h.source, options); h.send('pointermove', h.source, { clientX: 50 }); h.send('pointerup');
  }
  h.setAllowed(false); h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 }); h.send('pointerup');
  h.setAllowed(true); h.send('pointerdown');
  h.send('pointermove', h.source, { pointerId: 8, clientX: 50 });
  h.send('pointerup', h.source, { pointerId: 8 });
  assert.deepEqual(h.calls.picks, []);
  h.send('pointermove', h.source, { clientX: 50 });
  assert.deepEqual(h.calls.picks, ['apple']);
  h.setAllowed(false); h.send('pointerup');
  assert.deepEqual(h.calls.drops, []);
  assert.deepEqual(h.calls.outside, []);
  assert.equal(h.ghosts().length, 0);
});

test('pointercancel, lost capture, blur and explicit cancel clean up without dropping', t => {
  for (const reason of ['pointercancel', 'lostpointercapture', 'blur', 'cancel']) {
    const h = setup(t);
    h.document.hit = h.target;
    h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 });
    if (reason === 'blur') h.document.defaultView.dispatchEvent(new Event('blur'));
    else if (reason === 'cancel') h.controller.cancel();
    else h.send(reason, reason === 'lostpointercapture' ? h.document.documentElement : h.source);
    h.send('pointerup', h.target, { clientX: 50 });
    assert.equal(h.ghosts().length, 0);
    assert.equal(h.target.classList.contains('drag-over'), false);
    assert.equal(h.document.body.classList.contains('dragging'), false);
    assert.deepEqual(h.calls.drops, []);
    assert.deepEqual(h.calls.outside, []);
  }
});

test('touch implicit-to-explicit capture transfer ignores source loss but cancels owner loss', t => {
  const h = setup(t);
  h.document.hit = h.target;
  h.send('pointerdown', h.source, { pointerType: 'touch' });
  h.send('pointermove', h.source, { pointerType: 'touch', clientX: 50 });
  h.send('lostpointercapture', h.source, { pointerType: 'touch' });
  assert.equal(h.ghosts().length, 1, 'the old implicit capture owner may lose capture normally');
  h.send('pointermove', h.document.documentElement, { pointerType: 'touch', clientX: 80 });
  h.send('pointerup', h.target, { pointerType: 'touch', clientX: 80 });
  assert.deepEqual(h.calls.drops, [{ choiceId: 'apple', targetId: 'dino' }]);
  const second = setup(t);
  second.document.hit = second.target;
  second.send('pointerdown', second.source, { pointerType: 'touch' });
  second.send('pointermove', second.source, { pointerType: 'touch', clientX: 50 });
  second.send('lostpointercapture', second.document.documentElement, { pointerType: 'touch' });
  second.send('pointerup', second.target, { pointerType: 'touch', clientX: 80 });
  assert.equal(second.ghosts().length, 0, 'losing the controller capture owner cancels the drag');
  assert.deepEqual(second.calls.drops, []);
  assert.deepEqual(second.calls.outside, []);
});

test('post-drag click is suppressed once while keyboard and the next intentional click still work', t => {
  const h = setup(t);
  h.document.hit = h.target;
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 }); h.send('pointerup', h.target, { clientX: 50 });
  assert.equal(h.send('click', h.target, { detail: 0, clientX: 0, clientY: 0 }).defaultPrevented, false);
  assert.equal(h.send('click', h.target, { clientX: 50 }).defaultPrevented, true);
  assert.equal(h.send('click', h.target, { clientX: 50 }).defaultPrevented, false);
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 }); h.send('pointerup', h.target, { clientX: 50 });
  const other = new ElementStub('BUTTON'); h.area.appendChild(other);
  h.send('pointerdown', other, { clientX: 50 }); h.send('pointerup', other, { clientX: 50 });
  assert.equal(h.send('click', other, { clientX: 50 }).defaultPrevented, false);
});

test('dragging survives source replacement in onPick and preserves preexisting root classes', t => {
  const h = setup(t, { onPick: ({ source }) => source.remove() });
  h.document.body.classList.add('dragging');
  h.document.hit = h.target;
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 }); h.send('pointerup', h.target, { clientX: 50 });
  assert.deepEqual(h.calls.drops, [{ choiceId: 'apple', targetId: 'dino' }]);
  assert.equal(h.document.body.classList.contains('dragging'), true);
  assert.equal(h.document.documentElement.classList.contains('dragging'), false);
});

test('a new physical click outside a scoped root is not swallowed by the previous drop', t => {
  const h = setup(t, { scoped: true });
  h.document.hit = h.target;
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 }); h.send('pointerup', h.target, { clientX: 50 });
  const outsideButton = new ElementStub('BUTTON'); h.document.body.appendChild(outsideButton);
  h.document.dispatchEvent(event(outsideButton, 'pointerdown', { clientX: 50 }));
  assert.equal(h.send('click', outsideButton, { clientX: 50 }).defaultPrevented, false);
});

test('destroy removes drag visuals and listeners and permits later ordinary clicks', t => {
  const h = setup(t);
  h.document.hit = h.target;
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 });
  h.controller.destroy(); h.controller.destroy();
  assert.equal(h.ghosts().length, 0);
  assert.equal(h.target.classList.contains('drag-over'), false);
  h.send('pointerup', h.target, { clientX: 50 });
  h.send('pointerdown'); h.send('pointermove', h.source, { clientX: 50 });
  assert.equal(h.calls.picks.length, 1);
  assert.deepEqual(h.calls.drops, []);
  assert.equal(h.send('click', h.target, { clientX: 50 }).defaultPrevented, false);
});
