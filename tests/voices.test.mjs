import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_OPTIONS, DEFAULT_VOICE, normalizeVoice, voiceAudioUrl } from '../dist/voices.js';

test('the three selectable voices resolve authored clips to distinct bundled MP3 packs', () => {
  assert.equal(DEFAULT_VOICE, 'xiaoxiao');
  assert.deepEqual(VOICE_OPTIONS.map(voice => voice.id), ['xiaoxiao', 'xiaoyi', 'yunxi']);
  assert.match(voiceAudioUrl('dino-1', 'xiaoxiao'), /\/audio\/dino-1\.mp3$/);
  assert.match(voiceAudioUrl('dino-1', 'xiaoyi'), /\/audio\/voices\/xiaoyi\/dino-1\.mp3$/);
  assert.match(voiceAudioUrl('dino-1', 'yunxi'), /\/audio\/voices\/yunxi\/dino-1\.mp3$/);
  assert.equal(normalizeVoice(undefined), DEFAULT_VOICE);
  assert.equal(voiceAudioUrl('welcome', '../unknown'), voiceAudioUrl('welcome', DEFAULT_VOICE));
  assert.throws(() => voiceAudioUrl('../outside'), TypeError);
});
