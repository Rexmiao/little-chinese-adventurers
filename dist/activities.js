// Target rectangles use the activity stage's 600 × 400 SVG viewBox.
// Targets are deliberately generous: this is shared language play, not a
// precision motor test. The app can also offer a tap-to-place alternative.
const slot = (id, label, x, y, width, height, accepts) => ({
  id, label, x, y, width, height, accepts,
});

const ACTIVITIES = {
  'dino-1': {
    kind: 'feed', actor: 'dino', receiverName: '豆豆',
    dropLabel: '把水送到豆豆嘴边', instruction: '按住水，拖给豆豆。',
    slots: [slot('mouth', '豆豆的小嘴', 130, 65, 340, 275, ['water'])],
    successText: '谢谢你，我喝到水啦！',
  },
  'dino-2': {
    kind: 'feed', actor: 'dino', receiverName: '豆豆',
    dropLabel: '把叶子送到豆豆嘴边', instruction: '按住叶子，拖给豆豆。',
    slots: [slot('mouth', '豆豆的小嘴', 130, 65, 340, 275, ['leaf'])],
    successText: '谢谢你，叶子真好吃！',
  },
  'dino-3': {
    kind: 'build', actor: 'dino', receiverName: '豆豆',
    dropLabel: '把物品拖进小营地', instruction: '先放水，再放叶子，最后放小屋。',
    slots: [
      slot('step-1', '放水的位置', 50, 235, 140, 110, ['water']),
      slot('step-2', '放叶子的位置', 230, 235, 140, 110, ['leaf']),
      slot('step-3', '放小屋的位置', 410, 235, 140, 110, ['house']),
    ],
    successText: '谢谢你，我的野餐营地准备好啦！',
  },
  'blocks-3': {
    kind: 'build', actor: 'robot', receiverName: '乐乐',
    dropLabel: '把积木拖到小房子里', instruction: '先搭底座，再搭墙壁，最后放屋顶。',
    slots: [
      slot('step-1', '红色底座', 200, 255, 200, 95, ['red-block']),
      slot('step-2', '蓝色墙壁', 200, 160, 200, 95, ['blue-block']),
      slot('step-3', '黄色屋顶', 200, 65, 200, 95, ['yellow-block']),
    ],
    successText: '谢谢你，我的小房子搭好啦！',
  },
  'farm-1': {
    kind: 'feed', actor: 'rabbit', receiverName: '米米',
    dropLabel: '把胡萝卜送到米米嘴边', instruction: '按住胡萝卜，拖给米米。',
    slots: [slot('mouth', '米米的小嘴', 130, 65, 340, 275, ['carrot'])],
    successText: '谢谢你，胡萝卜真香！',
  },
  'farm-3': {
    kind: 'build', actor: 'rabbit', receiverName: '米米',
    dropLabel: '把物品拖到动物的新家', instruction: '先放小屋，再放小树，最后放水。',
    slots: [
      slot('step-1', '放小屋的位置', 50, 210, 140, 130, ['house']),
      slot('step-2', '放小树的位置', 230, 210, 140, 130, ['tree']),
      slot('step-3', '放水的位置', 410, 210, 140, 130, ['water']),
    ],
    successText: '谢谢你，朋友们有舒服的新家啦！',
  },
  'space-3': {
    kind: 'build', actor: 'robot', receiverName: '星星',
    dropLabel: '把零件拖进小火箭', instruction: '先搭底座，再搭船舱，最后放尖顶。',
    slots: [
      slot('step-1', '蓝色底座', 200, 255, 200, 95, ['blue-block']),
      slot('step-2', '黄色船舱', 200, 160, 200, 95, ['yellow-block']),
      slot('step-3', '红色尖顶', 200, 65, 200, 95, ['red-block']),
    ],
    successText: '谢谢你，我的小火箭能出发啦！',
  },
};

export function getActivity(missionId) {
  return typeof missionId === 'string' && Object.hasOwn(ACTIVITIES, missionId)
    ? ACTIVITIES[missionId] : null;
}
