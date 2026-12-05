import { _electron } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '.cache', 'desktop-window-qa', Date.now().toString());
await fs.mkdir(output, { recursive: true });
const env = { ...process.env, CHINESE_GAME_TEST_DATA: path.join(output, 'profile') };
for (const key of Object.keys(env)) if (['electron_run_as_node', 'node_options', 'node_path'].includes(key.toLowerCase())) delete env[key];
const desktop = await _electron.launch({ executablePath: path.join(root, 'desktop-release', 'win-unpacked', 'LittleChineseAdventurers.exe'), args: ['--desktop-qa'], env, timeout: 45000 });
try {
  const page = await desktop.firstWindow();
  await page.waitForSelector('.world-card');
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible())) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const windowInfo = await desktop.evaluate(({ app, BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    return { packaged: app.isPackaged, visible: window.isVisible(), title: window.getTitle(), url: window.webContents.getURL(), preferences: window.webContents.getLastWebPreferences() };
  });
  assert.equal(windowInfo.packaged, true); assert.equal(windowInfo.visible, true); assert.equal(windowInfo.url, 'app://game/');
  assert.equal(windowInfo.preferences.sandbox, true); assert.equal(windowInfo.preferences.nodeIntegration, false);
  await page.screenshot({ path: path.join(output, 'desktop-window.png') });
  await page.locator('[data-action="sound"]').click();
  await page.locator('[data-action="start"]').click();
  await page.locator('[data-action="story-choice"]').first().click();
  await page.waitForFunction(() => !document.querySelector('[data-action="begin-task"]').disabled);
  await page.locator('[data-action="begin-task"]').click();
  const source = await page.locator('[data-drag-choice="water"]').boundingBox();
  const target = await page.locator('[data-drop-target="mouth"]').boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2); await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 }); await page.mouse.up();
  await page.waitForSelector('.completion-card');
  await page.screenshot({ path: path.join(output, 'desktop-feeding.png') });
  await fs.writeFile(path.join(output, 'window.json'), JSON.stringify({ ok: true, ...windowInfo, dragFeeding: true }, null, 2));
  console.log(JSON.stringify({ ok: true, output, independentWindow: true, dragFeeding: true }));
} finally { await desktop.close(); }
