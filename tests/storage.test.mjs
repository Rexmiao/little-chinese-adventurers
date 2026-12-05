import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, validateSave } from '../dist/curriculum.js';
import { mergeConcurrentState } from '../dist/storage.js';

const clone = value => structuredClone(value);
const child = (state, id = 'child-1') => state.profiles.find(profile => profile.id === id);
const record = (day = 1, mode = 'independent') => ({ completedAt: `2026-12-${String(day).padStart(2, '0')}T12:00:00.000Z`, mode });
function freezeTree(value) {
  Object.values(value).forEach(item => { if (item && typeof item === 'object') freezeTree(item); });
  return Object.freeze(value);
}

test('a stale tab toggling sound keeps a task completed in the other tab', () => {
  const base = createInitialState(), local = clone(base), remote = clone(base);
  local.settings.sound = false;
  child(remote).completed['dino-1'] = record();
  const merged = mergeConcurrentState(base, local, remote);
  assert.equal(merged.settings.sound, false);
  assert.deepEqual(child(merged).completed, { 'dino-1': record() });
  assert.equal(validateSave(merged), true);
});

test('simultaneous tasks are combined for both children and matched by profile id', () => {
  const base = createInitialState(), local = clone(base), remote = clone(base);
  local.activeProfile = 'child-2';
  remote.profiles.reverse();
  child(local).completed['dino-1'] = record(1);
  child(remote).completed['blocks-1'] = record(2);
  child(local, 'child-2').completed['farm-1'] = record(3);
  child(remote, 'child-2').completed['space-1'] = record(4);
  const merged = mergeConcurrentState(base, local, remote);
  assert.equal(merged.activeProfile, 'child-2');
  assert.deepEqual(child(merged).completed, { 'dino-1': record(1), 'blocks-1': record(2) });
  assert.deepEqual(child(merged, 'child-2').completed, { 'farm-1': record(3), 'space-1': record(4) });
  assert.equal(validateSave(merged), true);
});

test('remote fields survive when locally unchanged; each local conflict wins independently', () => {
  const base = createInitialState(), local = clone(base), remote = clone(base);
  child(remote).name = '远端昵称';
  child(remote).age = 6;
  child(local).age = 5;
  child(local, 'child-2').name = '本地昵称';
  child(remote, 'child-2').name = '另一个昵称';
  child(remote, 'child-2').age = 7;
  local.settings.rate = .7;
  remote.settings.rate = 1;
  remote.settings.sound = false;
  remote.activeProfile = 'child-2';
  const merged = mergeConcurrentState(base, local, remote);
  assert.equal(child(merged).name, '远端昵称');
  assert.equal(child(merged).age, 5);
  assert.equal(child(merged, 'child-2').name, '本地昵称');
  assert.equal(child(merged, 'child-2').age, 7);
  assert.deepEqual(merged.settings, { sound: false, rate: .7, voice: 'xiaoxiao' });
  assert.equal(merged.activeProfile, 'child-1');
});

test('duplicate tasks keep the earlier whole record and use local on equal timestamps', () => {
  const base = createInitialState(), local = clone(base), remote = clone(base);
  child(local).completed['dino-1'] = record(3, 'independent');
  child(remote).completed['dino-1'] = record(1, 'helped');
  child(local).completed['dino-2'] = record(1, 'independent');
  child(remote).completed['dino-2'] = record(3, 'helped');
  child(local).completed['blocks-1'] = record(2, 'helped');
  child(remote).completed['blocks-1'] = record(2, 'independent');
  const merged = mergeConcurrentState(base, local, remote);
  assert.deepEqual(child(merged).completed, {
    'dino-1': record(1, 'helped'), 'dino-2': record(1, 'independent'), 'blocks-1': record(2, 'helped')
  });
});

test('a remote reset removes unchanged base tasks without deleting new local tasks', () => {
  const base = createInitialState();
  child(base).completed['dino-1'] = record(1);
  child(base, 'child-2').completed['farm-1'] = record(1);
  const local = clone(base), remote = clone(base);
  child(local).completed['dino-2'] = record(2);
  child(remote).completed = {};
  const merged = mergeConcurrentState(base, local, remote);
  assert.deepEqual(child(merged).completed, { 'dino-2': record(2) });
  assert.deepEqual(child(merged, 'child-2').completed, { 'farm-1': record(1) });
  assert.equal(validateSave(merged), true);
});

test('a local deletion also removes unchanged remote tasks while preserving new remote work', () => {
  const base = createInitialState();
  child(base).completed['dino-1'] = record(1);
  const local = clone(base), remote = clone(base);
  child(local).completed = {};
  child(remote).completed['dino-2'] = record(2);
  const merged = mergeConcurrentState(base, local, remote);
  assert.deepEqual(child(merged).completed, { 'dino-2': record(2) });
});

test('a deleted task survives only if the other branch actually changed its record', () => {
  const base = createInitialState();
  child(base).completed['dino-1'] = record(1);
  child(base).completed['dino-2'] = record(1);
  const local = clone(base), remote = clone(base);
  child(local).completed['dino-1'] = record(2, 'helped');
  delete child(remote).completed['dino-1'];
  delete child(local).completed['dino-2'];
  child(remote).completed['dino-2'] = record(3, 'helped');
  assert.deepEqual(child(mergeConcurrentState(base, local, remote)).completed, {
    'dino-1': record(2, 'helped'), 'dino-2': record(3, 'helped')
  });
});

test('inputs are untouched and every returned mutable object is detached', () => {
  const base = createInitialState();
  child(base).completed['dino-1'] = record(1);
  const local = clone(base), remote = clone(base);
  child(local).completed['blocks-1'] = record(2);
  child(remote, 'child-2').completed['farm-1'] = record(3);
  const before = [base, local, remote].map(clone);
  [base, local, remote].forEach(freezeTree);
  const merged = mergeConcurrentState(base, local, remote);
  for (const input of [base, local, remote]) {
    assert.notStrictEqual(merged, input);
    assert.notStrictEqual(merged.settings, input.settings);
    assert.notStrictEqual(merged.profiles, input.profiles);
    for (const profile of merged.profiles) {
      const original = child(input, profile.id);
      assert.notStrictEqual(profile, original);
      assert.notStrictEqual(profile.completed, original.completed);
      for (const [id, completion] of Object.entries(profile.completed)) {
        assert.notStrictEqual(completion, original.completed[id]);
      }
    }
  }
  child(merged).completed['dino-1'].mode = 'helped';
  child(merged).name = '改合并结果';
  merged.settings.sound = false;
  assert.deepEqual([base, local, remote], before);
});

test('a remote voice selection survives a stale progress write and local voice conflicts win', () => {
  const base = createInitialState(), local = clone(base), remote = clone(base);
  child(local).completed['dino-1'] = record();
  remote.settings.voice = 'yunxi';
  const merged = mergeConcurrentState(base, local, remote);
  assert.equal(merged.settings.voice, 'yunxi');
  assert.deepEqual(child(merged).completed, { 'dino-1': record() });
  local.settings.voice = 'xiaoyi';
  assert.equal(mergeConcurrentState(base, local, remote).settings.voice, 'xiaoyi');
});

test('old v1 settings without a voice merge as the default while preserving a new selection', () => {
  const base = createInitialState(); delete base.settings.voice;
  const local = clone(base), remote = clone(base);
  local.settings.voice = 'xiaoyi'; remote.settings.sound = false;
  const merged = mergeConcurrentState(base, local, remote);
  assert.deepEqual(merged.settings, { sound: false, rate: .85, voice: 'xiaoyi' });
  assert.equal(validateSave(merged), true);
});
