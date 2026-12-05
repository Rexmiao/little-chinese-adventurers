import { DEFAULT_VOICE, VOICE_OPTIONS, normalizeVoice } from './voices.js';

// Lessons are authored for short, shared play. Completion records exposure,
// not a language proficiency score; a parent can accept equivalent expressions.
const choice = (id, label, art = id) => ({ id, label, art });

export const WORLDS = [
  {
    id: 'dino', name: '恐龙山谷', subtitle: '照顾小恐龙，说出小愿望',
    parentTip: '让孩子照顾恐龙，再把同样的话带到吃饭、喝水的生活里。', color: '#77c9a2',
    missions: [
      {
        id: 'dino-1', title: '口渴的小恐龙', type: 'choose',
        prompt: '小恐龙口渴了，给它送什么？', speech: '小恐龙口渴了，给它送什么？',
        goal: '听懂“口渴”和“水”的联系。',
        choices: [choice('apple', '苹果'), choice('water', '水'), choice('house', '小屋'), choice('leaf', '叶子')], answer: 'water',
        parentTip: '先等一等。需要帮助时，说“口渴了，想喝……”并让孩子接下去。',
        transfer: '喝水时，让孩子用中文说一次自己的需要。'
      },
      {
        id: 'dino-2', title: '叶子午餐', type: 'choose',
        prompt: '小恐龙想吃叶子。递给它吧！', speech: '小恐龙想吃叶子。请把叶子递给它。',
        goal: '听懂“叶子”和“递给”的意思。',
        choices: [choice('sun', '太阳'), choice('apple', '苹果'), choice('leaf', '叶子'), choice('water', '水')], answer: 'leaf',
        parentTip: '可以做一个“递给”的手势，尽量让孩子自己选。',
        transfer: '请孩子给家人递一件东西，再说一声“给你”。'
      },
      {
        id: 'dino-3', title: '恐龙的小营地', type: 'build',
        prompt: '先放水，再放叶子，最后放小屋。', speech: '我们搭一个恐龙营地。先放水，再放叶子，最后放小屋。',
        goal: '听懂三个熟悉词语和简单的先后顺序。',
        choices: [choice('house', '小屋'), choice('water', '水'), choice('leaf', '叶子'), choice('tree', '小树')], target: ['water', 'leaf', 'house'],
        parentTip: '先完整说一遍；需要帮助时，再把指令拆成一步一步。',
        transfer: '摆餐具时玩“先放杯子，再放勺子”的小游戏。'
      },
      {
        id: 'dino-4', title: '我想喝水', type: 'speak',
        prompt: '向家人说说，你想喝什么。', speech: '小恐龙想喝水。你想喝什么？试着告诉家人吧。',
        goal: '用一个词、短语或句子表达需要。',
        choices: [choice('water', '水'), choice('apple', '苹果')],
        target4: '水。或：我要水。', target5: '请给我一杯水，谢谢。',
        parentTip: '示例只作参考。“喝水”“我想喝水”等表达都可以，不要求逐字背诵。',
        transfer: '下一次口渴时，鼓励孩子先自己开口。'
      },
      {
        id: 'dino-5', title: '汉字小水滴', type: 'read',
        prompt: '听一听，找出刚才说的字。', speech: '小恐龙想喝水。找一找，水字在哪里？',
        goal: '把听到的“水”和汉字联系起来。', word: '水',
        choices: [choice('wood', '木', 'tree'), choice('water', '水'), choice('fire', '火', 'sun'), choice('earth', '土', 'planet')], answer: 'water',
        parentTip: '需要帮助时可以指出答案、一起看字。完成这一次不代表已经记住。',
        transfer: '在水杯旁放一张“水”字卡，过一会儿再一起认一认。'
      },
      {
        id: 'dino-6', title: '恐龙来做客', type: 'act',
        prompt: '做一只大恐龙，再做一只小恐龙！', speech: '站起来玩一玩。做一只大恐龙，再做一只小恐龙！',
        goal: '用动作理解“大”和“小”，并尝试说出来。',
        choices: [choice('trex', '大恐龙'), choice('dino', '小恐龙')],
        parentTip: '让孩子决定怎么演，家长跟着做。可以只说“大”“小”，也可以说完整句。',
        transfer: '找一大一小两件家中物品，说说哪个大、哪个小。'
      }
    ]
  },
  {
    id: 'blocks', name: '积木小镇', subtitle: '搭搭小房子，学会请人帮忙',
    parentTip: '跟着孩子一起搭建，给“上面、下面、帮帮我”创造真实用途。', color: '#f2b568',
    missions: [
      {
        id: 'blocks-1', title: '红色积木', type: 'choose',
        prompt: '找一块红色积木。', speech: '小镇要盖房子。请找一块红色积木。',
        goal: '听懂“红色积木”。',
        choices: [choice('blue-block', '蓝色积木'), choice('yellow-block', '黄色积木'), choice('red-block', '红色积木'), choice('green-block', '绿色积木')], answer: 'red-block',
        parentTip: '可以先一起观察颜色；颜色辨认有困难时，直接提供帮助即可。',
        transfer: '在家找一件红色物品，指给家人看。'
      },
      {
        id: 'blocks-2', title: '过河去', type: 'choose',
        prompt: '小机器人想过河，搭什么好？', speech: '小机器人想过河。我们搭什么，让它走过去？',
        goal: '在情境里理解“桥”和“过河”。',
        choices: [choice('house', '房子'), choice('tree', '树'), choice('bridge', '桥'), choice('apple', '苹果')], answer: 'bridge',
        parentTip: '可以用两只手表示河的两岸，再让孩子想一想。',
        transfer: '用积木或纸搭一座小桥，说“我们过桥吧”。'
      },
      {
        id: 'blocks-3', title: '彩色小房子', type: 'build',
        prompt: '先搭红色底座，再搭蓝色墙壁，最后放黄色屋顶。', speech: '我们搭一座小房子。先搭红色底座，再搭蓝色墙壁，最后放黄色屋顶。',
        goal: '联系颜色和房子部位，按三个步骤搭建。',
        choices: [choice('yellow-block', '黄色积木'), choice('red-block', '红色积木'), choice('green-block', '绿色积木'), choice('blue-block', '蓝色积木')], target: ['red-block', 'blue-block', 'yellow-block'],
        parentTip: '陪孩子把底座、墙壁和屋顶拖到相应位置。可以先说颜色，需要时再说房子部位，允许重听和重新搭。',
        transfer: '用真实积木搭一座小房子，边搭边说颜色，也可以请家人搭屋顶。'
      },
      {
        id: 'blocks-4', title: '请帮帮我', type: 'speak',
        prompt: '想和家人一起搭桥，怎么邀请？', speech: '这座桥一个人搭有点难。请家人来帮忙吧。',
        goal: '在需要合作时开口求助。',
        choices: [choice('bridge', '一起搭桥'), choice('robot', '机器人朋友')],
        target4: '帮帮我。', target5: '请帮我一起搭一座桥。',
        parentTip: '先回应孩子的意思，再自然示范。“一起搭”“你帮我”等表达都可以。',
        transfer: '玩玩具或收拾东西时，练一次向家人求助。'
      },
      {
        id: 'blocks-5', title: '汉字小房子', type: 'read',
        prompt: '听一听，找出刚才说的字。', speech: '我们搭了一座大大的积木房子。找一找，大字在哪里？',
        goal: '把“大”的读音和字形联系起来。', word: '大',
        choices: [choice('small', '小', 'rabbit'), choice('up', '上', 'sun'), choice('down', '下', 'house'), choice('big', '大', 'elephant')], answer: 'big',
        parentTip: '可以用身体张开表示“大”，再一起看字的样子。不要把一次选择当成掌握。',
        transfer: '画一座大房子，在旁边一起写或贴一个“大”字。'
      },
      {
        id: 'blocks-6', title: '放在哪里', type: 'act',
        prompt: '把一个玩具放在盒子上面，再放到里面。', speech: '找一个玩具和一个盒子。把玩具放在盒子上面，再放到盒子里面。',
        goal: '在真实操作中理解“上面”和“里面”。',
        choices: [choice('robot', '小玩具'), choice('house', '玩具的家')],
        parentTip: '选稳固、够得着的盒子即可。可以先示范，再交换角色让孩子指挥。',
        transfer: '收玩具时问“放在哪里”，让孩子用中文说或做给你看。'
      }
    ]
  },
  {
    id: 'farm', name: '动物农场', subtitle: '认识动物，介绍自己的好朋友',
    parentTip: '先用孩子熟悉的动物打开话题，接受指一指、说短语或完整句。', color: '#abc96d',
    missions: [
      {
        id: 'farm-1', title: '小兔子的点心', type: 'choose',
        prompt: '小兔子想吃胡萝卜。递给它吧！', speech: '小兔子想吃胡萝卜。请把胡萝卜递给它。',
        goal: '听懂“胡萝卜”，并在画面里找到它。',
        choices: [choice('apple', '苹果'), choice('water', '水'), choice('leaf', '叶子'), choice('carrot', '胡萝卜')], answer: 'carrot',
        parentTip: '先让孩子自己尝试；不熟悉时可以一起指认，不必猜很多次。',
        transfer: '吃饭时找一种蔬菜，用中文介绍它。'
      },
      {
        id: 'farm-2', title: '谁在咩咩叫', type: 'choose',
        prompt: '咩咩咩，谁在叫？', speech: '听一听，咩咩咩。是哪一只动物在叫？',
        goal: '联系动物叫声与“小羊”这个词。',
        choices: [choice('cow', '小牛'), choice('sheep', '小羊'), choice('pig', '小猪'), choice('chicken', '小鸡')], answer: 'sheep',
        parentTip: '可以一起模仿动物声音，再说“这是小羊”。',
        transfer: '轮流学一种动物叫声，让家人用中文猜一猜。'
      },
      {
        id: 'farm-3', title: '动物的新家', type: 'build',
        prompt: '先放小屋，再放小树，最后放水。', speech: '给动物布置一个家。先放小屋，再放小树，最后放水。',
        goal: '在熟悉情境中听懂三个步骤。',
        choices: [choice('water', '水'), choice('tree', '小树'), choice('house', '小屋'), choice('carrot', '胡萝卜')], target: ['house', 'tree', 'water'],
        parentTip: '边听边搭也可以。需要时用“先……然后……”逐步提示。',
        transfer: '用纸画一个动物的家，让孩子说一说里面有什么。'
      },
      {
        id: 'farm-4', title: '我喜欢的动物', type: 'speak',
        prompt: '你喜欢哪只动物？告诉家人吧。', speech: '农场里有好多动物。你喜欢哪只动物？告诉家人吧。',
        goal: '表达自己的喜好，有余力时补充一个理由。',
        choices: [choice('rabbit', '小兔子'), choice('cow', '小牛'), choice('sheep', '小羊'), choice('pig', '小猪')],
        target4: '我喜欢小兔子。', target5: '我喜欢小兔子，因为它很可爱。',
        parentTip: '让孩子自由选择动物。可以只说动物名字；较长的句子只是可选挑战。',
        transfer: '读绘本时，轮流说一说最喜欢的动物。'
      },
      {
        id: 'farm-5', title: '汉字动物卡', type: 'read',
        prompt: '听一听，找出刚才说的字。', speech: '农场里有一头牛。找一找，牛字在哪里？',
        goal: '把“牛”的读音与汉字联系起来。', word: '牛',
        choices: [choice('sheep', '羊'), choice('cow', '牛'), choice('rabbit', '兔'), choice('pig', '猪')], answer: 'cow',
        parentTip: '如果孩子不认识，直接一起看“牛”字就好，之后换个时间再认。',
        transfer: '在动物绘本里找找“牛”字，或给玩具牛做张名字卡。'
      },
      {
        id: 'farm-6', title: '介绍我的动物', type: 'act',
        prompt: '画一只动物，向家人介绍它。', speech: '拿一张纸，画一只你喜欢的动物。画好了，向家人介绍它吧。',
        goal: '把画画和真实介绍连接起来。',
        choices: [choice('cat', '小猫'), choice('dog', '小狗'), choice('rabbit', '小兔子')],
        parentTip: '不评价画得像不像。可以问“它叫什么”“它喜欢什么”，接受简单回答。',
        transfer: '把画拿给另一位家人看，用中文再介绍一次。'
      }
    ]
  },
  {
    id: 'space', name: '星际营地', subtitle: '一起坐火箭，讲讲想去的地方',
    parentTip: '把想象游戏变成对话：你想去哪里、我们先做什么？', color: '#a29bd6',
    missions: [
      {
        id: 'space-1', title: '夜空小向导', type: 'choose',
        prompt: '夜空中弯弯的是什么？', speech: '抬头看看夜空，弯弯的、像小船的是什么？',
        goal: '听懂简单描述，找到月亮。',
        choices: [choice('sun', '太阳'), choice('tree', '小树'), choice('moon', '月亮'), choice('house', '小屋')], answer: 'moon',
        parentTip: '可以用手比出弯弯的形状。认识后补一句“这是月亮”。',
        transfer: '晚上和家人看看天空，说说有没有看到月亮。'
      },
      {
        id: 'space-2', title: '太空交通工具', type: 'choose',
        prompt: '坐什么去太空？', speech: '我们想去太空探险。坐什么出发呢？',
        goal: '在情境中理解“火箭”和“太空”。',
        choices: [choice('bridge', '桥'), choice('rocket', '火箭'), choice('cow', '小牛'), choice('apple', '苹果')], answer: 'rocket',
        parentTip: '让孩子说或指都可以，再一起说“坐火箭”。',
        transfer: '用纸盒想象一艘火箭，问家人想不想一起坐。'
      },
      {
        id: 'space-3', title: '组装小火箭', type: 'build',
        prompt: '先放蓝色，再放黄色，最后放红色。', speech: '我们组装小火箭。先放蓝色零件，再放黄色零件，最后放红色零件。',
        goal: '听懂颜色与先后顺序。',
        choices: [choice('red-block', '红色零件'), choice('blue-block', '蓝色零件'), choice('yellow-block', '黄色零件'), choice('green-block', '绿色零件')], target: ['blue-block', 'yellow-block', 'red-block'],
        parentTip: '不用追求速度。可以重新听，也可以让孩子说着搭。',
        transfer: '找三件不同颜色的玩具，让孩子给家人下搭建指令。'
      },
      {
        id: 'space-4', title: '我想去哪里', type: 'speak',
        prompt: '坐上火箭，你想去哪里？', speech: '火箭准备好了。你想去哪里？试着告诉家人吧。',
        goal: '表达想去的地方，尝试把愿望说成句子。',
        choices: [choice('moon', '月亮'), choice('planet', '星球'), choice('star', '星星')],
        target4: '去月亮。', target5: '我想坐火箭去月亮。',
        parentTip: '孩子也可以说其他地方，想象答案都可以。家长自然接一句“我们一起去吧”。',
        transfer: '出门前问孩子“你想去哪里”，听听真实的愿望。'
      },
      {
        id: 'space-5', title: '汉字月亮卡', type: 'read',
        prompt: '听一听，找出刚才说的字。', speech: '月亮的月，找一找，月字在哪里？',
        goal: '把“月”的读音与字形联系起来。', word: '月',
        choices: [choice('sun', '日'), choice('person', '人', 'robot'), choice('mouth', '口', 'planet'), choice('moon', '月')], answer: 'moon',
        parentTip: '一起观察字形即可。今天完成代表接触过这个字，不等于以后都能认出。',
        transfer: '画一个月亮，在旁边一起写或贴一个“月”字。'
      },
      {
        id: 'space-6', title: '火箭起飞啦', type: 'act',
        prompt: '和家人倒数三、二、一，一起起飞！', speech: '找一块空地方，和家人一起倒数。三，二，一，火箭起飞！',
        goal: '在游戏中说数字，并与家人合作完成动作。',
        choices: [choice('rocket', '火箭起飞'), choice('star', '星空探险')],
        parentTip: '在空地伸开手臂或原地站起即可。让孩子来喊口令，家长配合。',
        transfer: '下次一起出门时，用中文倒数三、二、一，再出发。'
      }
    ]
  }
];

const ALL_MISSIONS = WORLDS.flatMap(world => world.missions);
const MISSION_IDS = new Set(ALL_MISSIONS.map(mission => mission.id));
const PROFILE_IDS = new Set(['child-1', 'child-2']);
const MODES = new Set(['independent', 'helped']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function validName(value) {
  return typeof value === 'string' && value === value.trim() &&
    [...value].length >= 1 && [...value].length <= 20 && !/[\u0000-\u001f\u007f]/u.test(value);
}

function validAge(value) {
  return Number.isInteger(value) && value >= 3 && value <= 12;
}

export function makeProfile(id, name, age) {
  if (!PROFILE_IDS.has(id) || !validName(name) || !validAge(age)) {
    throw new TypeError('Invalid child profile');
  }
  return { id, name, age, completed: {} };
}

export function createInitialState() {
  return {
    version: 1,
    activeProfile: 'child-1',
    profiles: [makeProfile('child-1', '小探险家', 4), makeProfile('child-2', '小建筑师', 5)],
    settings: { sound: true, rate: 0.85, voice: DEFAULT_VOICE }
  };
}

export function findMission(missionId) {
  return ALL_MISSIONS.find(mission => mission.id === missionId) ?? null;
}

// Invalid or repeated completions are no-ops. Preserve the original timestamp
// and help mode, and never penalize a young learner for needing assistance.
export function completeMission(state, profileId, missionId, mode = 'helped') {
  if (!MISSION_IDS.has(missionId) || !MODES.has(mode)) return state;
  const profile = state.profiles.find(item => item.id === profileId);
  if (!profile || Object.hasOwn(profile.completed, missionId)) return state;
  const record = { completedAt: new Date().toISOString(), mode };
  return {
    ...state,
    profiles: state.profiles.map(item => item.id === profileId
      ? { ...item, completed: { ...item.completed, [missionId]: record } }
      : item)
  };
}

export function getProgress(state, profileId) {
  const profile = state.profiles.find(item => item.id === profileId);
  const completedIds = new Set(Object.keys(profile?.completed ?? {}).filter(id => MISSION_IDS.has(id)));
  const worlds = Object.fromEntries(WORLDS.map(world => [world.id, {
    completed: world.missions.filter(mission => completedIds.has(mission.id)).length,
    total: world.missions.length
  }]));
  return { completed: completedIds.size, total: ALL_MISSIONS.length, stars: completedIds.size, worlds };
}

export function getRecommendedMission(state, profileId) {
  const profile = state.profiles.find(item => item.id === profileId);
  if (!profile) return null;
  return ALL_MISSIONS.find(mission => !Object.hasOwn(profile.completed, mission.id)) ?? null;
}

function isRecord(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Reflect.ownKeys(value).every(key => {
    if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) return false;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor?.enumerable === true && Object.hasOwn(descriptor, 'value');
  });
}

function exactKeys(value, expected) {
  return isRecord(value) && Object.keys(value).length === expected.length &&
    expected.every(key => Object.hasOwn(value, key));
}

function validTimestamp(value) {
  if (typeof value !== 'string' || value.length !== 24) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

// Validate before using imported JSON. Reject unknown fields, unsafe keys,
// exotic prototypes, accessor properties, and values the UI cannot represent.
export function validateSave(value) {
  try {
    if (!exactKeys(value, ['version', 'activeProfile', 'profiles', 'settings']) || value.version !== 1) return false;
    if (!PROFILE_IDS.has(value.activeProfile)) return false;
    const profiles = value.profiles;
    if (!Array.isArray(profiles) || Object.getPrototypeOf(profiles) !== Array.prototype || profiles.length !== 2 ||
      Reflect.ownKeys(profiles).length !== 3 || !Object.hasOwn(profiles, '0') || !Object.hasOwn(profiles, '1')) return false;
    const seen = new Set();
    for (let index = 0; index < profiles.length; index++) {
      const descriptor = Object.getOwnPropertyDescriptor(profiles, String(index));
      if (!descriptor || !Object.hasOwn(descriptor, 'value')) return false;
      const profile = descriptor.value;
      if (!exactKeys(profile, ['id', 'name', 'age', 'completed']) || !PROFILE_IDS.has(profile.id) || seen.has(profile.id) ||
        !validName(profile.name) || !validAge(profile.age) || !isRecord(profile.completed)) return false;
      seen.add(profile.id);
      const completedIds = Object.keys(profile.completed);
      if (completedIds.length > ALL_MISSIONS.length) return false;
      for (const id of completedIds) {
        const record = profile.completed[id];
        if (!MISSION_IDS.has(id) || !exactKeys(record, ['completedAt', 'mode']) ||
          !validTimestamp(record.completedAt) || !MODES.has(record.mode)) return false;
      }
    }
    if (!seen.has(value.activeProfile) ||
      (!exactKeys(value.settings, ['sound', 'rate']) && !exactKeys(value.settings, ['sound', 'rate', 'voice']))) return false;
    if (Object.hasOwn(value.settings, 'voice') && !VOICE_OPTIONS.some(option => option.id === value.settings.voice)) return false;
    return typeof value.settings.sound === 'boolean' && typeof value.settings.rate === 'number' &&
      Number.isFinite(value.settings.rate) && value.settings.rate >= 0.5 && value.settings.rate <= 1.2;
  } catch {
    return false;
  }
}

// Old v1 backups omit voice. Add its default without resetting either child.
export function normalizeSave(value) {
  if (!validateSave(value)) throw new TypeError('Invalid game save');
  const save = structuredClone(value);
  save.settings.voice = normalizeVoice(save.settings.voice);
  return save;
}
