import { test, expect } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { WORLDS, createInitialState, completeMission } from '../dist/curriculum.js';

const key = 'little-chinese-adventure-v1';
const errors = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.world-card')).toHaveCount(4);
  if (await page.locator('[data-action="sound"]').getAttribute('aria-pressed') === 'true') await page.locator('[data-action="sound"]').click();
});
test.afterEach(async () => { expect(errors).toEqual([]); });

async function continueStory(page, answerIndex = 0) {
  await expect(page.locator('#story-heading')).toBeVisible();
  await page.locator('[data-action="story-choice"]').nth(answerIndex).click();
  await expect(page.locator('.story-reply')).toBeVisible();
  await expect(page.locator('[data-action="begin-task"]')).toBeEnabled();
  await page.locator('[data-action="begin-task"]').click();
  await expect(page.locator('#task-heading')).toBeVisible();
}

async function placeChoice(page, id) {
  await page.locator(`[data-choice="${id}"]`).click();
  if (await page.locator('.hands-on-board').count()) await page.locator('[data-drop-target].next-zone').click();
}

test('desktop layout, bundled narration, and the complete 24-mission journey', async ({ page }) => {
  await mkdir('qa-output', { recursive: true });
  await page.screenshot({ path: 'qa-output/home-desktop.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('[data-action="start"]').click();
  await page.screenshot({ path: 'qa-output/story-desktop.png', fullPage: true });
  for (let wi = 0; wi < WORLDS.length; wi++) {
    const world = WORLDS[wi];
    if (wi > 0) {
      await page.locator(`[data-action="world"][data-world="${world.id}"]`).click();
      await page.locator(`[data-action="mission"][data-mission="${world.missions[0].id}"]`).click();
    }
    for (const [mi, mission] of world.missions.entries()) {
      await continueStory(page, mi % 2);
      await expect(page.locator('#task-heading')).toHaveText(mission.prompt);
      if (mission.type === 'choose' || mission.type === 'read') {
        if (mission.id === 'dino-1') {
          const wrong = mission.choices.find(c => c.id !== mission.answer);
          await placeChoice(page, wrong.id);
          expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).profiles[0].completed, key)).toEqual({});
          await expect(page.locator('#task-instruction')).toContainText('没关系');
          await placeChoice(page, wrong.id);
          await expect(page.locator(`[data-choice="${mission.answer}"]`)).toHaveClass(/hint/);
        }
        await placeChoice(page, mission.answer);
      } else if (mission.type === 'build') {
        if (mission.id === 'blocks-3') {
          await placeChoice(page, mission.target[0]);
          await page.locator('[data-action="undo"]').click();
          await expect(page.locator('.build-counter')).toHaveText('已经搭好 0 / 3 步');
        }
        for (const id of mission.target) await placeChoice(page, id);
      } else {
        if (mission.type === 'speak') await expect(page.locator('.speak-note')).toContainText('不做自动语音评分');
        await page.locator('[data-action="confirm"][data-mode="helped"]').click();
      }
      await expect(page.locator('.completion-card')).toBeVisible();
      const completed = await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key);
      expect(completed).toBe(wi * 6 + mi + 1);
      if (mission.id === 'dino-1') await page.screenshot({ path: 'qa-output/first-discovery.png', fullPage: true });
      await page.locator('[data-action="next"]').click();
    }
  }
  await expect(page.locator('.final-page')).toBeVisible();
  await expect(page.locator('.badge-card')).toHaveCount(4);
  await page.screenshot({ path: 'qa-output/ending-desktop.png', fullPage: true });
  await page.reload();
  await expect(page.locator('.collection-pill')).toContainText('24 / 24');
  await page.locator('[data-action="profiles"]').click();
  await page.locator('[data-profile="child-2"]').click();
  await expect(page.locator('.collection-pill')).toContainText('0 / 24');
  await page.locator('[data-action="start"]').click();
  await continueStory(page);
  await placeChoice(page, 'water');
  await expect(page.locator('.completion-card')).toBeVisible();
  const profiles = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).profiles, key);
  expect(Object.keys(profiles[0].completed)).toHaveLength(24);
  expect(Object.keys(profiles[1].completed)).toHaveLength(1);
});

async function openParents(page) {
  await page.locator('[data-action="parents"]').click();
  if (await page.locator('#gate-form').count()) {
    await page.locator('#gate-answer').fill('13');
    await page.locator('#gate-form button[type="submit"]').click();
  }
  await expect(page.locator('#settings-form')).toBeVisible();
}

test('parent controls, import/export confirmation, safe names, and isolated reset', async ({ page }) => {
  await openParents(page);
  await page.locator('#name-child-1').fill('<img src=x>');
  await page.locator('#name-child-2').fill('小机器人');
  await page.locator('#rate').selectOption('0.7');
  await page.locator('#settings-form button[type="submit"]').click();
  await expect(page.locator('.profile-name')).toHaveText('<img src=x>');
  await expect(page.locator('img')).toHaveCount(0);
  let backup = completeMission(createInitialState(), 'child-1', 'dino-1', 'helped');
  backup = completeMission(backup, 'child-2', 'farm-1', 'independent');
  await openParents(page);
  await page.locator('#import-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":999}') });
  await expect(page.locator('#toast')).toContainText('不是有效');
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).profiles[0].name, key)).toBe('<img src=x>');
  await page.locator('#import-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByRole('heading', { name: '用备份替换本机进度？' })).toBeVisible();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).profiles[0].name, key)).toBe('<img src=x>');
  await page.locator('[data-action="import-confirm"]').click();
  await expect(page.locator('.collection-pill')).toContainText('1 / 24');
  await openParents(page);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('[data-action="export"]').click();
  const download = await downloadPromise;
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(exported).toEqual(backup);
  await page.locator('[data-action="reset-prompt"]').click();
  await expect(page.getByRole('heading', { name: '重新开始这位孩子的冒险？' })).toBeVisible();
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(1);
  await page.locator('[data-action="reset-confirm"]').click();
  const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  expect(saved.profiles[0].completed).toEqual({});
  expect(Object.keys(saved.profiles[1].completed)).toEqual(['farm-1']);
});

test('phone layout, modal focus, and interrupting a pending completion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'qa-output/home-phone.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('[data-action="profiles"]').click();
  await expect(page.locator('.app-shell')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await expect(page.locator('.app-shell')).not.toHaveAttribute('inert', '');
  await page.locator('[data-action="start"]').click();
  await page.screenshot({ path: 'qa-output/story-phone.png', fullPage: true });
  await continueStory(page);
  await page.screenshot({ path: 'qa-output/mission-phone.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const boxes = await page.locator('[data-choice]').evaluateAll(els => els.map(el => ({ width: el.clientWidth, height: el.clientHeight })));
  expect(boxes.every(box => box.width >= 44 && box.height >= 44)).toBe(true);
  const speakers = await page.locator('.choice-audio').evaluateAll(els => els.map(el => ({ width: el.clientWidth, height: el.clientHeight })));
  expect(speakers.every(box => box.width >= 42 && box.height >= 42)).toBe(true);
  await placeChoice(page, 'water');
  await page.locator('[data-action="mission-back"]').click();
  await page.waitForTimeout(700);
  await expect(page.locator('.completion-card')).toHaveCount(0);
  const value = await page.evaluate(k => localStorage.getItem(k), key);
  expect(value ? Object.keys(JSON.parse(value).profiles[0].completed).length : 0).toBe(0);
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('review replays completed tasks without duplicate stars', async ({ page }) => {
  const state = completeMission(createInitialState(), 'child-1', 'dino-1', 'helped');
  state.settings.sound = false;
  await page.evaluate(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key, state });
  await page.reload();
  await page.locator('[data-action="review"]').click();
  await page.locator('[data-action="start-review"]').click();
  await continueStory(page);
  await expect(page.locator('.review-queue-label')).toHaveText('温习 1 / 1');
  await placeChoice(page, 'water');
  await expect(page.locator('.completion-card')).toBeVisible();
  await page.locator('[data-action="next"]').click();
  await expect(page.locator('.collection-pill')).toContainText('1 / 24');
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(1);
});

test('two tabs keep both children’s progress and respect an explicit reset', async ({ page, context }) => {
  const second = await context.newPage();
  await second.goto('/');
  await page.locator('[data-action="start"]').click();
  await continueStory(page);
  await placeChoice(page, 'water');
  await expect(page.locator('.completion-card')).toBeVisible();
  await expect(second.locator('.collection-pill')).toContainText('1 / 24');
  await second.locator('[data-action="sound"]').click();
  await second.locator('[data-action="sound"]').click();
  expect(await second.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(1);
  await second.locator('[data-action="profiles"]').click();
  await second.locator('[data-profile="child-2"]').click();
  await second.locator('[data-action="start"]').click();
  await continueStory(second);
  await placeChoice(second, 'water');
  await expect(second.locator('.completion-card')).toBeVisible();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).activeProfile, key)).toBe('child-2');
  await page.locator('[data-action="home"]').last().click();
  await expect(page.locator('.profile-name')).toHaveText('小探险家');
  await openParents(page);
  await page.locator('[data-action="reset-prompt"]').click();
  await page.locator('[data-action="reset-confirm"]').click();
  const saved = await second.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  expect(Object.keys(saved.profiles[0].completed)).toHaveLength(0);
  expect(Object.keys(saved.profiles[1].completed)).toHaveLength(1);
  await second.locator('[data-action="home"]').last().click();
  await second.locator('[data-action="sound"]').click();
  expect(await second.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await second.close();
});

async function fastAudio(page, hold = '') {
  await page.evaluate(hold => {
    window.__audioEvents = []; window.__audioInstances = []; window.__audioMaximum = 0;
    window.__holdAudio = hold;
    window.Audio = class extends EventTarget {
      constructor(src) { super(); this.src = String(src); this.paused = true; window.__audioInstances.push(this); }
      play() {
        this.paused = false;
        const id = this.src.split('/').at(-1);
        window.__audioEvents.push({ type: 'start', id });
        window.__audioMaximum = Math.max(window.__audioMaximum, window.__audioInstances.filter(a => !a.paused).length);
        if (!window.__holdAudio || !this.src.includes(window.__holdAudio)) this.timer = setTimeout(() => this.end(), 35);
        return Promise.resolve();
      }
      pause() { this.paused = true; clearTimeout(this.timer); }
      end() { this.paused = true; clearTimeout(this.timer); window.__audioEvents.push({ type: 'ended', id: this.src.split('/').at(-1) }); this.dispatchEvent(new Event('ended')); }
    };
  }, hold);
}

test('stories branch positively and selections are narrated before feedback, one clip at a time', async ({ page }) => {
  await fastAudio(page);
  await page.locator('[data-action="sound"]').click();
  await page.locator('[data-action="start"]').click();
  await expect(page.locator('#story-heading')).toHaveText('草地上的新朋友');
  await page.locator('[data-answer="wave"]').click();
  await expect(page.locator('[data-action="begin-task"]')).toBeEnabled();
  await expect(page.locator('.story-reply')).toContainText('挥挥小手');
  await page.locator('[data-answer="hello"]').click();
  await expect(page.locator('[data-action="begin-task"]')).toBeEnabled();
  await expect(page.locator('.story-reply')).toContainText('你好呀');
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await page.evaluate(() => window.__audioEvents = []);
  await page.locator('[data-action="begin-task"]').click();
  await expect.poll(() => page.evaluate(() => window.__audioEvents.some(e => e.type === 'ended' && e.id === 'options-end.mp3'))).toBe(true);
  expect(await page.evaluate(() => window.__audioEvents.filter(e => e.type === 'start').map(e => e.id))).toEqual(['dino-1.mp3', 'options-intro.mp3', 'dino-1-choice-apple.mp3', 'dino-1-choice-water.mp3', 'dino-1-choice-house.mp3', 'dino-1-choice-leaf.mp3', 'options-end.mp3']);
  await page.evaluate(() => window.__audioEvents = []);
  await page.locator('[data-action="option-audio"][data-option="apple"]').click();
  await expect.poll(() => page.evaluate(() => window.__audioEvents.some(e => e.type === 'ended'))).toBe(true);
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await page.evaluate(() => window.__audioEvents = []);
  await placeChoice(page, 'apple');
  await expect(page.locator('[data-choice="water"]')).toBeEnabled();
  expect((await page.evaluate(() => window.__audioEvents.filter(e => e.type === 'start').map(e => e.id))).slice(-2)).toEqual(['dino-1-choice-apple.mp3', 'retry.mp3']);
  await page.evaluate(() => window.__audioEvents = []);
  await placeChoice(page, 'water');
  await expect(page.locator('.completion-card')).toBeVisible();
  expect((await page.evaluate(() => window.__audioEvents.filter(e => e.type === 'start').map(e => e.id))).slice(0, 3)).toEqual(['dino-1-choice-water.mp3', 'dino-1-choice-water.mp3', 'dino-1-hands-on-success.mp3']);
  await expect(page.locator('.companion-reaction')).toContainText('豆豆想对你说');
  expect(await page.evaluate(() => window.__audioMaximum)).toBe(1);
});

test('navigation, mute and page suspension cancel pending narration without awarding the old task', async ({ page }) => {
  await fastAudio(page, 'dino-1-choice-water.mp3');
  await page.locator('[data-action="sound"]').click();
  await page.locator('[data-action="start"]').click();
  await continueStory(page);
  await placeChoice(page, 'water');
  await expect(page.locator('[data-choice="apple"]')).toBeDisabled();
  await page.locator('[data-action="mission-back"]').click();
  await page.evaluate(() => window.__audioInstances.forEach(audio => audio.end()));
  await page.waitForTimeout(350);
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await page.locator('[data-mission="dino-1"]').click();
  await continueStory(page);
  await placeChoice(page, 'water');
  await page.locator('[data-action="sound"]').click();
  await expect(page.locator('[data-choice="water"]')).toBeEnabled();
  await page.waitForTimeout(350);
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await placeChoice(page, 'water');
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await page.waitForTimeout(350);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.locator('[data-choice="water"]')).toBeEnabled();
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
});

test('the browser can load and decode a real bundled Mandarin MP3', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const response = await fetch('./audio/dino-1-choice-water.mp3');
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    const result = { status: response.status, duration: decoded.duration, channels: decoded.numberOfChannels, length: decoded.length };
    await context.close(); return result;
  });
  expect(result.status).toBe(200); expect(result.duration).toBeGreaterThan(.1); expect(result.channels).toBe(1); expect(result.length).toBeGreaterThan(1000);
});

async function dragChoice(page, id, targetId, outside = null) {
  const source = page.locator(`[data-drag-choice="${id}"]`);
  await source.scrollIntoViewIfNeeded();
  const from = await source.boundingBox();
  const to = targetId ? await page.locator(`[data-drop-target="${targetId}"]`).boundingBox() : null;
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const end = outside || { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  await page.mouse.move(start.x, start.y); await page.mouse.down();
  await page.mouse.move(start.x - 15, start.y - 12);
  await expect(page.locator('.drag-ghost')).toBeVisible();
  await page.mouse.move(end.x, end.y, { steps: 9 });
  if (targetId) await expect(page.locator(`[data-drop-target="${targetId}"]`)).toHaveClass(/drag-over/);
  await page.mouse.up();
  await expect(page.locator('.drag-ghost')).toHaveCount(0);
}

test('mouse feeding is a real drop with no outside penalty and a voiced character payoff', async ({ page }) => {
  await fastAudio(page);
  await page.locator('[data-action="start"]').click(); await continueStory(page);
  await page.screenshot({ path: 'qa-output/feeding-desktop.png', fullPage: true });
  await dragChoice(page, 'water', null, { x: 24, y: 120 });
  await expect(page.locator('#task-instruction')).toContainText('还没有放进去');
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await page.locator('[data-action="sound"]').click();
  await page.evaluate(() => window.__audioEvents = []);
  await dragChoice(page, 'water', 'mouth');
  await expect(page.locator('.feeding-actor')).toHaveClass(/is-eating/);
  await expect(page.locator('.completion-card')).toBeVisible();
  const record = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).profiles[0].completed['dino-1'], key);
  expect(record.mode).toBe('independent');
  const starts = await page.evaluate(() => window.__audioEvents.filter(e => e.type === 'start').map(e => e.id));
  expect(starts).toContain('dino-1-hands-on-success.mp3');
  expect(starts.filter(id => id === 'dino-1-hands-on-success.mp3')).toHaveLength(1);
  expect(await page.evaluate(() => window.__audioMaximum)).toBe(1);
});

test('three dropped pieces form a house, wrong positions do not place pieces, and undo works', async ({ page }) => {
  await page.locator('[data-world="blocks"]').click();
  await page.locator('[data-mission="blocks-3"]').click(); await continueStory(page);
  await expect(page.locator('.construction-house')).toBeVisible();
  await dragChoice(page, 'yellow-block', 'step-3');
  await expect(page.locator('.build-counter')).toHaveText('已经搭好 0 / 3 步');
  await expect(page.locator('[data-drop-target="step-1"]')).toHaveClass(/drop-hint/);
  await dragChoice(page, 'red-block', 'step-1');
  await expect(page.locator('.build-counter')).toHaveText('已经搭好 1 / 3 步');
  await page.locator('[data-action="undo"]').click();
  await expect(page.locator('.build-counter')).toHaveText('已经搭好 0 / 3 步');
  await dragChoice(page, 'red-block', 'step-1');
  await dragChoice(page, 'blue-block', 'step-2');
  await page.screenshot({ path: 'qa-output/house-in-progress.png', fullPage: true });
  await dragChoice(page, 'yellow-block', 'step-3');
  await expect(page.locator('.construction-house')).toHaveClass(/activity-ready/);
  await expect(page.locator('.construction-piece.solid')).toHaveCount(3);
  await page.screenshot({ path: 'qa-output/house-built.png', fullPage: true });
  await expect(page.locator('.completion-card')).toBeVisible();
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed), key)).toEqual(['blocks-3']);
});

test('phone touch dragging and keyboard placement both finish the same activity', async ({ browser, page }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    const touchPage = await context.newPage(); touchPage.on('pageerror', error => errors.push(error.message));
    await touchPage.goto('/'); await touchPage.locator('[data-action="sound"]').click();
    await touchPage.locator('[data-action="start"]').click(); await continueStory(touchPage);
    await touchPage.screenshot({ path: 'qa-output/feeding-phone.png', fullPage: true });
    const source = touchPage.locator('[data-drag-choice="water"]');
    await source.scrollIntoViewIfNeeded();
    const from = await source.boundingBox(), to = await touchPage.locator('[data-drop-target="mouth"]').boundingBox();
    const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
    const end = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
    expect(end.y).toBeGreaterThan(0); expect(end.y).toBeLessThan(844);
    const cdp = await context.newCDPSession(touchPage);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, radiusX: 8, radiusY: 8, force: 1, id: 1 }] });
    for (let step = 1; step <= 8; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + (end.x - start.x) * step / 8, y: start.y + (end.y - start.y) * step / 8, radiusX: 8, radiusY: 8, force: 1, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(touchPage.locator('.completion-card')).toBeVisible();
    await expect(touchPage.locator('.drag-ghost')).toHaveCount(0);
    expect(await touchPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await context.close(); }
  await page.locator('[data-action="start"]').click(); await continueStory(page);
  await page.locator('[data-drag-choice="water"]').focus(); await page.keyboard.press('Enter');
  await page.locator('[data-drop-target="mouth"]').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.completion-card')).toBeVisible();
});

test('cancelling a pointer gesture or opening parent settings cannot finish an activity', async ({ page }) => {
  await page.locator('[data-action="start"]').click(); await continueStory(page);
  const box = await page.locator('[data-drag-choice="water"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x - 20, box.y - 20);
  await expect(page.locator('.drag-ghost')).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true })));
  await page.mouse.up();
  await expect(page.locator('.drag-ghost')).toHaveCount(0);
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await placeChoice(page, 'water');
  await page.locator('[data-action="parents"]').click();
  await page.locator('[data-action="close-modal"]').click();
  await page.waitForTimeout(750);
  await expect(page.locator('[data-drop-target="mouth"]')).toBeEnabled();
  expect(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k)).profiles[0].completed).length, key)).toBe(0);
  await placeChoice(page, 'water');
  await expect(page.locator('.completion-card')).toBeVisible();
});
