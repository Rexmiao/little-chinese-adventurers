import { _electron } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '.cache', 'handwriting-qa', Date.now().toString());
await fs.mkdir(output, { recursive: true });
const packaged = process.argv.includes('--packaged');
const executablePath = packaged
  ? path.join(root, 'desktop-release', 'win-unpacked', 'LittleChineseAdventurers.exe')
  : path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const env = { ...process.env, CHINESE_GAME_TEST_DATA: path.join(output, 'profile') };
for (const key of Object.keys(env)) if (['electron_run_as_node', 'node_options', 'node_path'].includes(key.toLowerCase())) delete env[key];
const storageKey = 'little-chinese-adventure-v1';
const action = name => `[data-action="writing-${name}"]`;
const logs = [], pendingLogs = [], pageErrors = [];
const log = message => {
  logs.push(message);
  pendingLogs.push(fs.appendFile(path.join(output, 'process.log'), new Date().toISOString() + ' ' + message + '\n').catch(() => {}));
};
let desktop, page;

async function boardState() {
  return page.locator('#writing-board').evaluate(board => ({
    character: board.dataset.character,
    strokes: Number(board.dataset.strokeCount),
    hasInk: board.dataset.hasInk === 'true',
    demo: board.dataset.demoPlaying === 'true',
  }));
}

async function inkPixels() {
  return page.locator('#writing-canvas').evaluate(canvas => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let index = 3; index < data.length; index += 4) if (data[index]) count++;
    return count;
  });
}

async function bounds() {
  const canvas = page.locator('#writing-canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 100 && box.height > 100, 'Writing canvas must be usable');
  return box;
}

async function mouseStroke(y = .46) {
  const box = await bounds();
  await page.mouse.move(box.x + box.width * .25, box.y + box.height * y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .76, box.y + box.height * y, { steps: 18 });
  await page.mouse.up();
}

async function waitStrokes(count) {
  await page.waitForFunction(count => Number(document.querySelector('#writing-board')?.dataset.strokeCount) === count, count);
}

try {
  desktop = await _electron.launch({ executablePath, args: [...(packaged ? [] : [root]), '--desktop-qa'], env, timeout: 45000 });
  desktop.process().stderr.on('data', data => log(data.toString()));
  desktop.process().on('exit', (code, signal) => log(JSON.stringify({ code, signal })));
  // Audio still decodes and emits real media events; only native output is
  // muted so the automated run does not interrupt the family's desktop.
  await desktop.evaluate(({ BrowserWindow }) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.setAudioMuted(true);
      window.webContents.on('render-process-gone', (_event, details) => console.error('Renderer gone', JSON.stringify(details)));
    }
  });
  page = await desktop.firstWindow();
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.waitForSelector('.world-card');
  await page.evaluate(async key => {
    const { WORLDS, createInitialState, completeMission } = await import('./curriculum.js');
    let state = createInitialState();
    for (const world of WORLDS) for (const mission of world.missions) state = completeMission(state, 'child-1', mission.id);
    state = completeMission(state, 'child-2', 'dino-1', 'independent');
    state.settings.voice = 'yunxi';
    state.settings.sound = true;
    localStorage.setItem(key, JSON.stringify(state));
  }, storageKey);
  await page.reload();
  await page.waitForSelector('.world-card');
  const originalSave = await page.evaluate(key => localStorage.getItem(key), storageKey);
  await page.evaluate(() => {
    window.__writingAudios = [];
    window.__writingPlayLog = [];
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      window.__writingAudios.push(this);
      window.__writingPlayLog.push({ src: this.src, rate: this.playbackRate });
      return original.apply(this, args);
    };
  });

  await page.locator('[data-action="writing"]').click();
  await page.waitForSelector('#writing-canvas');
  const characterIds = ['yi', 'er', 'san', 'shi', 'ren', 'da', 'kou'];
  assert.equal(await page.locator('[data-action="writing-character"]').count(), characterIds.length);
  assert.equal((await boardState()).character, 'yi');
  assert.equal(await inkPixels(), 0, 'Guides must not be counted as the child’s ink');
  assert.equal(await page.locator(action('finish')).isEnabled(), false);
  // A small click does not count as writing or unlock the completion action.
  await page.locator('#writing-canvas').click();
  assert.equal(await page.locator(action('finish')).isEnabled(), false);

  await page.locator(action('listen')).click();
  await page.waitForFunction(() => window.__writingPlayLog.some(item => item.src.endsWith('/voices/yunxi/writing-yi.mp3')));
  await page.waitForFunction(() => window.__writingAudios.at(-1)?.ended, null, { timeout: 15000 });
  await page.locator(action('demo')).click();
  await page.waitForFunction(() => document.querySelector('#writing-board')?.dataset.demoPlaying === 'true');
  await page.screenshot({ path: path.join(output, 'writing-stroke-demo.png') });
  await page.waitForFunction(() => document.querySelector('#writing-board')?.dataset.demoPlaying === 'false', null, { timeout: 15000 });
  assert.equal(await page.locator(action('finish')).isEnabled(), false, 'Watching a demo cannot complete writing');

  await mouseStroke();
  await waitStrokes(1);
  assert.equal(await page.locator(action('finish')).isEnabled(), true);
  assert.ok(await inkPixels() > 100, 'A real mouse stroke must leave visible ink');
  await mouseStroke(.62);
  await waitStrokes(2);
  await page.locator(action('undo')).click();
  await waitStrokes(1);
  assert.ok(await inkPixels() > 100, 'Undo must preserve the earlier stroke');
  await page.setViewportSize({ width: 420, height: 900 });
  await page.waitForFunction(() => document.querySelector('#writing-canvas')?.getBoundingClientRect().width < 420);
  await waitStrokes(1);
  assert.ok(await inkPixels() > 100, 'Resizing must redraw the child’s normalized stroke');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Writing must fit a narrow window');
  await page.screenshot({ path: path.join(output, 'writing-narrow.png') });

  await page.locator('[data-action="writing-character"][data-character="er"]').click();
  await page.waitForSelector(action('change-cancel'));
  assert.equal((await boardState()).character, 'yi');
  await page.locator(action('change-cancel')).click();
  await waitStrokes(1);
  assert.ok(await inkPixels() > 100, 'Cancelling a character change must preserve ink');
  await page.locator('[data-action="writing-character"][data-character="er"]').click();
  await page.locator(action('change-confirm')).click();
  await page.waitForFunction(() => document.querySelector('#writing-board')?.dataset.character === 'er');
  await waitStrokes(0);
  assert.equal(await inkPixels(), 0);
  assert.equal(await page.locator(action('finish')).isEnabled(), false);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  let box = await bounds();
  const touch = (x, y) => ({ x: box.x + box.width * x, y: box.y + box.height * y, id: 1, radiusX: 5, radiusY: 5, force: .6 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch(.25, .42)] });
  for (let step = 1; step <= 16; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [touch(.25 + step * .03, .42)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitStrokes(1);
  assert.ok(await inkPixels() > 100, 'A trusted touchscreen gesture must draw');
  await page.locator(action('undo')).click();
  await waitStrokes(0);
  assert.equal(await page.locator(action('finish')).isEnabled(), false);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  box = await bounds();
  const pen = (type, x, y, pressed) => cdp.send('Input.dispatchMouseEvent', {
    type, x: box.x + box.width * x, y: box.y + box.height * y,
    button: pressed ? 'left' : 'none', buttons: pressed ? 1 : 0,
    pointerType: 'pen', force: pressed ? .65 : 0, ...(type === 'mousePressed' || type === 'mouseReleased' ? { clickCount: 1 } : {}),
  });
  await pen('mouseMoved', .25, .65, false);
  await pen('mousePressed', .25, .65, true);
  for (let step = 1; step <= 16; step++) await pen('mouseMoved', .25 + step * .03, .65, true);
  // A release identifies its left button while reporting no held buttons.
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x + box.width * .73, y: box.y + box.height * .65,
    button: 'left', buttons: 0, pointerType: 'pen', force: 0, clickCount: 1 });
  await waitStrokes(1);
  assert.ok(await inkPixels() > 100, 'A trusted pen gesture must draw');
  await page.locator(action('clear')).click();
  await waitStrokes(0);
  assert.equal(await inkPixels(), 0);
  assert.equal(await page.locator(action('finish')).isEnabled(), false);

  // Character selection without current ink must stay quick and not ask for
  // destructive confirmation when nothing would be lost.
  for (const id of characterIds) {
    await page.locator(`[data-action="writing-character"][data-character="${id}"]`).click();
    assert.equal((await boardState()).character, id);
    assert.equal(await page.locator(action('change-confirm')).count(), 0);
  }
  await mouseStroke(.55);
  await waitStrokes(1);
  await page.locator(action('finish')).click();
  await page.waitForSelector('#writing-feedback', { state: 'visible' });
  await page.waitForFunction(() => window.__writingPlayLog.some(item => item.src.endsWith('/voices/yunxi/writing-finish.mp3')));
  assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), originalSave, 'Writing must preserve existing progress, stars and settings');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: path.join(output, 'writing-complete.png') });
  await page.locator(action('again')).click();
  await waitStrokes(0);
  assert.equal(await page.locator(action('finish')).isEnabled(), false);
  await page.locator(action('demo')).click();
  await page.locator('[data-action="home"]').first().click();
  await page.waitForSelector('.world-card');
  assert.ok(await page.evaluate(() => window.__writingAudios.every(audio => audio.paused)), 'Leaving writing must stop its narration');
  await page.locator('[data-action="writing"]').click();
  await page.waitForSelector('#writing-canvas');
  if (await page.locator(action('clear')).isEnabled()) await page.locator(action('clear')).click();
  await mouseStroke(.48);
  await waitStrokes(1);
  assert.ok(await inkPixels() > 100, 'A fresh board must still accept input after leaving during a demo');
  assert.deepEqual(pageErrors, [], 'No browser errors may be ignored');
  const result = {
    ok: true, packaged, output, characters: characterIds,
    mouseDraws: true, touchDraws: true, penDraws: true, clicksDoNotComplete: true,
    undoAndClear: true, resizePreservesInk: true, narrowLayout: true,
    demoDoesNotComplete: true, characterChangeConfirmation: true,
    selectedVoiceFeedback: 'yunxi', originalSaveUnchanged: true, leaveAndReturn: true,
    playLog: await page.evaluate(() => window.__writingPlayLog),
  };
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ok: true, output, packaged, mouse: true, touch: true, pen: true, voice: 'yunxi' }));
} catch (error) {
  let state;
  if (page && !page.isClosed()) {
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    state = await page.evaluate(() => ({
      url: location.href,
      board: document.querySelector('#writing-board')?.dataset,
      playLog: window.__writingPlayLog,
    })).catch(() => undefined);
  }
  await fs.writeFile(path.join(output, 'failure.json'), JSON.stringify({ error: error.stack, pageErrors, logs, state }, null, 2));
  throw error;
} finally {
  if (desktop) await desktop.close().catch(() => {});
  await Promise.allSettled(pendingLogs);
}
