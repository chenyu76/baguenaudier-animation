// Prefer the first supported language in the browser's ordered preferences.
function browserLanguage({ languages, language }) {
  for (const tag of languages?.length ? languages : [language]) {
    const primary = tag?.toLowerCase().split("-")[0];
    if (primary === "zh" || primary === "en") return primary;
  }
  return "en";
}

const messages = {
  name: ["Nine Rings", "九连环"],
  subtitle: ["3D walkthrough", "三维解法演示"],
  direction: ["Animation direction", "动画方向"],
  solve: ["Solve", "解开"],
  reassemble: ["Reassemble", "合回"],
  solved: ["Solved", "全部解开"],
  reassembled: ["Reassembled", "全部合回"],
  language: ["中文", "English"],
  player: ["Animation player", "动画播放器"],
  model: ["Nine Rings 3D model. Drag to rotate.", "九连环立体模型，可拖动旋转"],
  step: ["Step", "第"],
  stepSuffix: ["", " 步"],
  remove: ["Remove ring ", "卸下第 "],
  attach: ["Attach ring ", "装回第 "],
  ring: ["Ring ", "第 "],
  ringSuffix: ["", " 环"],
  follow: ["Follow the active ring", "跟随当前环"],
  focus: ["Focus", "特写"],
  reset: ["Reset view", "重置视角"],
  rotate: ["Drag to rotate", "拖动旋转"],
  pinch: ["Pinch to zoom", "双指缩放"],
  minus: ["Zoom out", "缩小"],
  plus: ["Zoom in", "放大"],
  timeline: ["Playback position", "播放进度"],
  previous: ["Previous step", "上一步"],
  next: ["Next step", "下一步"],
  play: ["Play", "播放"],
  pause: ["Pause", "暂停"],
  loop: ["Loop this step", "单步循环"],
  speed: ["Playback speed", "播放速度"],
  fullscreen: ["Toggle fullscreen", "切换全屏"],
  steps: ["Steps", "步骤导航"],
  filter: ["Filter by ring", "按环号筛选"],
  all: ["All rings", "全部环"],
  number: ["Step number", "跳转步数"],
  placeholder: ["Step 1 – ", "输入步数 1 – "],
  jump: ["Go", "跳转"],
  rows: ["Jump to a step", "点击步骤跳转"],
  current: ["Show current step", "定位当前步骤"],
  space: ["Space", "空格"],
  noWebGL: [
    "Open this page in a browser with WebGL and hardware acceleration enabled.",
    "请在支持 WebGL 的浏览器中打开，并启用硬件加速。",
  ],
  restoring: ["Restoring graphics…", "图形上下文已暂停，正在恢复…"],
};
