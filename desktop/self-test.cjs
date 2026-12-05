const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

// Diagnostic entry point is used only with --self-test and an explicit report
// path. Its isolated profile never opens or modifies the family's real saves.
async function rendererCheck(phase) {
  const wait = async (condition, label, limit = 10000) => {
    const start = Date.now();
    while (!condition()) { if (Date.now() - start > limit) throw new Error('Timed out: ' + label); await new Promise(resolve => setTimeout(resolve, 25)); }
  };
  const click = selector => {
    const element = document.querySelector(selector);
    if (!element || element.disabled) throw new Error('Unavailable control: ' + selector);
    element.click();
  };
  const key = 'little-chinese-adventure-v1';
  await wait(() => document.querySelectorAll('.world-card').length === 4, 'game loaded');
  if (phase === 'persist') {
    const save = JSON.parse(localStorage.getItem(key));
    if (Object.keys(save.profiles[0].completed).length !== 24 || Object.keys(save.profiles[1].completed).length !== 1 || save.profiles[0].name !== '桌面探险家' || save.settings.voice !== 'yunxi') throw new Error('Desktop progress or selected voice did not survive restart');
    return { ok: true, phase, url: location.href, counts: save.profiles.map(p => Object.keys(p.completed).length), name: save.profiles[0].name, voice: save.settings.voice, nodeInRenderer: typeof window.require };
  }
  const { WORLDS, validateSave } = await import('app://game/curriculum.js?v=hands-on-3');
  const { getActivity } = await import('app://game/activities.js');
  const { getAudioClips } = await import('app://game/audio-catalog.js');
  const expectedClipCount = getAudioClips().length;
  const manifest = await (await fetch('app://game/audio/manifest.json')).json();
  if (Object.keys(manifest.clips).length !== expectedClipCount) throw new Error('Incomplete bundled narration');
  const { VOICE_OPTIONS, voiceAudioUrl } = await import('app://game/voices.js');
  const packs = await (await fetch('app://game/audio/voices.json')).json();
  if (packs.totalClips !== expectedClipCount * VOICE_OPTIONS.length || packs.voices.length !== VOICE_OPTIONS.length) throw new Error('Incomplete selectable voice packs');
  const playedVoices = [];
  for (const voice of VOICE_OPTIONS) {
    const pack = packs.voices.find(pack => pack.id === voice.id);
    const packManifest = await (await fetch('app://game/' + pack.manifest)).json();
    if (Object.keys(packManifest.clips).length !== expectedClipCount || packManifest.voice !== voice.voice) throw new Error('Invalid voice pack ' + voice.id);
    const audio = new Audio(voiceAudioUrl('dino-1-choice-water', voice.id));
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { audio.pause(); reject(new Error('Bundled MP3 did not finish')); }, 15000);
      audio.addEventListener('ended', () => { clearTimeout(timeout); resolve(); }, { once: true });
      audio.addEventListener('error', () => { clearTimeout(timeout); reject(new Error('Bundled MP3 could not play')); }, { once: true });
      audio.play().catch(error => { clearTimeout(timeout); reject(error); });
    });
    playedVoices.push({ id: voice.id, duration: audio.duration, source: audio.src });
  }
  if (document.querySelector('[data-action="sound"]').getAttribute('aria-pressed') === 'true') click('[data-action="sound"]');
  const enterStory = async () => {
    await wait(() => document.querySelector('#story-heading'), 'story');
    click('[data-action="story-choice"]');
    await wait(() => document.querySelector('[data-action="begin-task"]') && !document.querySelector('[data-action="begin-task"]').disabled, 'story response');
    click('[data-action="begin-task"]');
    await wait(() => document.querySelector('#task-heading'), 'task');
  };
  const choose = async (mission, id) => {
    await wait(() => document.querySelector('[data-choice="' + id + '"]') && !document.querySelector('[data-choice="' + id + '"]').disabled, 'choice ' + id);
    click('[data-choice="' + id + '"]');
    if (getActivity(mission.id)) click('[data-drop-target].next-zone');
    await wait(() => document.querySelector('.completion-card') || !document.querySelector('[data-choice="' + id + '"]').disabled, 'selection feedback');
  };
  const finish = async mission => {
    await enterStory();
    if (['choose', 'read'].includes(mission.type)) await choose(mission, mission.answer);
    else if (mission.type === 'build') for (const id of mission.target) await choose(mission, id);
    else click('[data-action="confirm"][data-mode="helped"]');
    await wait(() => document.querySelector('.completion-card'), 'completion');
  };
  for (const world of WORLDS) {
    click('[data-world="' + world.id + '"]');
    click('[data-mission="' + world.missions[0].id + '"]');
    for (const mission of world.missions) {
      await finish(mission); click('[data-action="next"]');
    }
    if (world.id !== 'space') await wait(() => document.querySelectorAll('.world-card').length === 4, 'world map');
  }
  await wait(() => document.querySelector('.final-page'), 'ending');
  click('[data-action="home"]');
  click('[data-action="profiles"]'); click('[data-profile="child-2"]');
  click('[data-action="start"]'); await finish(WORLDS[0].missions[0]);
  click('.completion-card [data-action="home"]');
  click('[data-action="parents"]');
  document.querySelector('#gate-answer').value = '13'; document.querySelector('#gate-form').requestSubmit();
  await wait(() => document.querySelector('#settings-form'), 'parent toolbox');
  click('[data-action="export"]');
  const migrated = JSON.parse(localStorage.getItem(key));
  migrated.profiles[0].name = '桌面探险家';
  // Simulate a real v1 backup made before voice selection was introduced.
  delete migrated.settings.voice;
  const file = new File([JSON.stringify(migrated)], '旧进度.json', { type: 'application/json' });
  const transfer = new DataTransfer(); transfer.items.add(file);
  const input = document.querySelector('#import-file'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(() => document.querySelector('[data-action="import-confirm"]'), 'backup import confirmation');
  click('[data-action="import-confirm"]');
  await wait(() => document.querySelectorAll('.world-card').length === 4, 'import finished');
  if (JSON.parse(localStorage.getItem(key)).settings.voice !== 'xiaoxiao') throw new Error('Legacy backup did not get the default voice');
  click('[data-action="parents"]');
  if (document.querySelector('#gate-form')) { document.querySelector('#gate-answer').value = '13'; document.querySelector('#gate-form').requestSubmit(); }
  await wait(() => document.querySelector('#settings-form'), 'voice settings');
  document.querySelector('input[name="voice"][value="yunxi"]').click();
  document.querySelector('#settings-form').requestSubmit();
  await wait(() => !document.querySelector('#settings-form'), 'voice preference saved');
  const saved = JSON.parse(localStorage.getItem(key));
  if (!validateSave(saved)) throw new Error('Desktop save is invalid');
  if (Object.keys(saved.profiles[0].completed).length !== 24 || Object.keys(saved.profiles[1].completed).length !== 1 || saved.profiles[0].name !== '桌面探险家') throw new Error('Import did not preserve both children');
  if (saved.settings.voice !== 'yunxi') throw new Error('Voice preference was not saved');
  const beforeWriting = localStorage.getItem(key);
  click('[data-action="writing"]');
  await wait(() => document.querySelector('#writing-canvas'), 'writing board');
  const canvas = document.querySelector('#writing-canvas');
  const bounds = canvas.getBoundingClientRect();
  const pointer = (type, fraction, buttons) => new PointerEvent(type, {
    bubbles: true, pointerId: 51, pointerType: 'pen', isPrimary: true, button: 0, buttons,
    clientX: bounds.left + bounds.width * fraction, clientY: bounds.top + bounds.height * .51,
  });
  if (!document.querySelector('[data-action="writing-finish"]').disabled) throw new Error('Empty writing board should not be marked complete');
  canvas.dispatchEvent(pointer('pointerdown', .22, 1));
  for (let step = 0; step < 10; step++) canvas.dispatchEvent(pointer('pointermove', .25 + step * .055, 1));
  canvas.dispatchEvent(pointer('pointerup', .76, 0));
  await wait(() => !document.querySelector('[data-action="writing-finish"]').disabled, 'actual ink enables writing completion');
  click('[data-action="writing-finish"]');
  await wait(() => document.querySelector('#writing-feedback')?.hidden === false, 'writing encouragement');
  if (localStorage.getItem(key) !== beforeWriting) throw new Error('Writing practice must not change progress or selected voice');
  click('[data-action="home"]');
  return { ok: true, phase, url: location.href, counts: saved.profiles.map(p => Object.keys(p.completed).length), name: saved.profiles[0].name, voice: saved.settings.voice, audioClips: packs.totalClips, playedVoices, legacyImport: true, handwriting: true, nodeInRenderer: typeof window.require, exportTriggered: true };
}

async function runSelfTest(window, { phase, reportPath }) {
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  const report = await window.webContents.executeJavaScript('(' + rendererCheck.toString() + ')(' + JSON.stringify(phase) + ')', true);
  if (phase === 'journey') {
    const backup = path.join(path.dirname(reportPath), '桌面进度备份.json');
    let bytes;
    for (let attempt = 0; attempt < 80; attempt++) {
      try { bytes = await fs.readFile(backup, 'utf8'); JSON.parse(bytes); break; } catch { await delay(50); }
    }
    assert.ok(bytes, 'Blob progress export must create a real JSON file');
    const exported = JSON.parse(bytes);
    assert.deepEqual(exported.profiles.map(p => Object.keys(p.completed).length), [24, 1]);
    report.exportFile = backup;
  }
  // Persistence checks intentionally finish before the first compositor frame.
  // They verify saved data, while the journey/window tests verify rendering.
  if (phase === 'journey') {
    const screenshot = reportPath.replace(/\.json$/i, '') + '.png';
    let image;
    for (let attempt = 0; attempt < 5; attempt++) {
      try { image = await window.webContents.capturePage(undefined, { stayHidden: true }); if (!image.isEmpty()) break; }
      catch (error) { if (attempt === 4) throw error; }
      await delay(200);
    }
    assert.ok(image && !image.isEmpty(), 'The game must render a nonempty frame');
    await fs.writeFile(screenshot, image.toPNG()); report.screenshot = screenshot;
  }
  return report;
}
module.exports = { runSelfTest };
