import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLDS, createInitialState, makeProfile, completeMission, getProgress,
  getRecommendedMission, validateSave, normalizeSave, findMission
} from '../dist/curriculum.js';

const types = ['choose', 'choose', 'build', 'speak', 'read', 'act'];
const allMissions = WORLDS.flatMap(world => world.missions);
const supportedArt = new Set('dino trex robot rocket sheep cow pig chicken cat dog rabbit panda lion elephant giraffe water apple carrot leaf house tree sun moon star planet bridge red-block blue-block yellow-block green-block'.split(' '));

test('all 24 lessons have usable content, assets, answers, and age-flexible speaking goals', () => {
  assert.deepEqual(WORLDS.map(world => world.id), ['dino', 'blocks', 'farm', 'space']);
  assert.equal(allMissions.length, 24);
  assert.equal(new Set(allMissions.map(mission => mission.id)).size, 24);
  for (const world of WORLDS) {
    assert.equal(world.missions.length, 6);
    assert.deepEqual(world.missions.map(mission => mission.type), types);
    for (const field of ['name', 'subtitle', 'parentTip', 'color']) assert.ok(world[field]);
    for (const mission of world.missions) {
      assert.ok(mission.id.startsWith(`${world.id}-`));
      for (const field of ['title', 'prompt', 'speech', 'goal', 'parentTip', 'transfer']) assert.ok(mission[field]?.trim(), `${mission.id}: ${field}`);
      assert.ok(mission.choices.length >= 1 && mission.choices.length <= 4);
      const ids = new Set(mission.choices.map(item => item.id));
      assert.equal(ids.size, mission.choices.length);
      for (const item of mission.choices) {
        assert.ok(item.label.trim());
        assert.ok(supportedArt.has(item.art), `${mission.id}: art ${item.art}`);
      }
      if (mission.type === 'choose' || mission.type === 'read') {
        assert.equal(mission.choices.length, 4);
        assert.ok(ids.has(mission.answer), `${mission.id}: valid answer`);
      }
      if (mission.type === 'build') {
        assert.ok(mission.target.length >= 2 && mission.target.length <= 3);
        assert.ok(mission.target.every(id => ids.has(id)));
      }
      if (mission.type === 'speak') {
        assert.ok(mission.target4 && mission.target5);
        assert.notEqual(mission.target4, mission.target5);
      }
      if (mission.type === 'read') {
        assert.equal([...mission.word].length, 1);
        assert.ok(mission.choices.every(item => [...item.label].length === 1));
        assert.equal(mission.choices.find(item => item.id === mission.answer).label, mission.word);
        assert.ok(mission.speech.includes(mission.word));
        assert.ok(!mission.prompt.includes(mission.word), 'visible prompt does not give the answer');
      }
    }
  }
});

test('profiles and initial states have isolated completion maps', () => {
  const original = createInitialState();
  const another = createInitialState();
  const next = completeMission(original, 'child-1', 'dino-1', 'independent');
  assert.notEqual(next, original);
  assert.deepEqual(original.profiles[0].completed, {});
  assert.deepEqual(next.profiles[1].completed, {});
  assert.deepEqual(another.profiles[0].completed, {});
  assert.equal(next.profiles[1], original.profiles[1]);
  assert.equal(getProgress(next, 'child-1').completed, 1);
  assert.equal(getProgress(next, 'child-2').completed, 0);
  assert.ok(validateSave(next));
});

test('repeating a completed mission preserves its original record and star count', () => {
  const first = completeMission(createInitialState(), 'child-1', 'dino-1');
  assert.equal(first.profiles[0].completed['dino-1'].mode, 'helped');
  const repeated = completeMission(first, 'child-1', 'dino-1', 'independent');
  assert.equal(repeated, first);
  assert.equal(getProgress(repeated, 'child-1').stars, 1);
  for (const [profile, mission, mode] of [
    ['missing', 'dino-2', 'helped'], ['child-1', '__proto__', 'helped'], ['child-1', 'dino-2', 'wrong']
  ]) assert.equal(completeMission(first, profile, mission, mode), first);
});

test('recommendations advance in world order and totals remain accurate after every lesson', () => {
  let state = createInitialState();
  assert.equal(getRecommendedMission(state, 'child-1').id, 'dino-1');
  assert.equal(getRecommendedMission(state, 'missing'), null);
  for (const [index, mission] of allMissions.entries()) {
    assert.equal(getRecommendedMission(state, 'child-1').id, mission.id);
    state = completeMission(state, 'child-1', mission.id, 'helped');
    const progress = getProgress(state, 'child-1');
    assert.equal(progress.total, 24);
    assert.equal(progress.completed, index + 1);
    assert.equal(progress.stars, index + 1);
    assert.equal(Object.values(progress.worlds).reduce((sum, world) => sum + world.completed, 0), index + 1);
  }
  assert.equal(getRecommendedMission(state, 'child-1'), null);
  assert.deepEqual(getProgress(state, 'child-1').worlds, {
    dino: { completed: 6, total: 6 }, blocks: { completed: 6, total: 6 },
    farm: { completed: 6, total: 6 }, space: { completed: 6, total: 6 }
  });
  assert.equal(getRecommendedMission(state, 'child-2').id, 'dino-1');
  assert.ok(validateSave(JSON.parse(JSON.stringify(state))));
  assert.equal(findMission('dino-1').id, 'dino-1');
  assert.equal(findMission('unknown'), null);
});

test('import rejects malformed data, unknown identifiers, and inconsistent records', () => {
  const invalidMutations = [
    state => { state.version = 2; },
    state => { state.activeProfile = 'unknown'; },
    state => { state.profiles.pop(); },
    state => { state.profiles[1].id = 'child-1'; },
    state => { state.profiles[0].age = 4.5; },
    state => { state.profiles[0].age = 99; },
    state => { state.profiles[0].name = ' '; },
    state => { state.profiles[0].name = 'x'.repeat(21); },
    state => { state.profiles[0].name = 'bad\u0000name'; },
    state => { state.profiles[0].completed = []; },
    state => { state.profiles[0].completed['unknown-1'] = { completedAt: '2026-12-04T12:00:00.000Z', mode: 'helped' }; },
    state => { state.profiles[0].completed['dino-1'] = { completedAt: 'not-a-date', mode: 'helped' }; },
    state => { state.profiles[0].completed['dino-1'] = { completedAt: '2026-12-04T12:00:00.000Z', mode: 'automatic' }; },
    state => { state.profiles[0].completed['dino-1'] = { completedAt: '2026-12-04T12:00:00.000Z', mode: 'helped', score: 100 }; },
    state => { state.settings.sound = 'true'; },
    state => { state.settings.rate = NaN; },
    state => { state.settings.rate = 9; },
    state => { state.settings.voice = 'unknown'; },
    state => { state.settings.voice = null; },
    state => { state.unexpected = true; }
  ];
  for (const mutate of invalidMutations) {
    const state = createInitialState();
    mutate(state);
    assert.equal(validateSave(state), false, mutate.toString());
  }
  for (const value of [null, undefined, false, [], 'save']) assert.equal(validateSave(value), false);
});

test('import rejects prototype pollution and accessor objects without evaluating getters', () => {
  const ordinary = JSON.stringify(createInitialState());
  const poisoned = JSON.parse(ordinary.replace('"completed":{}', '"completed":{"__proto__":{"polluted":true}}'));
  assert.equal(validateSave(poisoned), false);
  const state = createInitialState();
  Object.setPrototypeOf(state.profiles[0].completed, { 'dino-1': { completedAt: '2026-12-04T12:00:00.000Z', mode: 'helped' } });
  assert.equal(validateSave(state), false);
  let accessed = false;
  const getterState = createInitialState();
  Object.defineProperty(getterState.settings, 'rate', { enumerable: true, get() { accessed = true; return 0.85; } });
  assert.equal(validateSave(getterState), false);
  assert.equal(accessed, false);
  const constructorState = createInitialState();
  constructorState.profiles[0].completed.constructor = {};
  assert.equal(validateSave(constructorState), false);
  assert.equal({}.polluted, undefined);
});

test('profile creation validates editable names and ages', () => {
  assert.deepEqual(makeProfile('child-2', '小恐龙', 5), { id: 'child-2', name: '小恐龙', age: 5, completed: {} });
  assert.throws(() => makeProfile('unknown', '孩子', 5), TypeError);
  assert.throws(() => makeProfile('child-1', '', 5), TypeError);
  assert.throws(() => makeProfile('child-1', '孩子', 2), TypeError);
});

test('old v1 saves gain the default voice without losing either child or changing the input', () => {
  let state = createInitialState();
  state = completeMission(state, 'child-1', 'dino-1', 'helped');
  state = completeMission(state, 'child-2', 'blocks-1', 'independent');
  state.profiles[0].name = '豆豆'; state.settings.sound = false; state.settings.rate = .7;
  delete state.settings.voice;
  const original = structuredClone(state);
  assert.equal(validateSave(state), true);
  const upgraded = normalizeSave(state);
  assert.deepEqual(upgraded.profiles, original.profiles);
  assert.deepEqual(upgraded.settings, { sound: false, rate: .7, voice: 'xiaoxiao' });
  assert.equal(validateSave(upgraded), true);
  assert.deepEqual(state, original);
  upgraded.profiles[0].name = '新名字';
  assert.equal(state.profiles[0].name, '豆豆');
});

test('each bundled voice survives a JSON export/import and unknown voices are rejected', () => {
  for (const voice of ['xiaoxiao', 'xiaoyi', 'yunxi']) {
    const state = createInitialState(); state.settings.voice = voice;
    assert.equal(normalizeSave(JSON.parse(JSON.stringify(state))).settings.voice, voice);
  }
  const invalid = createInitialState(); invalid.settings.voice = 'missing-voice';
  assert.throws(() => normalizeSave(invalid), TypeError);
  let accessed = false;
  Object.defineProperty(invalid.settings, 'voice', { enumerable: true, get() { accessed = true; return 'xiaoxiao'; } });
  assert.equal(validateSave(invalid), false);
  assert.equal(accessed, false);
});
