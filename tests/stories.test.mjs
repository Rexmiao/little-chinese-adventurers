import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS } from '../dist/curriculum.js';
import { STORY_ARCS, STORIES, getStory, getStoryClips } from '../dist/stories.js';

const chineseLength = text => [...text.matchAll(/\p{Script=Han}/gu)].length;
const missionIds = WORLDS.flatMap(world => world.missions.map(mission => mission.id));

test('all 24 curriculum missions have one short, readable story about their world companion', () => {
  assert.equal(missionIds.length, 24);
  assert.deepEqual(Object.keys(STORIES).sort(), [...missionIds].sort());
  for (const world of WORLDS) {
    const arc = STORY_ARCS[world.id];
    assert.ok(arc, `missing world arc: ${world.id}`);
    for (const mission of world.missions) {
      const entry = getStory(mission.id);
      assert.ok(entry.title.trim(), mission.id);
      assert.ok(entry.paragraphs.length >= 2 && entry.paragraphs.length <= 3, mission.id);
      assert.ok(entry.paragraphs.every(paragraph => typeof paragraph === 'string' && paragraph.trim()), mission.id);
      assert.equal(entry.speech, entry.paragraphs.join(''), mission.id);
      const length = chineseLength(entry.speech);
      assert.ok(length >= 60 && length <= 95, `${mission.id} speech has ${length} Han characters`);
      assert.ok(entry.speech.includes(arc.companion), `${mission.id} has the same identifiable companion`);
      assert.ok(chineseLength(entry.reaction) >= 20 && chineseLength(entry.reaction) <= 40,
        `${mission.id} reaction is short enough to hear as feedback`);
      assert.ok(entry.next.trim(), `${mission.id} connects to its next scene`);
    }
  }
  assert.equal(getStory('missing-1'), null);
  assert.equal(getStory('toString'), null);
});

test('each story has two distinct, unscored choices and a positive reply for either choice', () => {
  for (const [id, entry] of Object.entries(STORIES)) {
    const interaction = entry.interaction;
    assert.ok(interaction.prompt.trim(), id);
    assert.deepEqual(Object.keys(interaction).sort(), ['answers', 'prompt'], `${id} has no correct-answer key`);
    assert.equal(interaction.answers.length, 2, id);
    assert.equal(new Set(interaction.answers.map(item => item.id)).size, 2, id);
    assert.equal(new Set(interaction.answers.map(item => item.label)).size, 2, id);
    assert.equal(new Set(interaction.answers.map(item => item.reply)).size, 2, id);
    for (const item of interaction.answers) {
      assert.deepEqual(Object.keys(item).sort(), ['id', 'label', 'reply'], `${id} choice carries no score or correctness`);
      assert.match(item.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, id);
      assert.ok(chineseLength(item.label) >= 2 && chineseLength(item.label) <= 5, `${id}: ${item.label}`);
      const length = chineseLength(item.reply);
      assert.ok(length >= 10 && length <= 20, `${id} reply has ${length} Han characters: ${item.reply}`);
      assert.doesNotMatch(item.reply, /答错|不对|扣分|失败|必须|不喜欢你/, `${id} accepts either choice`);
    }
  }
});

test('audio catalog covers stories, invitations, both labels and both replies with unique stable IDs', () => {
  const clips = getStoryClips();
  assert.equal(clips.length, 24 * 8 + 4);
  assert.equal(new Set(clips.map(clip => clip.id)).size, clips.length);
  for (const clip of clips) {
    assert.match(clip.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(typeof clip.text === 'string' && clip.text.trim(), clip.id);
    assert.ok(['narrator', 'dino', 'robot', 'rabbit'].includes(clip.role), clip.id);
  }
  const byId = new Map(clips.map(clip => [clip.id, clip.text]));
  for (const [id, entry] of Object.entries(STORIES)) {
    assert.equal(byId.get(`${id}-story`), entry.speech);
    assert.equal(byId.get(`${id}-reaction`), entry.reaction);
    assert.equal(byId.get(`${id}-bridge`), entry.next);
    assert.equal(byId.get(`${id}-invite`), entry.interaction.prompt);
    for (const item of entry.interaction.answers) {
      assert.equal(byId.get(`${id}-story-${item.id}`), item.label);
      assert.equal(byId.get(`${id}-reply-${item.id}`), item.reply);
    }
  }
});

test('each world has its own closing scene, matching its sixth mission and closing audio', () => {
  assert.deepEqual(Object.keys(STORY_ARCS).sort(), WORLDS.map(world => world.id).sort());
  const clips = new Map(getStoryClips().map(clip => [clip.id, clip.text]));
  assert.equal(new Set(Object.values(STORY_ARCS).map(arc => arc.ending)).size, 4);
  for (const world of WORLDS) {
    const arc = STORY_ARCS[world.id];
    assert.ok(arc.title.trim() && arc.character.trim() && arc.opening.trim() && arc.ending.trim());
    assert.notEqual(arc.opening, arc.ending);
    assert.ok(arc.ending.includes(arc.companion));
    assert.equal(getStory(`${world.id}-6`).next, arc.ending);
    assert.equal(clips.get(`world-ending-${world.id}`), arc.ending);
  }
});
