import { _electron } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '.cache', 'voice-choice-qa', Date.now().toString());
await fs.mkdir(output, { recursive: true });
const packaged = process.argv.includes('--packaged');
const executablePath = packaged
  ? path.join(root, 'desktop-release', 'win-unpacked', 'LittleChineseAdventurers.exe')
  : path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const env = { ...process.env, CHINESE_GAME_TEST_DATA: path.join(output, 'profile') };
for (const key of Object.keys(env)) if (['electron_run_as_node', 'node_options', 'node_path'].includes(key.toLowerCase())) delete env[key];

async function launch() {
  const desktop = await _electron.launch({ executablePath, args: [...(packaged ? [] : [root]), '--desktop-qa'], env, timeout: 45000 });
  const log = message => fs.appendFile(path.join(output, 'process.log'), new Date().toISOString() + ' ' + message + '\n').catch(() => {});
  desktop.process().stderr.on('data', data => { void log(data.toString()); });
  desktop.process().on('exit', (code, signal) => { void log(JSON.stringify({ exitCode: code, signal })); });
  await desktop.evaluate(({ BrowserWindow }) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.on('render-process-gone', (_event, detail) => console.error('Renderer gone', JSON.stringify(detail)));
    }
  });
  const page = await desktop.firstWindow();
  await page.waitForSelector('.world-card');
  return { desktop, page };
}

async function settings(page) {
  await page.locator('[data-action="parents"]').click();
  if (await page.locator('#gate-form').count()) {
    await page.locator('#gate-answer').fill('13');
    await page.locator('#gate-form').evaluate(form => form.requestSubmit());
  }
  await page.waitForSelector('#settings-form');
}

let desktop;
try {
  let page;
  ({ desktop, page } = await launch());
  // Load an actual old on-disk save with two children's progress and no voice
  // field, instead of testing only brand-new profiles.
  await page.evaluate(async () => {
    const { createInitialState, completeMission } = await import('./curriculum.js');
    let state = completeMission(createInitialState(), 'child-1', 'dino-1');
    state = completeMission(state, 'child-2', 'farm-1', 'independent');
    state.settings.sound = false;
    delete state.settings.voice;
    localStorage.setItem('little-chinese-adventure-v1', JSON.stringify(state));
  });
  await page.reload();
  await page.waitForSelector('.world-card');
  await page.evaluate(() => {
    window.__voiceAudios = [];
    window.__voiceLog = [];
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      window.__voiceAudios.push(this);
      window.__voiceLog.push({ src: this.src, rate: this.playbackRate });
      return original.apply(this, args);
    };
  });
  await settings(page);
  assert.equal(await page.locator('input[name="voice"]').count(), 3);
  assert.equal(await page.locator('input[name="voice"]:checked').inputValue(), 'xiaoxiao');
  const sources = {
    xiaoxiao: 'app://game/audio/welcome.mp3',
    xiaoyi: 'app://game/audio/voices/xiaoyi/welcome.mp3',
    yunxi: 'app://game/audio/voices/yunxi/welcome.mp3',
  };
  for (const [voice, src] of Object.entries(sources)) {
    const button = page.locator(`[data-action="voice-preview"][data-voice="${voice}"]`);
    await button.click();
    await page.waitForFunction(src => window.__voiceLog.at(-1)?.src === src, src);
    await page.waitForFunction(() => window.__voiceAudios.at(-1)?.ended, null, { timeout: 15000 });
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
    const save = await page.evaluate(() => JSON.parse(localStorage.getItem('little-chinese-adventure-v1')));
    assert.equal(save.settings.sound, false, 'Explicit preview must work while automatic sound is muted');
    assert.ok(!save.settings.voice || save.settings.voice === 'xiaoxiao', 'Preview must not persist a choice');
    assert.deepEqual(save.profiles.map(profile => Object.keys(profile.completed).length), [1, 1]);
  }
  // Switch while audio is actually playing, then close with an uncommitted
  // radio choice. No old preview may continue or become the saved preference.
  await page.locator('[data-action="voice-preview"][data-voice="xiaoyi"]').click();
  await page.locator('[data-action="voice-preview"][data-voice="yunxi"]').click();
  assert.ok(await page.evaluate(() => window.__voiceAudios.filter(audio => !audio.paused).length <= 1));
  await page.locator('input[name="voice"][value="yunxi"]').check();
  await page.locator('[data-action="close-modal"]').click();
  assert.ok(await page.evaluate(() => window.__voiceAudios.every(audio => audio.paused)));
  await settings(page);
  assert.equal(await page.locator('input[name="voice"]:checked').inputValue(), 'xiaoxiao');
  await page.locator('input[name="voice"][value="yunxi"]').check();
  await page.locator('.voice-picker').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(output, 'voice-settings.png') });
  await page.setViewportSize({ width: 420, height: 900 });
  assert.ok(await page.evaluate(() => {
    const box = document.querySelector('.voice-picker').getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
  }), 'Voice cards must fit a narrow window');
  await page.screenshot({ path: path.join(output, 'voice-settings-narrow.png') });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#settings-form button[type="submit"]').click();
  let save = await page.evaluate(() => JSON.parse(localStorage.getItem('little-chinese-adventure-v1')));
  assert.equal(save.settings.voice, 'yunxi');
  await page.locator('[data-action="sound"]').click();
  await page.locator('[data-world="dino"]').click();
  await page.locator('[data-mission="dino-1"]').click();
  await page.waitForFunction(() => window.__voiceLog.some(item => item.src.endsWith('/voices/yunxi/dino-1-story.mp3')));
  await fs.writeFile(path.join(output, 'story-checkpoint.json'), JSON.stringify(await page.evaluate(() => ({
    log: window.__voiceLog, save: JSON.parse(localStorage.getItem('little-chinese-adventure-v1')),
  })), null, 2));
  // Listen through the same real UI, then keep selection and response audio
  // quick enough for a bounded test while preserving production media playback.
  await page.locator('[data-action="story-choice"]').first().click();
  await page.waitForFunction(() => !document.querySelector('[data-action="begin-task"]').disabled, null, { timeout: 30000 });
  await page.locator('[data-action="begin-task"]').click();
  await page.waitForFunction(() => window.__voiceLog.some(item => item.src.endsWith('/voices/yunxi/dino-1.mp3')));
  await page.locator('[data-drag-choice="water"]').click();
  await page.locator('[data-drop-target="mouth"]').click();
  await page.waitForSelector('.completion-card', { timeout: 30000 });
  await page.waitForFunction(() => ['dino-1-choice-water', 'dino-1-hands-on-success', 'dino-1-reaction'].every(
    id => window.__voiceLog.some(item => item.src.endsWith('/voices/yunxi/' + id + '.mp3'))), null, { timeout: 15000 });
  save = await page.evaluate(() => JSON.parse(localStorage.getItem('little-chinese-adventure-v1')));
  assert.deepEqual(save.profiles.map(profile => Object.keys(profile.completed).length), [1, 1]);
  const playLog = await page.evaluate(() => window.__voiceLog);
  await desktop.close(); desktop = null;
  ({ desktop, page } = await launch());
  await settings(page);
  assert.equal(await page.locator('input[name="voice"]:checked').inputValue(), 'yunxi');
  const result = { ok: true, packaged, output, voices: Object.keys(sources), realAudioPreviews: true,
    previewDoesNotChangeChoice: true, rapidPreviewStopsOldAudio: true, closeStopsPreview: true,
    savedVoiceUsedByStoryQuestionChoiceAndFeedback: true, narrowWindow: true, oldSavePreserved: true, restartVoice: 'yunxi', playLog };
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ok: true, output, packaged, voices: 3, restartVoice: 'yunxi' }));
} finally {
  if (desktop) await desktop.close();
}
