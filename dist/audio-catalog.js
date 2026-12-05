import { WORLDS } from './curriculum.js?v=hands-on-3';
import { getStoryClips } from './stories.js?v=hands-on-3';
import { getActivity } from './activities.js';
import { WRITING_CHARACTERS } from './handwriting.js';

const WRITING_GUIDANCE = {
  yi: '一。这是一，只有一笔，从左往右写。',
  er: '二。先写上面短短的一横，再写下面长长的一横。',
  san: '三。从上往下写三横，最后一横长一点。',
  shi: '十。先写一横，再从上往下写一竖。',
  ren: '人。先写左边的撇，再写右边的捺，像两条站稳的小腿。',
  da: '大。先写一横，再写撇和捺，像张开手臂的小朋友。',
  kou: '口。先写左边一竖，再写横折，最后写下面一横。'
};

export function getWritingClips() {
  return [
    { id: 'writing-intro', text: '欢迎来到写字小乐园。先听一听，再沿着浅浅的笔画描一描。' },
    { id: 'writing-demo', text: '看一看，笔画从小圆点出发。我们一笔一笔慢慢写。' },
    { id: 'writing-finish', text: '你认真写完啦！我们给自己的小手拍拍手。还想再写一个吗？' },
    { id: 'writing-try', text: '先在格子里画一笔，再按我写好啦。你也可以在纸上跟着写。' },
    ...WRITING_CHARACTERS.map(item => ({ id: `writing-${item.id}`, text: WRITING_GUIDANCE[item.id] }))
  ].map(clip => ({ role: 'narrator', ...clip }));
}

export const GLOBAL_AUDIO_CLIPS = [
  { id: 'welcome', text: '你好，小探险家。我们一起去探险吧。' },
  { id: 'success', text: '找到啦！真是一次小小的发现。' },
  { id: 'retry', text: '没关系，再听一遍，我们一起找找。' },
  { id: 'built', text: '搭好啦！我们一起看看你的作品。' },
  { id: 'finish', text: '探险完成！你是小小中文探险家。' },
  { id: 'robot-reply', text: '收到！谢谢你帮忙。下一次，我还想和你一起探险。', role: 'robot' },
  { id: 'dino-reply', text: '谢谢你，小伙伴！有你在，我好开心。', role: 'dino' },
  { id: 'cheer', text: '你又发现了新东西！我们一起拍拍手。' },
  { id: 'options-intro', text: '我们来看看，有哪些可以选。' },
  { id: 'options-end', text: '你想选哪一个？点一点，告诉我吧。' },
  { id: 'undo', text: '退回一步啦。我们可以重新搭。' },
  { id: 'friend-dino', text: '你好呀！我是豆豆。谢谢你来陪我玩。', role: 'dino' },
  { id: 'friend-blocks', text: '你好！我是乐乐。我们一起搭起来吧。', role: 'robot' },
  { id: 'friend-farm', text: '你好呀！我是米米。我想和你做好朋友。', role: 'rabbit' },
  { id: 'friend-space', text: '你好！我是星星。我们的太空冒险准备好啦。', role: 'robot' },
  { id: 'hands-on-pick', text: '拿好啦，拖到发光的地方，或者点一下那里。' },
  { id: 'hands-on-outside', text: '还没有放进去呢。再拖一次，放到发光的地方吧。' },
  { id: 'hands-on-wrong-place', text: '我们换个位置试试，发光的地方在这里。' },
  { id: 'hands-on-feed', text: '把吃的拖过来，给小伙伴尝一尝。' }
];

const CORRECT_REPLIES = {
  'dino-1': '小恐龙可以喝水啦，谢谢你！',
  'dino-2': '小恐龙有午餐啦，谢谢你！',
  'blocks-1': '这一块正好可以搭房子，谢谢你！',
  'blocks-2': '搭好桥，小机器人就能过河啦！',
  'farm-1': '小兔子有点心啦，谢谢你！',
  'farm-2': '咩咩咩，小羊来和你打招呼啦！',
  'space-1': '弯弯的月亮，像一只小船。',
  'space-2': '火箭准备好啦，我们一起出发！'
};

function completionText(mission) {
  const answer = mission.choices.find(item => item.id === mission.answer);
  if (mission.type === 'choose') return `你选了${answer.label}。${CORRECT_REPLIES[mission.id] ?? '谢谢你帮忙！'}`;
  if (mission.type === 'read') return `你找到了${mission.word}字。我们认识了一位汉字新朋友。`;
  if (mission.type === 'build') return '小作品搭好啦！谢谢你和我们一起搭建。';
  if (mission.type === 'speak') return '你把想法告诉家人啦。谢谢你和我们一起说中文。';
  return '谢谢你和家人一起玩。你的想法真有趣！';
}

// The same catalog drives offline generation and asset validation. IDs are
// stable; rebuilding after a lesson edit updates the corresponding recordings.
export function getAudioClips() {
  const clips = GLOBAL_AUDIO_CLIPS.map(clip => ({ role: 'narrator', ...clip }));
  for (const world of WORLDS) {
    for (const mission of world.missions) {
      clips.push({ id: mission.id, text: mission.speech, role: 'narrator' });
      if (mission.target4) clips.push({ id: `${mission.id}-4`, text: mission.target4, role: 'narrator' });
      if (mission.target5) clips.push({ id: `${mission.id}-5`, text: mission.target5, role: 'narrator' });
      for (const item of mission.choices) {
        clips.push({ id: `${mission.id}-choice-${item.id}`, text: item.label, role: 'narrator' });
      }
      clips.push({
        id: `${mission.id}-options`,
        text: `有这些可以选：${mission.choices.map(item => item.label).join('，')}。你想选哪一个？`,
        role: 'narrator'
      });
      clips.push({ id: `${mission.id}-correct`, text: completionText(mission), role: 'narrator' });
      const activity = getActivity(mission.id);
      if (activity) clips.push({ id: `${mission.id}-hands-on-success`, text: activity.successText, role: activity.actor });
      if (mission.type === 'build') {
        mission.target.forEach((id, index) => {
          const next = mission.choices.find(item => item.id === mission.target[index + 1]);
          clips.push({
            id: `${mission.id}-step-${index + 1}`,
            text: `第${['一', '二', '三'][index]}步搭好啦。${next ? `接下来，放${next.label}。` : '你的小作品完成啦！'}`,
            role: 'narrator'
          });
        });
        clips.push({ id: `${mission.id}-undo`, text: '我们拿掉最后一块，再试一次。', role: 'narrator' });
      }
    }
  }
  clips.push(...getStoryClips().map(clip => ({ role: 'narrator', ...clip })));
  clips.push(...getWritingClips());
  const ids = new Set();
  for (const clip of clips) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clip.id) || typeof clip.text !== 'string' || !clip.text.trim() || ids.has(clip.id)) {
      throw new TypeError(`Invalid or duplicate audio clip: ${clip.id}`);
    }
    ids.add(clip.id);
  }
  return clips;
}
