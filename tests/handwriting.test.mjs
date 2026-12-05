import test from 'node:test';
import assert from 'node:assert/strict';
import { WRITING_CHARACTERS, normalizedWritingPoint, createWritingBoard } from '../dist/handwriting.js';

class CanvasStub extends EventTarget {
  constructor() {
    super(); this.style = { touchAction: 'pan-y' }; this.ownerDocument = new EventTarget();
    this.ownerDocument.defaultView = Object.assign(new EventTarget(), { devicePixelRatio: 2 });
    this.bounds = { left: 20, top: 40, width: 320, height: 320 };
    this.transforms = []; this.lines = []; this.captured = null;
    this.context = { beginPath() {}, moveTo() {}, lineTo: (x, y) => this.lines.push([x, y]), stroke() {}, clearRect() {}, setTransform: (...values) => this.transforms.push(values) };
  }
  getContext() { return this.context; }
  getBoundingClientRect() { return this.bounds; }
  setPointerCapture(id) { this.captured = id; }
  releasePointerCapture(id) { if (this.captured === id) this.captured = null; }
}

function setup(t, options = {}) {
  const canvas = new CanvasStub(), changes = [], committed = [];
  const board = createWritingBoard({ canvas, onChange: state => changes.push(state), onStroke: state => committed.push(state), ...options });
  t.after(() => board.destroy());
  const send = (type, extra = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientX: 60, clientY: 80 }, extra);
    (type === 'pointerdown' || type === 'lostpointercapture' ? canvas : canvas.ownerDocument).dispatchEvent(event);
    return event;
  };
  const draw = (extra = {}) => { send('pointerdown', extra); send('pointermove', { clientX: 220, clientY: 200, ...extra }); send('pointerup', { clientX: 220, clientY: 200, ...extra }); };
  return { canvas, board, send, draw, changes, committed };
}

test('seven authored character guides use standard stroke counts and connected start/end points', () => {
  assert.deepEqual(WRITING_CHARACTERS.map(item => item.character), ['一', '二', '三', '十', '人', '大', '口']);
  assert.deepEqual(WRITING_CHARACTERS.map(item => item.strokes.length), [1, 2, 3, 2, 2, 3, 3]);
  assert.equal(new Set(WRITING_CHARACTERS.map(item => item.id)).size, 7);
  for (const item of WRITING_CHARACTERS) for (const stroke of item.strokes) {
    assert.match(stroke.path, /^M /);
    assert.ok([...stroke.start, ...stroke.end].every(value => value > 0 && value < 320));
    assert.notDeepEqual(stroke.start, stroke.end);
  }
  assert.match(WRITING_CHARACTERS.at(-1).strokes[1].path, /^M 82 88 L 238 88 L 232 244$/, '口 combines the top and right side into one turning stroke');
});

test('coordinates normalize and clamp against the displayed canvas, rejecting invalid or empty bounds', () => {
  const bounds = { left: 20, top: 40, width: 200, height: 100 };
  assert.deepEqual(normalizedWritingPoint({ clientX: 120, clientY: 65 }, bounds), { x: .5, y: .25 });
  assert.deepEqual(normalizedWritingPoint({ clientX: -10, clientY: 300 }, bounds), { x: 0, y: 1 });
  assert.equal(normalizedWritingPoint({ clientX: NaN, clientY: 30 }, bounds), null);
  assert.equal(normalizedWritingPoint({ clientX: 30, clientY: 30 }, { ...bounds, width: 0 }), null);
});

test('a tap and tiny pointer jitter do not unlock completion, while mouse/touch/pen movement commits ink', t => {
  const h = setup(t);
  h.send('pointerdown'); h.send('pointerup'); assert.equal(h.board.hasInk(), false);
  h.send('pointerdown'); h.send('pointermove', { clientX: 61 }); h.send('pointerup', { clientX: 61 }); assert.equal(h.board.hasInk(), false);
  for (const pointerType of ['mouse', 'touch', 'pen']) h.draw({ pointerType });
  assert.equal(h.board.getStrokes().length, 3); assert.equal(h.committed.length, 3); assert.equal(h.board.hasInk(), true);
  assert.equal(h.canvas.style.touchAction, 'none');
});

test('undo and clear remove committed strokes and detached snapshots cannot change the board', t => {
  const h = setup(t); h.draw(); h.draw();
  const snapshot = h.board.getStrokes(); snapshot[0][0].x = 1; snapshot.push([]);
  assert.equal(h.board.getStrokes().length, 2); assert.notEqual(h.board.getStrokes()[0][0].x, 1);
  assert.equal(h.board.undo(), true); assert.equal(h.board.getStrokes().length, 1);
  h.board.clear(); assert.equal(h.board.hasInk(), false); assert.equal(h.board.undo(), false);
  assert.equal(h.changes.at(-1).canUndo, false);
});

test('pointer cancellation, capture loss and window blur discard only the unfinished stroke', t => {
  const h = setup(t); h.draw();
  for (const name of ['pointercancel', 'lostpointercapture', 'blur']) {
    h.send('pointerdown'); h.send('pointermove', { clientX: 230 });
    if (name === 'blur') h.canvas.ownerDocument.defaultView.dispatchEvent(new Event('blur')); else h.send(name);
    h.send('pointerup', { clientX: 230 });
    assert.equal(h.board.getStrokes().length, 1); assert.equal(h.canvas.captured, null);
  }
});

test('secondary pointers and other buttons cannot steal an active drawing or finish its stroke', t => {
  const h = setup(t);
  h.draw({ button: 2 }); h.draw({ isPrimary: false }); assert.equal(h.board.hasInk(), false);
  h.send('pointerdown'); h.send('pointerdown', { pointerId: 2 });
  h.send('pointermove', { pointerId: 2, clientX: 280 }); h.send('pointerup', { pointerId: 2, clientX: 280 });
  assert.equal(h.board.hasInk(), false); assert.equal(h.canvas.captured, 1);
  h.send('pointermove', { clientX: 220 }); h.send('pointerup', { clientX: 220 });
  assert.equal(h.board.getStrokes().length, 1);
});

test('high-DPI resize and normalized restoration preserve every point without sharing input data', t => {
  const initial = [[{ x: .1, y: .2 }, { x: .8, y: .7 }]];
  const h = setup(t, { strokes: initial }); initial[0][0].x = .9;
  assert.equal(h.canvas.width, 640); assert.equal(h.board.getStrokes()[0][0].x, .1);
  h.canvas.bounds = { left: 20, top: 40, width: 240, height: 240 }; h.board.resize();
  assert.equal(h.canvas.width, 480); assert.equal(h.canvas.height, 480);
  assert.deepEqual(h.board.getStrokes(), [[{ x: .1, y: .2 }, { x: .8, y: .7 }]]);
  assert.deepEqual(h.canvas.lines.at(-1), [192, 168]);
  assert.throws(() => h.board.setStrokes([[{ x: -1, y: 0 }]]), TypeError);
  h.board.setStrokes([]); assert.equal(h.board.hasInk(), false);
});

test('destroy releases capture, restores touch behavior and stops all future input/callbacks', t => {
  const h = setup(t); h.send('pointerdown'); h.send('pointermove', { clientX: 220 });
  h.board.destroy(); const changes = h.changes.length;
  h.send('pointerup', { clientX: 220 }); h.draw();
  assert.equal(h.canvas.captured, null); assert.equal(h.canvas.style.touchAction, 'pan-y');
  assert.equal(h.changes.length, changes); assert.equal(h.board.hasInk(), false);
  h.board.destroy();
});
