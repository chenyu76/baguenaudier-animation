# 九连环 · Nine Rings

从 GitHub Releases 下载 `index.html`，用支持 WebGL 的浏览器打开即可离线观看。部署到静态网站时只需上传该文件。

Download `index.html` from GitHub Releases and open it in a WebGL browser. The entire interactive walkthrough works offline. To publish it on a static site, upload just that file.

## 操作

- 选择「解开」或「合回」。每个方向有 341 步，切换时从头开始。
- 拖动进度条预览，按环号筛选，点击步骤或输入步数跳转。可以调速或循环播放当前步骤。
- 拖动模型旋转，滚轮或双指缩放。开启「特写」跟随当前环，双击模型恢复全景。
- 空格播放或暂停，左右方向键切换步骤，逗号和句号逐帧查看，Home 和 End 跳到两端。
- 按浏览器偏好自动选择中文或英文，默认英文。右上角可手动切换语言。

| 地址示例 | 动作 |
| --- | --- |
| `index.html#step=86` | 解开第 86 步，卸下第九环 |
| `index.html#mode=reassemble&step=256` | 合回第 256 步，装回第九环 |

## 构建与测试

在仓库根目录使用 Node.js 20 或更高版本运行以下命令。构建和测试只使用内置模块，无需安装依赖。测试可独立运行。Git 会忽略根目录的构建产物 `index.html`。

Use Node.js 20 or later. Tests run directly from source. No package installation or network access is required.

```sh
npm run build
npm test
```

也可以直接执行 `node scripts/build.js` 和 `node --test`。

## 自动发布

每次推送到 `main` 时，GitHub Actions 先运行测试，再构建网页。两步均成功后，工作流为本次推送的提交创建 `build-<运行编号>` Release，并上传 `index.html`。重新运行已发布的任务会保留原有 Release。

## 源码与数据

- `src/template.html` 和 `src/style.css` 定义页面结构和样式。
- `src/geometry.js` 生成四种共享网格，`src/renderer.js` 负责相机投影和 WebGL 绘制。
- `src/motion.js` 还原动作、反向时间线和各零件的姿态，`src/player.js` 管理播放与交互，`src/languages.js` 提供翻译。
- `scripts/animation.js` 生成解法和时长，把两份 CSV 转换成三次 B 样条控制点。`scripts/build.js` 将源码和数据内联到根目录的 `index.html`。
- `test/player.test.js` 检查正反向解法、曲线插值、环与杆的连接、网格和语言选择。

`data/passage_on.csv` 和 `data/passage_off.csv` 分别描述相邻的高一号环在柄和已卸时的过柄轨迹。第九环使用 off 表。每行开头是底板的滑动量和高度，后续各组依次记录环眼位置、圆环的三个旋转角和杆的转角。各组相对当前环的偏移写在表头，角度单位为度。装回时沿同一轨迹反向运动。
