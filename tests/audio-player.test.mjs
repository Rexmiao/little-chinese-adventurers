import test from 'node:test';
import assert from 'node:assert/strict';
import { Narrator } from '../dist/audio-player.js';

const turn = () => new Promise(resolve => setImmediate(resolve));
const clip = id => ({ id, text: `普通话提示：${id}` });
const namedError = name => Object.assign(new Error(name), { name });

class FakeAudio extends EventTarget {
  constructor(url, rejection = null) {
    super();
    this.url = String(url);
    this.src = this.url;
    this.rejection = rejection;
    this.paused = true;
    this.currentTime = 0;
    this.playbackRate = 1;
    this.playCalls = 0;
    this.pauseCalls = 0;
  }
  play() {
    this.playCalls++;
    if (this.rejection) return Promise.reject(this.rejection);
    this.paused = false;
    queueMicrotask(() => { if (!this.paused) this.emit('playing'); });
    return Promise.resolve();
  }
  pause() { this.paused = true; this.pauseCalls++; }
  load() {}
  removeAttribute(name) { if (name === 'src') this.src = ''; }
  emit(type) {
    if (type === 'ended') this.paused = true;
    const event = new Event(type);
    this.dispatchEvent(event);
    this[`on${type}`]?.call(this, event);
  }
}

class FakeUtterance extends EventTarget {
  constructor(text) { super(); this.text = text; }
  emit(type) {
    const event = new Event(type);
    this.dispatchEvent(event);
    this[`on${type}`]?.call(this, event);
  }
}

function harness(t, { enabled = true, rate = .85, voice = () => 'xiaoxiao', rejections = [], tts = true, voices = [{ name: '普通话测试声音', lang: 'zh-CN', localService: true }] } = {}) {
  const audios = [], utterances = [], highlights = [], unavailable = [];
  const speech = tts ? {
    cancelCalls: 0,
    getVoices: () => voices,
    speak: utterance => { utterances.push(utterance); },
    cancel() { this.cancelCalls++; }
  } : null;
  const narrator = new Narrator({
    enabled: () => enabled,
    rate: () => rate,
    voice,
    onClip: value => { highlights.push(value); },
    onUnavailable: (...args) => { unavailable.push(args); },
    audioFactory: url => {
      const audio = new FakeAudio(url, rejections[audios.length] || null);
      audios.push(audio);
      return audio;
    },
    speech,
    utteranceFactory: text => new FakeUtterance(text)
  });
  t.after(() => narrator.cancel());
  return { narrator, audios, utterances, highlights, unavailable, speech };
}

test('clips play in order and wait for ended rather than play() resolution', { timeout: 1500 }, async t => {
  const h = harness(t);
  let settled = false;
  const result = h.narrator.play([clip('first'), clip('second')]).then(value => { settled = true; return value; });
  await turn();
  assert.equal(h.audios.length, 1);
  assert.match(h.audios[0].url, /first\.mp3$/);
  assert.equal(h.audios[0].playCalls, 1);
  assert.equal(settled, false);
  assert.ok(h.highlights.some(value => value?.id === 'first'));
  h.audios[0].emit('ended');
  await turn();
  assert.equal(h.audios.length, 2);
  assert.match(h.audios[1].url, /second\.mp3$/);
  assert.equal(settled, false);
  h.audios[1].emit('ended');
  assert.deepEqual(await result, { cancelled: false, played: 2 });
  assert.equal(h.highlights.at(-1), null);
});

test('cancel stops current audio, settles its promise, and never plays later clips', { timeout: 1500 }, async t => {
  const h = harness(t);
  const result = h.narrator.play([clip('first'), clip('never')]);
  await turn();
  const beforeCancels = h.speech.cancelCalls;
  h.narrator.cancel();
  assert.deepEqual(await result, { cancelled: true, played: 0 });
  assert.equal(h.audios[0].paused, true);
  assert.ok(h.audios[0].pauseCalls > 0);
  assert.ok(h.speech.cancelCalls > beforeCancels);
  h.audios[0].emit('ended');
  await turn();
  assert.equal(h.audios.length, 1);
  assert.equal(h.highlights.at(-1), null);
});

test('a replacement cancels the old sequence and ignores its late events', { timeout: 1500 }, async t => {
  const h = harness(t);
  const oldResult = h.narrator.play([clip('old'), clip('old-next')]);
  await turn();
  const newResult = h.narrator.play([clip('new')]);
  assert.deepEqual(await oldResult, { cancelled: true, played: 0 });
  await turn();
  assert.equal(h.audios.length, 2);
  assert.equal(h.audios[0].paused, true);
  assert.match(h.audios[1].url, /new\.mp3$/);
  h.audios[0].emit('ended');
  h.audios[0].emit('error');
  await turn();
  assert.equal(h.audios.length, 2);
  assert.equal(h.utterances.length, 0);
  h.audios[1].emit('ended');
  assert.deepEqual(await newResult, { cancelled: false, played: 1 });
});

test('muted playback skips audio while an explicit forced replay can play', { timeout: 1500 }, async t => {
  const h = harness(t, { enabled: false });
  assert.deepEqual(await h.narrator.play([clip('muted')]), { cancelled: false, played: 0 });
  assert.equal(h.audios.length, 0);
  assert.equal(h.utterances.length, 0);
  const forced = h.narrator.play([clip('manual')], { force: true });
  await turn();
  assert.equal(h.audios.length, 1);
  h.audios[0].emit('ended');
  assert.deepEqual(await forced, { cancelled: false, played: 1 });
});

test('missing MP3 falls back to TTS once even if rejection and error both fire', { timeout: 1500 }, async t => {
  const h = harness(t, { rejections: [namedError('NotSupportedError')] });
  const result = h.narrator.play([clip('missing'), clip('next')]);
  await turn();
  assert.equal(h.utterances.length, 1);
  assert.equal(h.utterances[0].text, clip('missing').text);
  h.audios[0].emit('error');
  await turn();
  assert.equal(h.utterances.length, 1);
  assert.equal(h.audios.length, 1);
  h.utterances[0].emit('end');
  await turn();
  assert.equal(h.audios.length, 2);
  h.audios[1].emit('ended');
  assert.deepEqual(await result, { cancelled: false, played: 2 });
});

test('missing MP3 with no TTS or no Chinese voice skips ahead without locking', { timeout: 1500 }, async t => {
  for (const options of [{ tts: false }, { voices: [{ name: 'English only', lang: 'en-US' }] }]) {
    const h = harness(t, options);
    const result = h.narrator.play([clip('missing'), clip('next')]);
    await turn();
    h.audios[0].emit('error');
    await turn();
    assert.equal(h.utterances.length, 0);
    assert.equal(h.audios.length, 2);
    h.audios[1].emit('ended');
    assert.deepEqual(await result, { cancelled: false, played: 1 });
  }
});

test('autoplay rejection ends the sequence without TTS or later clips', { timeout: 1500 }, async t => {
  const h = harness(t, { rejections: [namedError('NotAllowedError')] });
  const result = await h.narrator.play([clip('blocked'), clip('never')]);
  assert.deepEqual(result, { cancelled: false, played: 0 });
  assert.equal(h.audios.length, 1);
  assert.equal(h.utterances.length, 0);
  assert.equal(h.highlights.at(-1), null);
});

test('cancelling TTS settles the sequence even when synthesis sends no end event', { timeout: 1500 }, async t => {
  const h = harness(t);
  const result = h.narrator.play([clip('missing'), clip('never')]);
  await turn();
  h.audios[0].emit('error');
  await turn();
  assert.equal(h.utterances.length, 1);
  const beforeCancels = h.speech.cancelCalls;
  h.narrator.cancel();
  assert.deepEqual(await result, { cancelled: true, played: 0 });
  assert.ok(h.speech.cancelCalls > beforeCancels);
  h.utterances[0].emit('end');
  h.utterances[0].emit('error');
  await turn();
  assert.equal(h.audios.length, 1);
  assert.equal(h.highlights.at(-1), null);
});

test('late ended from failed media cannot finish the active TTS fallback', { timeout: 1500 }, async t => {
  const h = harness(t);
  let settled = false;
  const result = h.narrator.play([clip('missing'), clip('next')]).then(value => { settled = true; return value; });
  await turn();
  h.audios[0].emit('error');
  await turn();
  assert.equal(h.utterances.length, 1);
  assert.equal(h.audios[0].paused, true);
  h.audios[0].emit('ended');
  h.audios[0].emit('error');
  await turn();
  assert.equal(h.audios.length, 1, 'the next MP3 must wait for synthesis to finish');
  assert.equal(h.utterances.length, 1, 'late media errors must not start synthesis again');
  assert.equal(settled, false);
  h.utterances[0].emit('end');
  await turn();
  assert.equal(h.audios.length, 2);
  assert.match(h.audios[1].url, /next\.mp3$/);
  h.audios[1].emit('ended');
  assert.deepEqual(await result, { cancelled: false, played: 2 });
});

test('each saved voice uses its own bundled recording and preserves playback speed', { timeout: 1500 }, async t => {
  for (const [voice, suffix] of [
    ['xiaoxiao', '/audio/welcome.mp3'],
    ['xiaoyi', '/audio/voices/xiaoyi/welcome.mp3'],
    ['yunxi', '/audio/voices/yunxi/welcome.mp3']
  ]) {
    const h = harness(t, { voice: () => voice, rate: .95 });
    const result = h.narrator.play([clip('welcome')]);
    await turn();
    assert.ok(h.audios[0].url.endsWith(suffix), h.audios[0].url);
    assert.equal(h.audios[0].playbackRate, .95 / .85);
    assert.equal(h.audios[0].preservesPitch, true);
    h.audios[0].emit('ended');
    assert.deepEqual(await result, { cancelled: false, played: 1 });
  }
});

test('a forced audition overrides the saved voice once without changing later narration', { timeout: 1500 }, async t => {
  const h = harness(t, { enabled: false, voice: () => 'xiaoyi' });
  const audition = h.narrator.play([clip('welcome')], { force: true, voice: 'yunxi' });
  await turn();
  assert.ok(h.audios[0].url.endsWith('/audio/voices/yunxi/welcome.mp3'));
  h.audios[0].emit('ended');
  await audition;
  assert.equal(h.narrator.voice(), 'xiaoyi');
  const normal = h.narrator.play([clip('story')], { force: true });
  await turn();
  assert.ok(h.audios[1].url.endsWith('/audio/voices/xiaoyi/story.mp3'));
  h.audios[1].emit('ended');
  assert.deepEqual(await normal, { cancelled: false, played: 1 });
});

test('a sequence locks its voice while the next sequence reads the new preference', { timeout: 1500 }, async t => {
  let preferred = 'xiaoyi';
  const h = harness(t, { voice: () => preferred });
  const story = h.narrator.play([clip('story'), clip('choice')]);
  await turn();
  preferred = 'yunxi';
  h.audios[0].emit('ended');
  await turn();
  assert.ok(h.audios[1].url.endsWith('/audio/voices/xiaoyi/choice.mp3'));
  h.audios[1].emit('ended');
  await story;
  const feedback = h.narrator.play([clip('feedback')]);
  await turn();
  assert.ok(h.audios[2].url.endsWith('/audio/voices/yunxi/feedback.mp3'));
  h.audios[2].emit('ended');
  await feedback;
});

test('starting a different voice audition cancels its predecessor and ignores stale completion', { timeout: 1500 }, async t => {
  const h = harness(t);
  const first = h.narrator.play([clip('welcome'), clip('never')], { force: true, voice: 'xiaoyi' });
  await turn();
  const second = h.narrator.play([clip('welcome')], { force: true, voice: 'yunxi' });
  assert.deepEqual(await first, { cancelled: true, played: 0 });
  await turn();
  assert.equal(h.audios[0].paused, true);
  assert.ok(h.audios[1].url.endsWith('/audio/voices/yunxi/welcome.mp3'));
  h.audios[0].emit('ended');
  h.audios[0].emit('error');
  await turn();
  assert.equal(h.audios.length, 2);
  assert.equal(h.utterances.length, 0);
  h.audios[1].emit('ended');
  assert.deepEqual(await second, { cancelled: false, played: 1 });
});

test('missing recording prefers the matching installed voice over another Chinese voice', { timeout: 1500 }, async t => {
  const matching = { name: 'Microsoft Yunxi Online (Natural) - Chinese (Mainland)', lang: 'zh-CN' };
  const h = harness(t, {
    voice: () => 'yunxi',
    voices: [{ name: 'Microsoft Yaoyao', lang: 'zh-CN' }, matching],
    rejections: [namedError('NotSupportedError')]
  });
  const result = h.narrator.play([clip('missing')]);
  await turn();
  assert.equal(h.utterances[0].voice, matching);
  assert.equal(h.unavailable.length, 0);
  h.utterances[0].emit('end');
  assert.deepEqual(await result, { cancelled: false, played: 1 });
});

test('a different system fallback voice is disclosed once per sequence', { timeout: 1500 }, async t => {
  const h = harness(t, { voice: () => 'xiaoyi', rejections: [namedError('NotSupportedError'), namedError('NotSupportedError')] });
  const result = h.narrator.play([clip('missing'), clip('also-missing')]);
  await turn();
  assert.equal(h.utterances[0].voice.name, '普通话测试声音');
  assert.deepEqual(h.unavailable, [['voice-fallback']]);
  h.utterances[0].emit('end');
  await turn();
  assert.equal(h.utterances.length, 2);
  assert.deepEqual(h.unavailable, [['voice-fallback']]);
  h.utterances[1].emit('end');
  assert.deepEqual(await result, { cancelled: false, played: 2 });
});
