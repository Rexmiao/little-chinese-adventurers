import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { WORLDS } from '../dist/curriculum.js';
import { art, scene } from '../dist/art.js';
import { getAudioClips } from '../dist/audio-catalog.js';
import { DEFAULT_VOICE, VOICE_OPTIONS, voiceAudioUrl } from '../dist/voices.js';

test('all three selectable voices contain every story, option and feedback as verified offline MP3s', async () => {
  const summary = JSON.parse(await readFile(new URL('../dist/audio/voices.json', import.meta.url), 'utf8'));
  const clips = getAudioClips();
  const clipIds = clips.map(clip => clip.id).sort();
  const recordingsByClip = new Map(clips.map(clip => [clip.id, new Set()]));
  assert.equal(summary.defaultVoice, DEFAULT_VOICE);
  assert.deepEqual(summary.voices.map(voice => voice.id), VOICE_OPTIONS.map(voice => voice.id));
  assert.equal(summary.totalClips, clips.length * VOICE_OPTIONS.length);
  let allBytes = 0;
  for (const option of VOICE_OPTIONS) {
    const pack = summary.voices.find(voice => voice.id === option.id);
    const manifestPath = `${option.audioDirectory}/manifest.json`;
    assert.equal(pack.voice, option.voice);
    assert.equal(pack.name, option.name);
    assert.equal(pack.manifest, manifestPath);
    assert.equal(pack.clips, clips.length);
    const manifest = JSON.parse(await readFile(new URL(`../dist/${manifestPath}`, import.meta.url), 'utf8'));
    assert.equal(manifest.version, 4);
    assert.equal(manifest.voiceId, option.id);
    assert.equal(manifest.voice, option.voice);
    assert.equal(manifest.format, 'mp3');
    assert.deepEqual(Object.keys(manifest.clips).sort(), clipIds);
    const files = await readdir(new URL(`../dist/${option.audioDirectory}/`, import.meta.url));
    assert.deepEqual(files.filter(file => file.endsWith('.mp3')).sort(), clipIds.map(id => `${id}.mp3`).sort());
    let packBytes = 0;
    for (const { id, text, role } of clips) {
      const entry = manifest.clips[id];
      const label = `${option.id}/${id}`;
      assert.equal(entry.text, text, `narration must be regenerated after changing ${label}`);
      assert.equal(entry.role, role, `role mismatch for ${label}`);
      assert.equal(entry.voice, option.voice, `wrong voice for ${label}`);
      assert.equal(entry.file, `${option.audioDirectory}/${id}.mp3`);
      const audioUrl = new URL(`../dist/${entry.file}`, import.meta.url);
      assert.equal(voiceAudioUrl(id, option.id), audioUrl.href, `playback must route to the bundled recording for ${label}`);
      const buffer = await readFile(audioUrl);
      assert.equal(entry.bytes, buffer.length, label);
      assert.ok(buffer.length > 1000, label);
      assert.ok(buffer.toString('ascii', 0, 3) === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0), `invalid MP3 signature for ${label}`);
      assert.ok(Number.isFinite(entry.durationSeconds) && entry.durationSeconds > 0, `missing duration for ${label}`);
      const hash = createHash('sha256').update(buffer).digest('hex');
      assert.equal(entry.sha256, hash, `recording content mismatch for ${label}`);
      recordingsByClip.get(id).add(hash);
      packBytes += buffer.length;
    }
    assert.equal(pack.bytes, packBytes, `${option.id} byte total must match actual recordings`);
    allBytes += packBytes;
  }
  assert.equal(summary.totalBytes, allBytes);
  for (const [id, hashes] of recordingsByClip) assert.equal(hashes.size, VOICE_OPTIONS.length, `selectable voices must use distinct recordings for ${id}`);
});

test('every lesson illustration exists, stays local, and uses unique SVG identifiers', () => {
  const graphics = WORLDS.flatMap(world => [scene(world.id), ...world.missions.flatMap(mission => mission.choices.map(choice => art(choice.art)))]);
  const ids = new Set();
  for (const svg of graphics) {
    assert.match(svg, /^<svg/);
    assert.doesNotMatch(svg, /<script|<foreignObject|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
    for (const match of svg.matchAll(/\bid="([^"]+)"/g)) {
      assert.ok(!ids.has(match[1]), `duplicate SVG id ${match[1]}`); ids.add(match[1]);
    }
  }
});
