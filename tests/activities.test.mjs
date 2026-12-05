import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS, createInitialState, validateSave } from '../dist/curriculum.js';
import { getActivity } from '../dist/activities.js';
import { getStory } from '../dist/stories.js';

const missions = WORLDS.flatMap(world => world.missions);
const expectedIds = ['dino-1', 'dino-2', 'dino-3', 'blocks-3', 'farm-1', 'farm-3', 'space-3'];
const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x &&
  a.y < b.y + b.height && a.y + a.height > b.y;

test('exactly seven existing missions receive supported hands-on activities', () => {
  const configured = missions.filter(mission => getActivity(mission.id));
  assert.equal(missions.length, 24);
  assert.deepEqual(configured.map(mission => mission.id).sort(), [...expectedIds].sort());
  for (const mission of configured) {
    const activity = getActivity(mission.id);
    assert.ok(['feed', 'build'].includes(activity.kind), mission.id);
    assert.ok(['dino', 'rabbit', 'robot'].includes(activity.actor), mission.id);
    for (const field of ['receiverName', 'dropLabel', 'instruction', 'successText']) {
      assert.ok(typeof activity[field] === 'string' && /\p{Script=Han}/u.test(activity[field]), `${mission.id} ${field}`);
    }
    assert.ok(activity.successText.startsWith('谢谢你'), `${mission.id} speaks directly to the child`);
  }
  for (const id of ['missing-1', 'dino-99', 'toString', 'constructor', '__proto__', null, undefined, 1, {}]) {
    assert.equal(getActivity(id), null);
  }
});

test('feeding accepts the curriculum answer in one forgiving mouth target', () => {
  for (const id of ['dino-1', 'dino-2', 'farm-1']) {
    const mission = missions.find(item => item.id === id);
    const activity = getActivity(id);
    assert.equal(activity.kind, 'feed');
    assert.equal(mission.type, 'choose');
    assert.equal(activity.slots.length, 1);
    const mouth = activity.slots[0];
    assert.equal(mouth.id, 'mouth');
    assert.deepEqual(mouth.accepts, [mission.answer]);
    assert.ok(mouth.width >= 300 && mouth.height >= 200, `${id} should not require precise aim`);
  }
});

test('all four build activities follow the existing three-step curriculum order', () => {
  const buildMissions = missions.filter(mission => mission.type === 'build');
  assert.equal(buildMissions.length, 4);
  for (const mission of buildMissions) {
    const activity = getActivity(mission.id);
    assert.equal(activity.kind, 'build', mission.id);
    assert.equal(activity.slots.length, 3, mission.id);
    assert.deepEqual(activity.slots.map(item => item.id), ['step-1', 'step-2', 'step-3'], mission.id);
    assert.deepEqual(activity.slots.map(item => item.accepts), mission.target.map(id => [id]), mission.id);
    const choiceIds = new Set(mission.choices.map(item => item.id));
    for (const slot of activity.slots) {
      assert.ok(slot.accepts.every(id => choiceIds.has(id)), `${mission.id} never requires an unavailable piece`);
    }
  }
});

test('drop targets stay inside the SVG, remain large enough, and never overlap', () => {
  for (const id of expectedIds) {
    const slots = getActivity(id).slots;
    assert.equal(new Set(slots.map(slot => slot.id)).size, slots.length, id);
    for (const slot of slots) {
      assert.ok(slot.label.trim(), id);
      for (const field of ['x', 'y', 'width', 'height']) assert.ok(Number.isFinite(slot[field]), `${id} ${field}`);
      assert.ok(slot.x >= 0 && slot.y >= 0 && slot.x + slot.width <= 600 && slot.y + slot.height <= 400, id);
      assert.ok(slot.width >= 90 && slot.height >= 75, `${id} needs a usable target`);
      assert.ok(slot.accepts.length > 0 && new Set(slot.accepts).size === slot.accepts.length, id);
      const mission = missions.find(item => item.id === id);
      assert.ok(slot.accepts.every(choiceId => mission.choices.some(choice => choice.id === choiceId)), id);
    }
    for (let a = 0; a < slots.length; a++) {
      for (let b = a + 1; b < slots.length; b++) assert.equal(overlaps(slots[a], slots[b]), false, id);
    }
  }
});

test('house building retains stable choices and save format while its story matches the activity', () => {
  const house = missions.find(mission => mission.id === 'blocks-3');
  assert.deepEqual(house.target, ['red-block', 'blue-block', 'yellow-block']);
  assert.match(house.title, /房子/);
  assert.match(house.speech, /底座.*墙壁.*屋顶/);
  assert.doesNotMatch(`${house.title}${house.speech}${getStory(house.id).speech}`, /小塔|高塔/);
  assert.ok(getStory('blocks-2').next.includes('小房子'));
  assert.equal(createInitialState().version, 1);
  assert.equal(validateSave(createInitialState()), true);
});
