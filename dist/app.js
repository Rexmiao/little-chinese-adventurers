import { WORLDS, createInitialState, completeMission, getProgress, getRecommendedMission, validateSave, normalizeSave, findMission } from './curriculum.js?v=hands-on-3';
import { art, scene } from './art.js';
import { mergeConcurrentState } from './storage.js';
import { STORY_ARCS, getStory } from './stories.js?v=hands-on-3';
import { getAudioClips } from './audio-catalog.js?v=hands-on-3';
import { Narrator } from './audio-player.js';
import { getActivity } from './activities.js';
import { createDragController } from './drag-controller.js';
import { constructionPiece } from './construction-art.js';
import { VOICE_OPTIONS, normalizeVoice } from './voices.js';
import { WRITING_CHARACTERS, createWritingBoard } from './handwriting.js';

const STORAGE_KEY = 'little-chinese-adventure-v1';
const app = document.querySelector('#app');
const toastElement = document.querySelector('#toast');
const worldColors = { dino: '#e6f4eb', blocks: '#fff0da', farm: '#eff4dd', space: '#eeebfa' };
const companions = { dino: 'dino', blocks: 'robot', farm: 'rabbit', space: 'robot' };
const typeLabels = { choose: '听一听 · 找一找', build: '听一听 · 动手搭', speak: '和家人 · 说一说', read: '听字音 · 找汉字', act: '离开屏幕 · 玩一玩' };
const iconPaths = {
  star: '<path d="m12 2.8 2.8 5.7 6.3.9-4.5 4.4 1.1 6.3-5.7-3-5.7 3 1.1-6.3L3 9.4l6.3-.9Z"/>',
  sound: '<path d="M11 4 6 8H3v8h3l5 4Z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 4 6 8H3v8h3l5 4Z"/><path d="m16 9 6 6m0-6-6 6"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  heart: '<path d="M20 5c-3-3-7-1-8 2C10 1 2 3 2 9c0 5 10 12 10 12s10-7 10-12c0-2-1-3-2-4Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="m14 5-7 7 7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  play: '<path d="m9 5 10 7-10 7Z"/>',
  sparkle: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5ZM20 2v4m-2-2h4"/>',
  leaf: '<path d="M20 3C7 1 1 10 5 17c7 7 17-1 15-14ZM5 19l10-10"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 14 6M4 12a8 8 0 0 0 14 6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/>',
  print: '<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6Z"/>',
  pencil: '<path d="m16 3 5 5L9 20l-6 1 1-6ZM14 5l5 5"/>',
  flag: '<path d="M5 22V3m0 1c5-5 9 5 15 0v11c-6 5-10-5-15 0"/>',
  undo: '<path d="m9 4-6 6 6 6M4 10h9a7 7 0 0 1 7 7v3"/>',
};
const icon = (name, classes = '') => `<svg class="icon ${classes}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.star}</svg>`;
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let storageWarning = '';
let state = loadState();
let lastSavedState = structuredClone(state);
let lastStoredRaw = null;
try { lastStoredRaw = localStorage.getItem(STORAGE_KEY); } catch { /* In-memory play still works. */ }
let ui = { screen: 'home', worldId: null, missionId: null, built: [], attempts: 0, locked: false, modal: null, reviewQueue: null, reviewIndex: 0, storyAnswer: null, storyReply: null, feedback: '', characterReply: '' };
let pendingTimer, toastTimer, sessionToken = 0, focusReturn, playingClip = null;
let previewVoice = null, previewToken = 0;
let parentUnlocked = false;
let audioContext;
let dragController = null;
let writingBoard = null, writingDemoToken = 0, writingDemoAnimations = [];
let writing = { characterId: 'yi', strokes: [], complete: false, pendingCharacter: null };
const audioClips = new Map(getAudioClips().map(clip => [clip.id, clip]));
const narrator = new Narrator({
  enabled: () => state.settings.sound,
  rate: () => state.settings.rate,
  voice: () => state.settings.voice,
  onClip: clip => { playingClip = clip; updateNarrationUi(); },
  onUnavailable: reason => toast(reason === 'blocked' ? '点一下小喇叭，就能听到故事和选项。' : reason === 'voice-fallback' ? '这段配音暂时没能播放，已使用设备的备用中文声音。' : '这段声音暂时没能播放，家长可以陪着读一读。'),
});

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (validateSave(parsed)) return normalizeSave(parsed);
      storageWarning = '原来的存档暂时无法读取。已开启临时新冒险，原存档保留在本机，尚未覆盖。';
    }
  } catch { storageWarning = '浏览器暂时不能保存进度。游戏可以继续，离开前请在家长页面导出备份。'; }
  return createInitialState();
}
function persist({ replace = false, clearProfile = null } = {}) {
  try {
    const latestRaw = localStorage.getItem(STORAGE_KEY);
    if (!replace && latestRaw && latestRaw !== lastStoredRaw) {
      let latest; try { latest = JSON.parse(latestRaw); } catch { /* Preserve the known valid state. */ }
      if (validateSave(latest)) state = mergeConcurrentState(lastSavedState, state, latest);
    }
    if (clearProfile) state = { ...state, profiles: state.profiles.map(p => p.id === clearProfile ? { ...p, completed: {} } : p) };
    const raw = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, raw); lastStoredRaw = raw; lastSavedState = structuredClone(state); storageWarning = '';
  }
  catch { storageWarning = '进度暂时只保存在当前页面。请到家长页面导出备份，避免关闭后丢失。'; toast(storageWarning); }
}
function profile() { return state.profiles.find(item => item.id === state.activeProfile); }
function progress() { return getProgress(state, state.activeProfile); }
function worldFor(id) { return WORLDS.find(world => world.missions.some(mission => mission.id === id)); }
function currentMission() { return findMission(ui.missionId); }
function avatar(p) { return `<span class="avatar ${p.id === 'child-2' ? 'two' : ''}" aria-hidden="true">${p.id === 'child-2' ? '✿' : '✦'}</span>`; }
function toast(message) {
  clearTimeout(toastTimer); toastElement.textContent = message; toastElement.classList.add('visible');
  toastTimer = setTimeout(() => toastElement.classList.remove('visible'), 3500);
}
function announce(message) { document.querySelector('#announcer').textContent = message; }
function stopAudio() { previewToken++; previewVoice = null; narrator.cancel(); }
function clip(id, extra = {}) { return { ...(audioClips.get(id) || { id, text: '' }), ...extra }; }
function narrate(clips, force = false) { return narrator.play(clips, { force }); }
function speak(text, key, force = false) { return narrate([{ ...clip(key), text }], force); }
function updateNarrationUi() {
  document.querySelectorAll('[data-action="voice-preview"]').forEach(button => {
    const active = Boolean(playingClip && previewVoice === button.dataset.voice);
    button.classList.toggle('is-playing', active); button.setAttribute('aria-pressed', String(active));
  });
  const previewStatus = document.querySelector('#voice-preview-status');
  if (previewStatus) previewStatus.textContent = playingClip && previewVoice ? `正在试听：${VOICE_OPTIONS.find(option => option.id === previewVoice).name}` : '试听不会更改设置。选好声音后，点击“保存设置”。';
  document.querySelectorAll('.choice-tile,.story-answer').forEach(el => el.classList.toggle('is-speaking', Boolean(playingClip?.choiceId && (el.dataset.option === playingClip.choiceId || el.dataset.answer === playingClip.choiceId))));
  document.querySelectorAll('.listen-button').forEach(el => el.classList.toggle('playing', Boolean(playingClip)));
  document.querySelectorAll('.companion-button').forEach(el => el.classList.toggle('is-talking', Boolean(playingClip && ['dino', 'robot', 'rabbit'].includes(playingClip.role))));
  const status = document.querySelector('#narration-status');
  if (status) status.textContent = playingClip ? playingClip.kind === 'choice' ? `听一听：${playingClip.text}` : playingClip.kind === 'story' ? '故事正在轻轻说给你听……' : '小伙伴正在说话……' : state.settings.sound ? '点小喇叭，可以再听一遍。' : '自动声音已关闭，点小喇叭仍可试听。';
}
function missionIntro(force = false) {
  const mission = currentMission();
  const clips = [clip(mission.id)];
  if (['choose', 'read', 'build'].includes(mission.type)) clips.push(clip('options-intro'), ...mission.choices.map(choice => clip(`${mission.id}-choice-${choice.id}`, { kind: 'choice', choiceId: choice.id })), clip('options-end'));
  return narrate(clips, force);
}
function chime() {
  if (!state.settings.sound) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    [659, 784, 988].forEach((frequency, i) => {
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      const t = audioContext.currentTime + i * .11;
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(.055, t + .015); gain.gain.exponentialRampToValueAtTime(.001, t + .25);
      oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(t); oscillator.stop(t + .27);
    });
  } catch { /* Audio feedback is optional. */ }
}
function resetSession() { clearTimeout(pendingTimer); sessionToken++; stopAudio(); dragController?.cancel(); disposeWritingBoard(); writing = { characterId: 'yi', strokes: [], complete: false, pendingCharacter: null }; ui.built = []; ui.pendingBuild = null; ui.pendingFeed = null; ui.handFed = null; ui.handSelected = null; ui.dropHint = null; ui.awaitingAward = false; ui.selectedChoice = null; ui.selectionState = ''; ui.hintChoice = null; ui.attempts = 0; ui.locked = false; ui.storyAnswer = null; ui.storyReply = null; ui.feedback = ''; ui.characterReply = ''; }
function cancelUnawardedActivity() {
  if (ui.awaitingAward && ui.screen === 'mission') {
    const mission = currentMission();
    if (getActivity(mission.id)?.kind === 'feed') ui.handFed = null;
    if (mission.type === 'build' && ui.built.length === mission.target.length) ui.built.pop();
  }
  ui.awaitingAward = false; ui.pendingBuild = null; ui.pendingFeed = null; ui.handSelected = null; ui.selectionState = '';
}
function goHome() { resetSession(); ui.screen = 'home'; ui.modal = null; ui.reviewQueue = null; render(); window.scrollTo(0, 0); }
function goWorld(id) { resetSession(); ui.screen = 'world'; ui.worldId = id; ui.modal = null; ui.reviewQueue = null; render(); window.scrollTo(0, 0); }
function openMission(id, { review = false } = {}) {
  if (!findMission(id)) return;
  resetSession(); if (!review) ui.reviewQueue = null;
  ui.screen = 'story'; ui.missionId = id; ui.worldId = worldFor(id).id; ui.modal = null;
  render(); window.scrollTo(0, 0); playStory();
}
function playStory(force = false) {
  const mission = currentMission(), story = getStory(mission.id);
  return narrate([clip(`${mission.id}-story`, { kind: 'story' }), clip(`${mission.id}-invite`), ...story.interaction.answers.map(answer => clip(`${mission.id}-story-${answer.id}`, { kind: 'choice', choiceId: answer.id }))], force);
}
async function chooseStory(id) {
  if (ui.locked || ui.screen !== 'story') return;
  const mission = currentMission(), story = getStory(mission.id), answer = story.interaction.answers.find(a => a.id === id);
  if (!answer) return;
  const token = sessionToken, childId = state.activeProfile;
  ui.locked = true; ui.storyAnswer = id; ui.storyReply = answer.reply; render();
  const result = await narrate([clip(`${mission.id}-story-${id}`, { kind: 'choice', choiceId: id }), clip(`${mission.id}-reply-${id}`)]);
  if (token !== sessionToken || childId !== state.activeProfile || ui.screen !== 'story') return;
  ui.locked = false; render(); announce(answer.reply);
  if (!result.cancelled) document.querySelector('[data-action="begin-task"]')?.focus({ preventScroll: true });
}
function beginTask() {
  if (ui.screen !== 'story' || ui.locked || !ui.storyAnswer) return;
  stopAudio(); ui.screen = 'mission'; render(); window.scrollTo(0, 0); missionIntro();
}
function header() {
  const p = profile();
  return `<header class="topbar"><button class="brand" data-action="home" aria-label="返回冒险地图"><span class="brand-mark">${icon('star')}</span><span><span class="brand-name">小小中文探险家</span><small>PLAY · SPEAK · DISCOVER</small></span></button><div class="header-controls"><button class="profile-button" data-action="profiles" aria-label="切换孩子，当前${esc(p.name)}">${avatar(p)}<span class="profile-name">${esc(p.name)}</span>${icon('down', 'small-chevron')}</button><button class="sound-button" data-action="sound" aria-label="${state.settings.sound ? '关闭声音' : '打开声音'}" aria-pressed="${state.settings.sound}">${icon(state.settings.sound ? 'sound' : 'mute')}</button><button class="parent-button" data-action="parents" aria-label="打开家长页面">${icon('lock')}<span>家长</span></button></div></header>`;
}
function footer() { return `<footer class="footer">${icon('heart')}一起玩，一起说，每个小进步都值得开心。</footer>`; }
function worldCard(world, index) {
  const count = progress().worlds[world.id];
  return `<button class="world-card" data-action="world" data-world="${world.id}" style="--accent:${world.color};--world-bg:${worldColors[world.id]}" aria-label="进入${world.name}，已完成${count.completed}个任务，共${count.total}个"><div class="world-card-image">${scene(world.id)}<span class="world-number">${['听见小愿望', '搭出新发现', '认识好朋友', '装满想象力'][index]}</span>${count.completed === count.total ? `<span class="world-done">${icon('check')}</span>` : ''}</div><div class="world-card-body"><h3>${world.name}</h3><p class="world-subtitle">${world.subtitle}</p><div class="progress-row"><div class="progress-track"><span style="width:${count.completed / count.total * 100}%"></span></div><span>${count.completed} / ${count.total} 个发现</span></div></div></button>`;
}
function renderHome() {
  const p = profile(), prog = progress(), next = getRecommendedMission(state, p.id);
  return `<section class="hero"><div class="hero-copy"><div class="eyebrow"><span class="tiny-star">✦</span>你好，${esc(p.name)}！小伙伴在等你</div><h1>小小的冒险，<br>大大的<em>发现。</em></h1><p class="hero-description">和恐龙搭个家，陪机器人去看星星。<br>把想说的话，一点点说出来。</p><button class="primary-button" data-action="start">${icon(prog.completed === prog.total ? 'flag' : 'play')}${prog.completed === prog.total ? '看看我的探险奖章' : prog.completed ? '继续我的冒险' : '出发去探险'}</button><div class="hero-note">${icon('heart')}家长陪着玩 · 每次一个小任务</div></div><div class="hero-art" aria-hidden="true">${scene('dino')}<span class="floating-dot"></span><div class="hero-sticker">${icon('star')}今天也有新的小发现</div></div></section><section aria-labelledby="worlds-title"><div class="section-heading"><div><h2 id="worlds-title">今天，想去哪里玩？</h2><p>选一个喜欢的世界，和家人一起出发。</p></div><div class="collection-pill">${icon('star')}我的星星 ${prog.stars} / ${prog.total}</div></div><div class="world-grid">${WORLDS.map(worldCard).join('')}</div></section>${writingHomeCard()}<div class="home-bottom"><div class="family-card"><span class="soft-icon">${icon('heart')}</span><div><h3>把冒险，带回生活里</h3><p>${esc(next?.transfer || '今天换你来出题，让家人听你的中文指令。')}</p></div></div><button class="review-card" data-action="review"><span class="soft-icon">${icon('refresh')}</span><div><h3>和老朋友，再玩一次</h3><p>换个时间，重温熟悉的词和小故事。</p></div>${icon('chevron')}</button></div>`;
}
function missionCard(world, mission, i) {
  const done = Object.hasOwn(profile().completed, mission.id);
  return `<button class="mission-card ${done ? 'done' : ''}" data-action="mission" data-mission="${mission.id}" aria-label="${mission.title}，${done ? '已经完成，可以再玩' : '开始任务'}"><span class="mission-card-number">${done ? icon('check') : i + 1}</span><span><strong>${mission.title}</strong><small>${typeLabels[mission.type]}</small></span>${icon('chevron')}</button>`;
}
function renderWorld() {
  const world = WORLDS.find(w => w.id === ui.worldId), count = progress().worlds[world.id];
  return `<button class="back-button" data-action="home">${icon('back')}回到冒险地图</button><section class="world-page-hero" style="--world-bg:${worldColors[world.id]}"><div class="world-page-copy"><div class="eyebrow">${icon('leaf')}已收集 ${count.completed} / ${count.total} 颗星星</div><h1>${world.name}</h1><p>${world.subtitle}<br>每次一个任务，慢慢玩也很好。</p></div><div class="world-page-art" aria-hidden="true">${scene(world.id)}</div></section><div class="mission-grid">${world.missions.map((mission, i) => missionCard(world, mission, i)).join('')}</div><div class="family-card" style="margin-top:23px"><span class="soft-icon">${icon('heart')}</span><div><h3>给一起探险的家长</h3><p>${world.parentTip}</p></div></div>`;
}
function renderStory() {
  const mission = currentMission(), world = worldFor(mission.id), story = getStory(mission.id), arc = STORY_ARCS[world.id];
  const chapter = world.missions.findIndex(m => m.id === mission.id) + 1;
  return `<div class="story-topline"><button class="back-button" data-action="mission-back">${icon('back')}${ui.reviewQueue ? '结束这次温习' : world.name}</button><span>故事第 ${chapter} / 6 章</span><button class="listen-button" data-action="story-listen" ${ui.locked ? 'disabled' : ''}>${icon('sound')}再听故事</button></div><section class="story-page" style="--world-bg:${worldColors[world.id]};--story-accent:${world.color}"><div class="story-picture"><div class="story-landscape" aria-hidden="true">${scene(world.id)}</div><div class="story-book-label">${icon('sparkle')}${arc.title}</div><button class="story-companion companion-button" data-action="friend" aria-label="和${arc.companion}打招呼" ${ui.locked ? 'disabled' : ''}>${art(arc.character)}<span class="tap-character">${icon('heart')}点点${arc.companion}</span></button><div class="story-picture-note">${esc(ui.characterReply || `我是${arc.companion}，很高兴和你一起探险。`)}</div></div><div class="story-copy"><div class="task-type">${icon('leaf')}先听一个小故事</div><h1 id="story-heading">${esc(story.title)}</h1><div class="story-paragraphs">${story.paragraphs.map(text => `<p>${esc(text)}</p>`).join('')}</div><div class="story-interaction"><h2>${esc(story.interaction.prompt)}</h2><p class="story-choice-note">两个想法都很好，选一个你喜欢的。</p><div class="story-answer-grid">${story.interaction.answers.map(answer => `<button class="story-answer ${ui.storyAnswer === answer.id ? 'selected' : ''}" data-action="story-choice" data-answer="${answer.id}" ${ui.locked ? 'disabled' : ''}>${icon(ui.storyAnswer === answer.id ? 'check' : 'sound')}<span>${esc(answer.label)}</span></button>`).join('')}</div>${ui.storyReply ? `<div class="story-reply" role="status"><strong>${arc.companion}回应你</strong><p>${esc(ui.storyReply)}</p></div>` : '<div class="story-reply-placeholder">点一个小想法，听听小伙伴怎么回应。</div>'}</div><button class="primary-button story-begin" data-action="begin-task" ${ui.locked || !ui.storyAnswer ? 'disabled' : ''}>${icon('play')}${ui.locked ? '小伙伴正在回应你' : '一起帮帮小伙伴'}</button><div class="narration-status" id="narration-status" aria-live="polite"></div></div></section>`;
}
function renderChoices(mission) {
  const handsOn = getActivity(mission.id);
  return `<div class="choice-grid ${mission.type === 'read' ? 'read-grid' : ''} ${handsOn ? 'hands-on-inventory' : ''}" aria-label="${handsOn ? '可以拖动的小物件' : '选择一个答案'}">${mission.choices.map(choice => `<div class="choice-tile" data-option="${choice.id}"><button class="choice ${ui.selectedChoice === choice.id ? ui.selectionState : ''} ${ui.hintChoice === choice.id ? 'hint' : ''} ${ui.handSelected === choice.id ? 'picked' : ''}" data-action="${handsOn ? 'hand-pick' : 'choice'}" data-choice="${choice.id}" ${handsOn ? `data-drag-choice="${choice.id}" aria-pressed="${ui.handSelected === choice.id}"` : ''} aria-label="${handsOn ? '拿起' : '选择'}${esc(choice.label)}" ${ui.locked ? 'disabled' : ''}>${mission.type === 'read' ? `<span class="choice-character">${esc(choice.label)}</span>` : `${art(choice.art)}<span>${esc(choice.label)}</span>`}${handsOn ? `<span class="drag-item-note">${icon('sparkle')}拖一拖，或点选</span>` : ''}</button><button class="choice-audio" data-action="option-audio" data-option="${choice.id}" aria-label="听${esc(choice.label)}的读音" ${ui.locked ? 'disabled' : ''}>${icon('sound')}</button></div>`).join('')}</div>${mission.type === 'read' ? '<p class="read-word-note">点小喇叭听听字音，一起认一认。</p>' : ''}`;
}
function renderBuildStage(mission, world) {
  const isStack = ['blocks', 'space'].includes(world.id);
  const pieces = [...ui.built, ...(ui.pendingBuild ? [ui.pendingBuild] : [])];
  return `<div class="build-target" aria-label="搭建顺序">${mission.target.map((id, i) => { const c = mission.choices.find(choice => choice.id === id); return `<div class="build-target-item ${i < ui.built.length ? 'done' : ''}">${art(c.art)}<span>${i + 1}. ${esc(c.label.replace(/积木|零件/, ''))}</span></div>`; }).join('')}</div><div class="build-slot ${isStack ? 'stacked' : ''}" aria-live="polite">${pieces.length ? pieces.map((id, i) => `<div class="build-piece ${i === ui.built.length ? 'pending' : ''}">${art(mission.choices.find(c => c.id === id).art)}</div>`).join('') : '<div class="empty-build">点一点右边的小物件<br>我们一起搭起来</div>'}</div><div class="build-counter">已经搭好 ${ui.built.length} / ${mission.target.length} 步</div>`;
}
function renderHandsOnStage(mission, world, activity) {
  const feed = activity.kind === 'feed';
  const construction = mission.id === 'blocks-3' ? 'house' : mission.id === 'space-3' ? 'rocket' : null;
  const isReady = feed ? Boolean(ui.handFed) : ui.built.length === activity.slots.length;
  const actorArt = `<div class="feeding-actor companion-button ${ui.pendingFeed || ui.handFed ? 'is-eating' : ''}">${art(activity.actor)}</div>`;
  const bite = ui.pendingFeed || ui.handFed;
  const slots = activity.slots.map((slot, index) => {
    const placedId = feed ? bite : ui.built[index] || (index === ui.built.length ? ui.pendingBuild : null);
    const placed = placedId && mission.choices.find(choice => choice.id === placedId);
    const done = feed ? Boolean(ui.handFed) : index < ui.built.length;
    const active = feed || index === ui.built.length;
    const piece = construction ? constructionPiece(construction, index) : placed ? art(placed.art) : '';
    return `<button class="drop-zone ${feed ? 'feed-zone' : 'build-zone'} ${active && !isReady ? 'next-zone' : ''} ${done ? 'placed' : ''} ${placed && !done ? 'placing' : ''} ${ui.dropHint === slot.id ? 'drop-hint' : ''} ${ui.handSelected ? 'armed' : ''}" data-action="hand-drop" data-target="${slot.id}" data-drop-target="${slot.id}" style="left:${slot.x / 6}%;top:${slot.y / 4}%;width:${slot.width / 6}%;height:${slot.height / 4}%" aria-label="${feed ? activity.dropLabel : slot.label}${done ? '，已经放好' : ''}" ${ui.locked || done ? 'disabled' : ''}>${feed ? `<span class="feed-target-label">${icon('heart')}${placed ? '啊呜，好开心！' : '拖到这里，喂给我'}</span>${placed ? `<span class="food-bite">${art(placed.art)}</span><span class="feeding-hearts" aria-hidden="true">♡　✦　♡</span>` : ''}` : `${construction ? `<span class="construction-piece ${placed ? 'solid' : 'outline'}">${piece}</span>` : placed ? `<span class="placed-item">${piece}</span>` : ''}${!placed ? `<span class="drop-zone-prompt"><b>${index + 1}</b><span>${esc(slot.label)}</span></span>` : ''}`}</button>`;
  }).join('');
  return `<div class="hands-on-tag">${icon(feed ? 'heart' : 'sparkle')}${feed ? '照顾小伙伴' : '动手搭一搭'}</div><div class="hands-on-board ${feed ? 'feeding-board' : 'building-board'} ${construction ? `construction-${construction}` : ''} ${isReady ? 'activity-ready' : ''}" data-activity="${mission.id}" aria-label="${activity.dropLabel}"><svg class="activity-ground" viewBox="0 0 600 400" aria-hidden="true"><ellipse cx="300" cy="350" rx="255" ry="29" fill="${world.id === 'space' ? '#b0a3d3' : '#a8c99a'}" opacity=".33"/><path d="M40 355q260-70 520 0" fill="none" stroke="#ffffff77" stroke-width="8" stroke-linecap="round"/></svg>${feed ? `${actorArt}<div class="feeding-bowl" aria-hidden="true"><svg viewBox="0 0 160 55"><ellipse cx="80" cy="17" rx="66" ry="13" fill="#c9e5df"/><path d="M14 17q8 37 66 37t66-37" fill="#7bb6aa"/><ellipse cx="80" cy="17" rx="57" ry="8" fill="#e9f5e8"/></svg></div>` : `<div class="board-decoration" aria-hidden="true">${art(world.id === 'space' ? 'planet' : 'tree')}</div><button class="board-buddy companion-button" data-action="friend" aria-label="和${activity.receiverName}打招呼" ${ui.locked ? 'disabled' : ''}>${art(activity.actor)}</button>`}${slots}${isReady ? `<span class="activity-sparkles" aria-hidden="true">✦　✧　✦</span>` : ''}</div><div class="hands-on-help" role="status">${isReady ? esc(activity.successText) : ui.handSelected ? '拿好啦！拖过去，或点一下发光的位置。' : '把物品拖过去；也可以先点物品，再点目标。'}</div>${!feed ? `<div class="build-counter">已经搭好 ${ui.built.length} / ${activity.slots.length} 步</div>` : ''}`;
}
function renderMission() {
  const mission = currentMission(), world = worldFor(mission.id), index = world.missions.indexOf(mission), done = profile().completed, arc = STORY_ARCS[world.id], activity = getActivity(mission.id);
  const friendButton = `<button class="main-character companion-button" data-action="friend" aria-label="和${arc.companion}打招呼" ${ui.locked ? 'disabled' : ''}>${art(companions[world.id])}<span class="tap-character">${icon('heart')}点点${arc.companion}</span></button>`;
  let stage = `${friendButton}<div class="stage-label">${icon('heart')}${esc(ui.characterReply || (mission.type === 'read' ? '听一听，再找一找' : `${arc.companion}在等你的帮助`))}</div>`;
  if (mission.type === 'build') stage = renderBuildStage(mission, world);
  if (activity) stage = renderHandsOnStage(mission, world, activity);
  if (mission.type === 'speak') {
    const phrase = profile().age <= 4 ? mission.target4 : mission.target5;
    stage = `<div class="speak-bubble"><small>可以试着这样说，自己的说法也很好</small><strong>${esc(phrase)}</strong></div><button class="speak-character companion-button" data-action="friend" aria-label="和${arc.companion}打招呼" ${ui.locked ? 'disabled' : ''}>${art(companions[world.id])}</button>`;
  }
  if (mission.type === 'act') stage = `<div class="main-character">${art(mission.choices[0].art)}</div><div class="stage-label">${icon('pencil')}玩具、纸和笔，也能一起探险</div>`;
  const interactive = ['choose', 'read', 'build'].includes(mission.type) ? renderChoices(mission) : `<div class="${mission.type === 'speak' ? 'speak-note' : 'offscreen-card'}">${mission.type === 'speak' ? '给家长：先回应孩子的意思。说一个词、用自己的句子，或者一起说都可以。这里由你确认，不做自动语音评分。' : `${icon('pencil')}先去和家人做一做，回来收下这颗小星星。`}</div>${mission.type === 'speak' ? '<button class="secondary-button" data-action="example">' + icon('sound') + '听听怎么说</button>' : ''}<div class="play-actions"><button class="primary-button mint" data-action="confirm" data-mode="helped">${icon('heart')}我们一起完成了</button><button class="secondary-button" data-action="confirm" data-mode="independent">${icon('check')}孩子自己完成了</button></div>`;
  return `<div class="mission-header"><button class="back-button" data-action="mission-back">${icon('back')}${ui.reviewQueue ? '结束这次复习' : world.name}</button>${ui.reviewQueue ? `<span class="review-queue-label">温习 ${ui.reviewIndex + 1} / ${ui.reviewQueue.length}</span>` : `<p>第 ${index + 1} 个小任务</p><div class="mission-dots" aria-label="世界任务进度">${world.missions.map((m, i) => `<span class="mission-dot ${done[m.id] ? 'done' : ''} ${index === i ? 'current' : ''}"></span>`).join('')}</div>`}</div><section class="play-layout" style="--world-bg:${worldColors[world.id]}"><div class="play-stage"><div class="scene-backdrop" aria-hidden="true">${scene(world.id)}</div>${stage}</div><div class="play-copy"><div class="task-type">${icon(mission.type === 'build' ? 'sparkle' : mission.type === 'act' ? 'pencil' : mission.type === 'speak' ? 'heart' : 'sound')}${typeLabels[mission.type]}</div><h1 tabindex="-1" id="task-heading">${mission.prompt}</h1><div class="narration-controls"><button class="listen-button" data-action="listen" ${ui.locked ? 'disabled' : ''}>${icon('sound')}再听任务</button>${['choose', 'read', 'build'].includes(mission.type) ? `<button class="listen-button" data-action="all-options" ${ui.locked ? 'disabled' : ''}>${icon('sound')}听听所有选项</button>` : ''}</div><div class="narration-status" id="narration-status" aria-live="polite"></div><p class="task-instruction ${ui.feedback ? 'has-feedback' : ''}" id="task-instruction">${esc(ui.feedback || (mission.type === 'build' ? '按顺序点选，一步一步搭。随时可以再听一次。' : mission.type === 'read' ? '先听听字音，再选一个汉字。小喇叭可以帮忙。' : mission.type === 'speak' ? '没有标准答案，把想法告诉家人就好。' : mission.type === 'act' ? '让家人陪着，试试这个真实的小任务。' : '选项会一个一个读给你听。想再听哪个，就点小喇叭。'))}</p>${interactive}${mission.type === 'build' ? `<div class="play-actions"><button class="text-button" data-action="undo" ${!ui.built.length || ui.locked ? 'disabled' : ''}>${icon('undo')}退回一步</button></div>` : ''}<details class="parent-hint"><summary>${icon('heart')}给家长的小提示</summary><p>${mission.parentTip}</p></details></div></section>`;
}
function renderReview() {
  const completed = Object.keys(profile().completed);
  return `<button class="back-button" data-action="home">${icon('back')}回到冒险地图</button><section class="review-intro"><div class="eyebrow">${icon('refresh')}和老朋友，再见一次</div><h1>熟悉的话，换一天再说。</h1><p>先重温需要帮助的任务，再看看最早遇见的小伙伴。<br>每次最多四个，不会增加或扣掉已经得到的星星。</p></section>${completed.length ? `<button class="primary-button gold" data-action="start-review">${icon('play')}开始小小的温习</button><div class="mission-grid" style="margin-top:25px">${reviewIds().map(id => { const w = worldFor(id), m = findMission(id); return missionCard(w, m, w.missions.indexOf(m)); }).join('')}</div>` : `<div class="review-empty">${art('star')}<h2>先和一个新朋友见面吧</h2><p>完成第一个小任务后，<br>这里就会为你准备熟悉的冒险。</p><button class="primary-button" data-action="start">${icon('play')}出发去探险</button></div>`}`;
}
function reviewIds() {
  return Object.entries(profile().completed).sort((a, b) => (a[1].mode === 'helped' ? 0 : 1) - (b[1].mode === 'helped' ? 0 : 1) || a[1].completedAt.localeCompare(b[1].completedAt)).slice(0, 4).map(([id]) => id);
}
function renderFinal() {
  return `<section class="final-page"><div class="final-art" aria-hidden="true">${art('dino')}${art('star')}${art('robot')}</div><div class="eyebrow">✦ 送给勇敢开口的你 ✦</div><h1>${esc(profile().name)}，<br>你是小小中文探险家！</h1><p>四个世界，二十四次小小的发现。<br>谢谢你和家人一起听、一起说、一起玩。</p><div class="badge-grid">${WORLDS.map(world => `<div class="badge-card">${art(world.id === 'blocks' ? 'house' : world.id === 'farm' ? 'sheep' : world.id === 'space' ? 'rocket' : 'dino')}<strong>${world.name}小伙伴</strong></div>`).join('')}</div><div class="certificate"><small>LITTLE CHINESE ADVENTURER</small><h2>${esc(profile().name)}的探险纪念</h2><p>我帮助了恐龙，搭起了小镇，认识了动物，也去看了星星。<br>我可以慢慢来，可以请人帮忙，也可以再试一次。<br>下一次，我想把新的中文说给家人听。</p></div><div class="final-actions"><button class="primary-button" data-action="home">${icon('home')}回到我的小世界</button><button class="secondary-button" data-action="print">${icon('print')}打印探险纪念</button></div><p style="font-size:12px;margin-top:23px">星星记录一起参与过的任务，学习会在生活里继续。</p></section>`;
}
function render() {
  dragController?.cancel();
  disposeWritingBoard({ preserve: true });
  const screens = { home: renderHome, world: renderWorld, story: renderStory, mission: renderMission, review: renderReview, final: renderFinal, writing: renderWriting };
  app.innerHTML = `<div class="app-shell">${header()}<main id="main-content">${storageWarning ? `<div class="storage-warning" role="status">${esc(storageWarning)}</div>` : ''}${(screens[ui.screen] || renderHome)()}</main>${footer()}</div>`;
  document.title = `${['story', 'mission'].includes(ui.screen) ? currentMission().title + ' · ' : ''}小小中文探险家`;
  if (ui.modal) renderModal();
  if (ui.screen === 'mission' && getActivity(ui.missionId)) {
    document.querySelector('.play-layout')?.classList.add('hands-on-layout');
    document.querySelector('.play-stage')?.classList.add('hands-on-stage');
    if (!ui.feedback) document.querySelector('#task-instruction').textContent = `${getActivity(ui.missionId).instruction} 也可以先点物品，再点目标。`;
  }
  updateNarrationUi();
  if (ui.screen === 'writing') mountWritingBoard();
}

function writingCharacter() { return WRITING_CHARACTERS.find(item => item.id === writing.characterId) || WRITING_CHARACTERS[0]; }
function writingHomeCard() {
  return `<button class="writing-home-card" data-action="writing"><span class="writing-home-symbol" aria-hidden="true">一<span>二</span>三</span><span class="writing-home-copy"><strong>写字小乐园</strong><span>听字音、看笔顺，再动手描一描。</span></span><span class="writing-home-go">${icon('pencil')}写一写${icon('chevron')}</span></button>`;
}
function renderWriting() {
  const character = writingCharacter();
  return `<button class="back-button" data-action="home">${icon('back')}回到冒险地图</button><section class="writing-page" aria-labelledby="writing-title"><div class="writing-heading"><div><div class="eyebrow">${icon('pencil')}写字小乐园</div><h1 id="writing-title">一笔一画，慢慢来。</h1><p>先听一听，再跟着淡淡的字描一描。今天写一个字就很好。</p></div><span class="writing-heading-doodle" aria-hidden="true">✦</span></div><div class="writing-character-picker" role="group" aria-label="选择想写的汉字">${WRITING_CHARACTERS.map(item => `<button class="writing-character ${item.id === character.id ? 'active' : ''}" data-action="writing-character" data-character="${item.id}" aria-label="写${item.character}字" aria-pressed="${item.id === character.id}">${esc(item.character)}</button>`).join('')}</div><div class="writing-layout"><section class="writing-paper-card"><div class="writing-paper-top"><strong>今天写「${esc(character.character)}」</strong><span>共 ${character.strokes.length} 笔</span></div><div class="writing-board" id="writing-board" data-character="${character.id}" data-stroke-count="0" data-has-ink="false" data-demo-playing="false"><svg class="writing-guide" viewBox="0 0 320 320" aria-hidden="true"><defs><marker id="writing-guide-arrow" markerWidth="5" markerHeight="5" refX="3.5" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#d68b70"/></marker></defs><path class="writing-grid-lines" d="M160 0V320M0 160H320M0 0L320 320M320 0L0 320"/>${character.strokes.map((stroke, index) => `<path class="writing-ghost-stroke" d="${esc(stroke.path)}"/><path class="writing-demo-stroke" d="${esc(stroke.path)}" pathLength="1" data-writing-stroke="${index}" marker-end="url(#writing-guide-arrow)"/><g class="writing-start-marker" data-writing-start="${index}"><circle cx="${stroke.start[0]}" cy="${stroke.start[1]}" r="11"/><text x="${stroke.start[0]}" y="${stroke.start[1] + 4}">${index + 1}</text></g>`).join('')}</svg><canvas id="writing-canvas" role="img" aria-label="${esc(character.character)}字描写区域，用鼠标、手指或触控笔写一写" aria-describedby="writing-board-help">可以和家人先在纸上写一写。</canvas></div><p class="writing-board-help" id="writing-board-help">${icon('pencil')}用鼠标按住、手指或触控笔描写。也可以先在纸上写。</p></section><aside class="writing-helper"><div class="writing-buddy"><div aria-hidden="true">${art('dino')}</div><p>小恐龙陪你写。<br><strong>愿意动手试试，就很棒！</strong></p></div><div class="writing-listen-tools"><button class="secondary-button" data-action="writing-listen">${icon('sound')}听这个字</button><button class="secondary-button" data-action="writing-demo">${icon('play')}看笔顺</button></div><p class="writing-demo-status" id="writing-demo-status" role="status" aria-live="polite">点“看笔顺”，看看从哪里起笔。</p><div class="writing-edit-tools"><button class="writing-tool-button" data-action="writing-undo" disabled>${icon('undo')}撤销一笔</button><button class="writing-tool-button" data-action="writing-clear" disabled>${icon('refresh')}清空重写</button></div><button class="primary-button mint writing-finish-button" data-action="writing-finish" disabled>${icon('check')}我写好啦</button><div class="writing-feedback" id="writing-feedback" ${writing.complete ? '' : 'hidden'} role="status"><span aria-hidden="true">✦</span><strong>你动手写字啦！</strong><p>每一笔都是小小的尝试。和家人一起看看你的作品吧。</p><button class="secondary-button" data-action="writing-again">${icon('pencil')}再写一次</button></div><p class="writing-parent-note">先练习握笔和描写，不打分、不比快。画板离开后会清空，探险星星和进度保留。</p></aside></div></section>`;
}
function updateWritingControls(status = {}) {
  const board = document.querySelector('#writing-board');
  if (!board) return;
  const hasInk = status.hasInk ?? writingBoard?.hasInk() ?? false;
  const strokeCount = status.strokeCount ?? writingBoard?.getStrokes().length ?? writing.strokes.length;
  board.dataset.hasInk = String(hasInk); board.dataset.strokeCount = String(strokeCount);
  const undo = document.querySelector('[data-action="writing-undo"]');
  const clear = document.querySelector('[data-action="writing-clear"]');
  const finish = document.querySelector('[data-action="writing-finish"]');
  if (undo) undo.disabled = !(status.canUndo ?? strokeCount > 0);
  if (clear) clear.disabled = strokeCount === 0;
  if (finish) finish.disabled = !hasInk || writing.complete;
  const feedback = document.querySelector('#writing-feedback');
  if (feedback) feedback.hidden = !writing.complete;
}
function mountWritingBoard() {
  const canvas = document.querySelector('#writing-canvas');
  if (!canvas) return;
  writingBoard = createWritingBoard({ canvas, strokes: writing.strokes, onChange: status => {
    writing.strokes = status.strokes; updateWritingControls(status);
  } });
  updateWritingControls();
}
function stopWritingDemo() {
  writingDemoToken++;
  writingDemoAnimations.forEach(animation => animation.cancel()); writingDemoAnimations = [];
  const board = document.querySelector('#writing-board');
  if (board) board.dataset.demoPlaying = 'false';
  document.querySelectorAll('[data-writing-stroke]').forEach(path => path.style.opacity = '0');
  document.querySelectorAll('[data-writing-start]').forEach(marker => marker.style.opacity = '0');
}
function disposeWritingBoard({ preserve = false } = {}) {
  stopWritingDemo();
  if (!writingBoard) return;
  if (preserve) writing.strokes = writingBoard.getStrokes();
  writingBoard.destroy(); writingBoard = null;
}
function openWriting() {
  resetSession(); ui.screen = 'writing'; ui.modal = null; ui.reviewQueue = null;
  render(); window.scrollTo(0, 0); narrate([clip('writing-intro'), clip(`writing-${writing.characterId}`)]);
}
function changeWritingCharacter(id) {
  if (!WRITING_CHARACTERS.some(item => item.id === id) || id === writing.characterId) return;
  if (writingBoard?.getStrokes().length) {
    writing.pendingCharacter = id; openModal('writing-change'); return;
  }
  applyWritingCharacter(id);
}
function applyWritingCharacter(id) {
  stopAudio(); disposeWritingBoard();
  writing = { characterId: id, strokes: [], complete: false, pendingCharacter: null };
  render(); narrate([clip(`writing-${id}`)]);
}
function clearWriting() {
  stopAudio(); stopWritingDemo(); writing.complete = false;
  writingBoard?.clear(); updateWritingControls();
  const status = document.querySelector('#writing-demo-status');
  if (status) status.textContent = '画板准备好啦，可以重新描一描。';
}
async function playWritingDemo() {
  if (ui.screen !== 'writing') return;
  stopWritingDemo(); const ticket = writingDemoToken;
  const board = document.querySelector('#writing-board');
  if (!board) return;
  narrate([clip('writing-demo')], true);
  board.dataset.demoPlaying = 'true';
  const paths = [...board.querySelectorAll('[data-writing-stroke]')];
  const markers = [...board.querySelectorAll('[data-writing-start]')];
  const status = document.querySelector('#writing-demo-status');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    paths.forEach(path => { path.style.opacity = '1'; path.style.strokeDashoffset = '0'; });
    markers.forEach(marker => marker.style.opacity = '1');
    if (status) status.textContent = '按数字顺序描一描，红点是每一笔的起点。';
    board.dataset.demoPlaying = 'false'; return;
  }
  for (let index = 0; index < paths.length; index++) {
    if (ticket !== writingDemoToken || ui.screen !== 'writing') return;
    markers.forEach(marker => marker.style.opacity = '0'); markers[index].style.opacity = '1';
    paths[index].style.opacity = '1';
    if (status) status.textContent = `第 ${index + 1} 笔，从红点开始。`;
    const animation = paths[index].animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1000, easing: 'ease-in-out', fill: 'forwards' });
    writingDemoAnimations.push(animation);
    await animation.finished.catch(() => {});
  }
  if (ticket !== writingDemoToken || ui.screen !== 'writing') return;
  board.dataset.demoPlaying = 'false';
  markers.forEach(marker => marker.style.opacity = '0');
  if (status) status.textContent = '笔顺看完啦。现在轮到你，慢慢描一描。';
}
function finishWriting() {
  if (ui.screen !== 'writing' || writing.complete) return;
  if (!writingBoard?.hasInk()) { narrate([clip('writing-try')], true); return; }
  stopWritingDemo(); writing.complete = true; updateWritingControls(); chime(); confetti();
  announce('你动手写字啦，每一笔都是小小的尝试。'); narrate([clip('writing-finish')]);
  document.querySelector('#writing-feedback')?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function markHandSelection(id) {
  if (ui.locked || ui.screen !== 'mission') return false;
  const mission = currentMission();
  if (!getActivity(mission.id) || !mission.choices.some(c => c.id === id)) return false;
  ui.handSelected = id; ui.selectedChoice = null; ui.selectionState = '';
  document.querySelectorAll('[data-drag-choice]').forEach(button => {
    const selected = button.dataset.dragChoice === id;
    button.classList.toggle('picked', selected); button.classList.remove('correct', 'try-again'); button.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll('[data-drop-target]').forEach(target => target.classList.add('armed'));
  const help = document.querySelector('.hands-on-help');
  if (help) help.textContent = '拿好啦！拖过去，或点一下发光的位置。';
  return true;
}
function pickHandItem(id, dragging = false) {
  if (!markHandSelection(id)) return;
  const mission = currentMission();
  narrate([clip(`${mission.id}-choice-${id}`, { kind: 'choice', choiceId: id }), ...(dragging ? [clip('hands-on-pick')] : [])]);
}
function missHandTarget() {
  if (ui.screen !== 'mission' || ui.locked) return;
  ui.feedback = '还没有放进去呢，再拖一次，或点一下发光的地方。';
  render(); narrate([clip('hands-on-outside')]);
}
function dropHandItem(choiceId, targetId) {
  if (ui.screen !== 'mission' || ui.locked) return;
  const mission = currentMission(), activity = getActivity(mission.id);
  if (!activity) return;
  if (!choiceId) { ui.feedback = '先拿起一个物品，再放到小伙伴这里。'; render(); narrate([clip('options-end')]); return; }
  const target = activity.slots.find(slot => slot.id === targetId);
  if (!target) { missHandTarget(); return; }
  const expectedSlot = activity.kind === 'feed' ? activity.slots[0] : activity.slots[ui.built.length];
  if (!expectedSlot) return;
  if (target.id !== expectedSlot.id) {
    ui.dropHint = expectedSlot.id; ui.feedback = '我们先放在发光的位置，一步一步来。';
    render(); narrate([clip('hands-on-wrong-place')]); return;
  }
  ui.handSelected = choiceId; ui.dropHint = null; choose(choiceId);
}
async function choose(id) {
  if (ui.locked || ui.screen !== 'mission') return;
  const mission = currentMission(), selected = mission.choices.find(c => c.id === id);
  if (!selected || !['choose', 'read', 'build'].includes(mission.type)) return;
  const activity = getActivity(mission.id);
  const expected = mission.type === 'build' ? mission.target[ui.built.length] : mission.answer;
  const correct = id === expected, token = sessionToken, childId = state.activeProfile;
  ui.locked = true; ui.selectedChoice = id; ui.selectionState = correct ? 'correct' : 'try-again';
  const sequence = [clip(`${mission.id}-choice-${id}`, { kind: 'choice', choiceId: id })];
  if (!correct) {
    ui.attempts++;
    ui.feedback = ui.attempts < 2 ? '没关系，再听一遍，我们一起找找。' : '小提示已经亮起来，可以和家人一起选。';
    if (ui.attempts >= 2) ui.hintChoice = expected;
    sequence.push(clip('retry'));
  } else if (mission.type === 'build') {
    ui.pendingBuild = id;
    ui.feedback = `你选了${selected.label}，我们把它搭上去。`;
    sequence.push(clip(`${mission.id}-step-${ui.built.length + 1}`));
    if (activity && ui.built.length + 1 === mission.target.length) sequence.push(clip(`${mission.id}-hands-on-success`));
  } else if (activity?.kind === 'feed') {
    ui.pendingFeed = id; ui.feedback = activity.successText;
    sequence.push(clip(`${mission.id}-hands-on-success`));
  } else {
    ui.feedback = audioClips.get(`${mission.id}-correct`).text;
    sequence.push(clip(`${mission.id}-correct`));
  }
  render();
  const result = await narrate(sequence);
  if (token !== sessionToken || childId !== state.activeProfile || ui.screen !== 'mission') return;
  ui.locked = false; ui.pendingBuild = null;
  if (result.cancelled || ui.modal) { ui.pendingFeed = null; ui.feedback = '声音已经停好啦，可以继续选。'; ui.selectionState = ''; render(); return; }
  if (!correct) { render(); announce(ui.feedback); return; }
  if (mission.type === 'build') {
    ui.built.push(id); ui.handSelected = null; chime();
    if (ui.built.length < mission.target.length) {
      ui.feedback = audioClips.get(`${mission.id}-step-${ui.built.length}`).text; render(); announce(ui.feedback); return;
    }
  }
  if (activity?.kind === 'feed') { ui.handFed = id; ui.pendingFeed = null; ui.handSelected = null; chime(); }
  // Give even muted play a small visual pause; navigation invalidates the ticket.
  ui.locked = true; ui.awaitingAward = true; render();
  pendingTimer = setTimeout(() => {
    if (token === sessionToken && childId === state.activeProfile && ui.screen === 'mission' && !ui.modal) finishMission(ui.attempts ? 'helped' : 'independent');
  }, activity ? 650 : 280);
}
function finishMission(mode) {
  if (ui.screen !== 'mission' || ui.modal === 'completion') return;
  ui.locked = true; ui.awaitingAward = false;
  const mission = currentMission(), wasDone = Object.hasOwn(profile().completed, mission.id);
  state = completeMission(state, state.activeProfile, mission.id, mode); persist();
  ui.wasDone = wasDone; ui.modal = 'completion'; renderModal();
  chime(); confetti(); announce('任务完成！');
  narrate([clip(`${mission.id}-reaction`), clip(`${mission.id}-bridge`)]);
}
function completionMarkup() {
  const mission = currentMission(), world = worldFor(mission.id), worldDone = progress().worlds[world.id].completed === world.missions.length;
  const allDone = progress().completed === progress().total;
  let title = ui.wasDone ? '又熟悉了一点！' : worldDone ? `${world.name}，探险完成！` : mission.type === 'build' ? '搭好啦，真棒！' : '一个新的小发现！';
  if (ui.reviewQueue) title = '和老朋友又见面啦！';
  const nextLabel = ui.reviewQueue ? (ui.reviewIndex + 1 < ui.reviewQueue.length ? '再温习一个' : '温习好啦，回到地图') : allDone ? '领取我的探险纪念' : worldDone ? '去看看其他世界' : '继续下一个小任务';
  const story = getStory(mission.id), arc = STORY_ARCS[world.id];
  return `<div class="completion-overlay" data-modal-backdrop><section class="completion-card" role="dialog" aria-modal="true" aria-labelledby="completion-heading"><div class="reward-art" aria-hidden="true">${art('star')}</div><h2 id="completion-heading">${title}</h2><p>${ui.wasDone ? '慢慢熟悉，就已经很好。星星不会重复增加。' : '这颗星星，送给认真参与的你。'}</p><div class="companion-reaction"><div class="reaction-avatar" aria-hidden="true">${art(arc.character)}</div><div><strong>${arc.companion}想对你说</strong><p>${esc(story.reaction)}</p></div><button class="icon-button" data-action="completion-replay" aria-label="再听小伙伴的回应">${icon('sound')}</button></div><p class="story-bridge">${esc(story.next)}</p><div class="transfer-card"><strong>把今天的话，带回生活里</strong><p>${esc(mission.transfer)}</p></div><button class="primary-button gold" data-action="next">${icon(allDone ? 'flag' : 'play')}${nextLabel}</button><button class="text-button" data-action="home">今天先玩到这里</button></section></div>`;
}
function nextMission() {
  if (ui.reviewQueue) {
    ui.reviewIndex++;
    if (ui.reviewIndex < ui.reviewQueue.length) openMission(ui.reviewQueue[ui.reviewIndex], { review: true });
    else { goHome(); toast('温习完成，把熟悉的话说给家人听吧。'); }
    return;
  }
  if (progress().completed === progress().total) { resetSession(); ui.screen = 'final'; ui.modal = null; render(); window.scrollTo(0, 0); speak('探险完成！你是小小中文探险家。', 'finish'); return; }
  const world = worldFor(ui.missionId), index = world.missions.findIndex(m => m.id === ui.missionId);
  const next = world.missions.slice(index + 1).find(m => !profile().completed[m.id]) || world.missions.find(m => !profile().completed[m.id]);
  if (next) openMission(next.id); else goHome();
}
function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const element = document.createElement('div'); element.className = 'confetti'; element.setAttribute('aria-hidden', 'true');
  const colors = ['#f9ce73', '#94c4af', '#8ebbe3', '#efaaa2', '#b7a8dc'];
  element.innerHTML = Array.from({ length: 26 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--c:${colors[i % colors.length]};--delay:${i % 7 * .08}s;--r:${i * 23}deg"></i>`).join('');
  document.body.append(element); setTimeout(() => element.remove(), 3300);
}
function modalFrame(title, body, small = false) {
  return `<div class="modal-backdrop" data-modal-backdrop><section class="modal ${small ? 'small' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><h2 id="modal-title">${title}</h2><button class="icon-button" data-action="close-modal" aria-label="关闭窗口">${icon('close')}</button></div>${body}</section></div>`;
}
function profileModal() {
  return modalFrame('谁来一起探险？', `<p class="modal-description">每个人都有自己的小世界和星星。</p><div class="profile-options">${state.profiles.map(p => `<button class="profile-option ${p.id === state.activeProfile ? 'active' : ''}" data-action="switch-profile" data-profile="${p.id}">${avatar(p)}<strong>${esc(p.name)}</strong><small>${p.age} 岁 · ${getProgress(state, p.id).stars} 颗小星星</small></button>`).join('')}</div><p class="save-note">名字和年龄可以在家长页面修改。</p>`, true);
}
function voicePickerMarkup() {
  const selected = normalizeVoice(state.settings.voice);
  return `<fieldset class="voice-picker"><legend>选择中文声音</legend><p class="save-note" id="voice-picker-help">故事、选项和小伙伴的回应，都会用选中的声音。三个声音都可以离线播放。</p><div class="voice-options">${VOICE_OPTIONS.map(option => `<div class="voice-option"><label class="voice-choice" for="voice-${option.id}"><input type="radio" id="voice-${option.id}" name="voice" value="${option.id}" ${selected === option.id ? 'checked' : ''} aria-describedby="voice-picker-help"><span><strong>${option.name}</strong><small>${option.description}</small></span></label><button class="voice-preview" type="button" data-action="voice-preview" data-voice="${option.id}" aria-label="试听${option.name}的声音" aria-pressed="false">${icon('sound')}试听</button></div>`).join('')}</div><p class="save-note" id="voice-preview-status" role="status" aria-live="polite">试听不会更改设置。选好声音后，点击“保存设置”。</p></fieldset>`;
}
function settingsModal() {
  return modalFrame('陪孩子的小小工具箱', `<p class="modal-description">每次玩一个任务就很好。记录帮助你安排内容，不用比较两个孩子的进度。</p><form id="settings-form"><div class="settings-section" style="border-top:0;padding-top:0"><h3>两个小探险家</h3>${state.profiles.map(p => `<div class="settings-profile"><div class="field-row"><div class="field"><label for="name-${p.id}">孩子昵称</label><input id="name-${p.id}" name="name-${p.id}" value="${esc(p.name)}" maxlength="20" required autocomplete="off"></div><div class="field"><label for="age-${p.id}">年龄</label><select id="age-${p.id}" name="age-${p.id}">${Array.from({ length: 10 }, (_, i) => i + 3).map(age => `<option value="${age}" ${p.age === age ? 'selected' : ''}>${age} 岁</option>`).join('')}</select></div></div><div class="progress-mini"><span>${getProgress(state, p.id).completed} / 24 个任务</span><span>帮助完成同样得到星星</span></div></div>`).join('')}</div>${voicePickerMarkup()}<div class="setting-line"><label for="rate">普通话播放速度</label><select id="rate" name="rate"><option value="0.7" ${state.settings.rate < .8 ? 'selected' : ''}>慢一点</option><option value="0.85" ${state.settings.rate >= .8 && state.settings.rate < .95 ? 'selected' : ''}>轻松速度</option><option value="1" ${state.settings.rate >= .95 ? 'selected' : ''}>正常速度</option></select></div><p class="save-note">短句适合起步，长句只是可选挑战。先看孩子实际表现，再选择需要多少帮助。</p><div class="form-error" id="settings-error" role="alert"></div><div class="modal-bottom"><button class="primary-button" type="submit">${icon('check')}保存设置</button></div></form><div class="settings-section"><h3>各自的探险记录</h3><div class="parent-progress">${state.profiles.map(p => `<div class="parent-progress-card"><strong>${esc(p.name)}</strong><p>${WORLDS.map(w => `${w.name}：${getProgress(state, p.id).worlds[w.id].completed} / 6`).join('<br>')}</p></div>`).join('')}</div><p class="save-note">星星表示参与过任务，不是认字量或语言能力分数。复习优先安排曾需要帮助的任务。</p></div><div class="settings-section"><h3>本机进度与备份</h3><div class="settings-buttons"><button class="secondary-button" data-action="export">${icon('download')}导出两个孩子的进度</button><button class="secondary-button" data-action="import">${icon('upload')}导入进度备份</button><button class="danger-button" data-action="reset-prompt">清空当前孩子的进度</button></div><input type="file" id="import-file" accept=".json,application/json" hidden><p class="save-note">进度保存在这个浏览器，不自动跨设备同步。更换浏览器或清理浏览数据前，请先导出备份。没有账号、广告、云 AI 或麦克风采集。</p><p class="save-note">游戏已打包普通话任务语音；浏览器阻止自动播放时，点“听一听”即可。素材和语音加载后，不需要付费 API。</p></div>`);
}
function renderModal() {
  document.querySelectorAll('.modal-backdrop,.completion-overlay').forEach(el => el.remove());
  if (!ui.modal) return;
  let markup;
  if (ui.modal === 'profiles') markup = profileModal();
  else if (ui.modal === 'parents') markup = settingsModal();
  else if (ui.modal === 'gate') markup = modalFrame('请家长来帮一下忙', '<p class="modal-description">这是一扇避免孩子误触的小门。请家长回答后进入设置。</p><form id="gate-form"><div class="parent-gate-question">6 + 7 = ?</div><label for="gate-answer" class="sr-only">输入答案</label><input class="parent-gate-input" id="gate-answer" name="answer" inputmode="numeric" autocomplete="off" placeholder="在这里输入答案" required><div class="form-error" id="gate-error" role="alert"></div><div class="modal-bottom"><button class="primary-button" type="submit">打开家长页面</button></div></form>', true);
  else if (ui.modal === 'reset') markup = modalFrame('重新开始这位孩子的冒险？', `<p class="modal-description">将清空 <strong>${esc(profile().name)}</strong> 的任务和星星。另一位孩子的记录会保留。建议先导出备份。</p><div class="modal-bottom"><button class="secondary-button" data-action="parents">保留进度</button><button class="danger-button" data-action="reset-confirm">确认清空这位孩子的进度</button></div>`, true);
  else if (ui.modal === 'writing-change') {
    const next = WRITING_CHARACTERS.find(item => item.id === writing.pendingCharacter);
    if (next) markup = modalFrame(`换成「${esc(next.character)}」字吗？`, '<p class="modal-description">换字会清空这张练习纸。可以先请家人看看你的作品，再写下一个字。</p><div class="modal-bottom"><button class="secondary-button" data-action="writing-change-cancel">继续写这个字</button><button class="primary-button" data-action="writing-change-confirm">换字，开始新练习</button></div>', true);
  }
  else if (ui.modal === 'import-confirm') markup = modalFrame('用备份替换本机进度？', `<p class="modal-description">这个备份包含两个孩子的名字、年龄、设置和任务记录。确认后会替换当前浏览器里的两个档案。</p><div class="modal-bottom"><button class="secondary-button" data-action="parents">先不替换</button><button class="primary-button" data-action="import-confirm">确认使用这个备份</button></div>`, true);
  else if (ui.modal === 'completion') markup = completionMarkup();
  if (!markup) return;
  document.body.insertAdjacentHTML('beforeend', markup); document.body.style.overflow = 'hidden';
  document.querySelector('.app-shell')?.setAttribute('inert', '');
  const modal = document.querySelector('[role="dialog"]');
  requestAnimationFrame(() => (modal?.querySelector('input:not([type="file"]),button') || modal)?.focus());
}
function openModal(name) {
  stopAudio(); stopWritingDemo(); focusReturn = document.activeElement;
  if (ui.locked && ui.modal !== 'completion') { sessionToken++; clearTimeout(pendingTimer); cancelUnawardedActivity(); ui.locked = false; }
  ui.modal = name; render();
}
function closeModal() {
  stopAudio();
  ui.modal = null; document.querySelectorAll('.modal-backdrop,.completion-overlay').forEach(el => el.remove());
  document.body.style.overflow = ''; document.querySelector('.app-shell')?.removeAttribute('inert');
  if (focusReturn?.isConnected) focusReturn.focus();
}
function exportSave() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `中文探险进度-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); toast('进度备份已经准备好，请保存下载文件。');
}
let importedSave = null;
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === 'home') { closeModal(); goHome(); }
  else if (action === 'writing') openWriting();
  else if (action === 'writing-character' && ui.screen === 'writing') changeWritingCharacter(button.dataset.character);
  else if (action === 'writing-listen' && ui.screen === 'writing') narrate([clip(`writing-${writing.characterId}`)], true);
  else if (action === 'writing-demo') playWritingDemo();
  else if (action === 'writing-clear' || action === 'writing-again') { if (ui.screen === 'writing') clearWriting(); }
  else if (action === 'writing-undo' && ui.screen === 'writing') { stopAudio(); stopWritingDemo(); writing.complete = false; writingBoard?.undo(); updateWritingControls(); }
  else if (action === 'writing-finish') finishWriting();
  else if (action === 'writing-change-cancel') { writing.pendingCharacter = null; closeModal(); }
  else if (action === 'writing-change-confirm' && writing.pendingCharacter) {
    const id = writing.pendingCharacter; closeModal(); applyWritingCharacter(id);
  }
  else if (action === 'world') goWorld(button.dataset.world);
  else if (action === 'mission') openMission(button.dataset.mission);
  else if (action === 'start') {
    const next = getRecommendedMission(state, state.activeProfile);
    if (next) openMission(next.id); else { ui.screen = 'final'; ui.modal = null; render(); window.scrollTo(0, 0); }
  }
  else if (action === 'profiles') openModal('profiles');
  else if (action === 'switch-profile') {
    closeModal(); state = { ...state, activeProfile: button.dataset.profile }; persist(); goHome();
    speak('你好，小探险家。我们一起去探险吧。', 'welcome');
  }
  else if (action === 'sound') { state = { ...state, settings: { ...state.settings, sound: !state.settings.sound } }; persist(); if (!state.settings.sound) stopAudio(); render(); toast(state.settings.sound ? '声音打开啦' : '声音关好啦，家长可以陪着读'); }
  else if (action === 'parents') { closeModal(); openModal(parentUnlocked ? 'parents' : 'gate'); }
  else if (action === 'voice-preview') {
    const voiceId = normalizeVoice(button.dataset.voice);
    stopAudio(); const ticket = ++previewToken; previewVoice = voiceId;
    narrator.play([clip('welcome')], { force: true, voice: voiceId }).finally(() => {
      if (ticket !== previewToken) return;
      previewVoice = null; updateNarrationUi();
    });
  }
  else if (action === 'close-modal') closeModal();
  else if (action === 'mission-back') { if (ui.reviewQueue) goHome(); else goWorld(ui.worldId); }
  else if (action === 'listen' && !ui.locked) missionIntro(true);
  else if (action === 'all-options' && !ui.locked) {
    const mission = currentMission();
    narrate([clip('options-intro'), ...mission.choices.map(c => clip(`${mission.id}-choice-${c.id}`, { kind: 'choice', choiceId: c.id })), clip('options-end')], true);
  }
  else if (action === 'option-audio' && !ui.locked) {
    const mission = currentMission(), id = button.dataset.option;
    narrate([clip(`${mission.id}-choice-${id}`, { kind: 'choice', choiceId: id })], true);
  }
  else if (action === 'story-listen' && !ui.locked) playStory(true);
  else if (action === 'story-choice') chooseStory(button.dataset.answer);
  else if (action === 'begin-task') beginTask();
  else if (action === 'friend' && !ui.locked && ['story', 'mission'].includes(ui.screen)) {
    const greeting = clip(`friend-${ui.worldId}`); ui.characterReply = greeting.text; render(); narrate([greeting], true);
  }
  else if (action === 'completion-replay') { const id = currentMission().id; narrate([clip(`${id}-reaction`), clip(`${id}-bridge`)], true); }
  else if (action === 'example') { const m = currentMission(), age = profile().age <= 4 ? 4 : 5; speak(age === 4 ? m.target4 : m.target5, `${m.id}-${age}`, true); }
  else if (action === 'choice') choose(button.dataset.choice);
  else if (action === 'hand-pick') pickHandItem(button.dataset.choice);
  else if (action === 'hand-drop') dropHandItem(ui.handSelected, button.dataset.target);
  else if (action === 'confirm') finishMission(button.dataset.mode);
  else if (action === 'undo' && !ui.locked) { ui.built.pop(); ui.selectedChoice = null; ui.selectionState = ''; ui.feedback = '退回一步，可以重新搭。'; render(); narrate([clip(`${currentMission().id}-undo`)]); }
  else if (action === 'next') { closeModal(); nextMission(); }
  else if (action === 'review') { resetSession(); ui.screen = 'review'; ui.reviewQueue = null; render(); window.scrollTo(0, 0); }
  else if (action === 'start-review') { ui.reviewQueue = reviewIds(); ui.reviewIndex = 0; if (ui.reviewQueue.length) openMission(ui.reviewQueue[0], { review: true }); }
  else if (action === 'print') window.print();
  else if (action === 'export') exportSave();
  else if (action === 'import') document.querySelector('#import-file').click();
  else if (action === 'reset-prompt') openModal('reset');
  else if (action === 'reset-confirm') {
    state = { ...state, profiles: state.profiles.map(p => p.id === state.activeProfile ? { ...p, completed: {} } : p) };
    persist({ clearProfile: state.activeProfile }); closeModal(); goHome(); toast('这位小伙伴的新冒险准备好啦。');
  }
  else if (action === 'import-confirm' && importedSave) {
    state = importedSave; importedSave = null; persist({ replace: true }); closeModal(); goHome(); toast('两个孩子的冒险记录已经恢复。');
  }
});
document.addEventListener('submit', event => {
  if (event.target.id === 'gate-form') {
    event.preventDefault();
    if (new FormData(event.target).get('answer').trim() === '13') { parentUnlocked = true; openModal('parents'); }
    else { document.querySelector('#gate-error').textContent = '请家长再算一算。'; document.querySelector('#gate-answer').select(); }
  }
  if (event.target.id === 'settings-form') {
    event.preventDefault(); const form = new FormData(event.target);
    const candidate = { ...state, profiles: state.profiles.map(p => ({ ...p, name: String(form.get(`name-${p.id}`)).trim(), age: Number(form.get(`age-${p.id}`)) })), settings: { ...state.settings, rate: Number(form.get('rate')), voice: String(form.get('voice')) } };
    if (!validateSave(candidate)) { document.querySelector('#settings-error').textContent = '请填写 1–20 个字符的昵称和有效年龄。'; return; }
    state = candidate; persist(); closeModal(); render(); toast('设置保存好啦。');
  }
});
document.addEventListener('change', async event => {
  if (event.target.id !== 'import-file') return;
  const input = event.target, file = input.files?.[0];
  if (!file) return;
  try {
    if (file.size > 100000) throw new Error('文件太大，请选择游戏导出的 JSON 备份。');
    const candidate = JSON.parse(await file.text());
    if (!validateSave(candidate)) throw new Error('这个文件不是有效的游戏进度备份，当前进度没有改变。');
    importedSave = normalizeSave(candidate); openModal('import-confirm');
  } catch (error) { toast(error instanceof SyntaxError ? '文件不是有效的 JSON，当前进度没有改变。' : error.message); }
  input.value = '';
});
document.addEventListener('keydown', event => {
  if (!ui.modal) return;
  if (event.key === 'Escape' && ui.modal !== 'completion') { event.preventDefault(); closeModal(); return; }
  if (event.key === 'Tab') {
    const focusable = [...document.querySelectorAll('[role="dialog"] button:not(:disabled),[role="dialog"] input:not([type="file"]),[role="dialog"] select')].filter(el => el.getClientRects().length);
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
});
// Browser back leaves the current activity without silently completing it.
window.addEventListener('pagehide', () => {
  clearTimeout(pendingTimer); sessionToken++; stopAudio(); dragController?.cancel(); disposeWritingBoard({ preserve: true }); cancelUnawardedActivity(); ui.locked = false;
});
window.addEventListener('pageshow', event => { if (event.persisted) render(); });
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || !event.newValue || event.newValue === lastStoredRaw) return;
  try {
    const remote = JSON.parse(event.newValue);
    if (!validateSave(remote)) return;
    const wasSoundEnabled = state.settings.sound, previousVoice = state.settings.voice;
    state = mergeConcurrentState(lastSavedState, state, remote);
    if ((wasSoundEnabled && !state.settings.sound) || previousVoice !== state.settings.voice) stopAudio();
    lastSavedState = structuredClone(remote); lastStoredRaw = event.newValue;
    // Keep unsaved parent form fields and file selection intact.
    if (!ui.modal || ui.modal === 'completion') render();
  } catch { /* Ignore invalid data from other pages. */ }
});
dragController = createDragController({
  root: document,
  canInteract: () => ui.screen === 'mission' && !ui.locked && !ui.modal && Boolean(getActivity(ui.missionId)),
  onPick: id => pickHandItem(id, true),
  onDrop: ({ choiceId, targetId }) => dropHandItem(choiceId, targetId),
  onOutside: () => missHandTarget(),
});
render();
