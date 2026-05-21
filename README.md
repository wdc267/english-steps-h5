# englishsteps-h5

## 项目简介

`englishsteps-h5` 是一个基于 Vue 3 + Vite 的移动端单词学习应用，展示了《新概念英语第一册》词汇学习场景。项目支持：

- 课时列表切换
- 单词学习与答案查看
- 朗读单词与浏览器语音回退
- 听写模式自动循环播放
- 本地进度保存（`localStorage`）

![alt text](image.png)
## 技术栈

- Vue 3
- Vite
- Pinia
- Vue Router
- JavaScript ES 模块

## 系统要求

- Node.js 20.19.0 或 >= 22.12.0
- npm
- 现代浏览器（Chromium / Firefox / Safari）

## 运行与构建

安装依赖：

```sh
npm install
```

开发模式：

```sh
npm run dev
```

生成生产包：

```sh
npm run build
```

本地预览生产包：

```sh
npm run preview
```

## 主要功能

- 显示总课时、总单词、已学单词和学习进度
- 单词卡片显示词性、音标和翻译
- 查看答案并标记为已学
- 朗读当前单词，优先使用 `/tts` 接口；若失败则回退到浏览器 `speechSynthesis`
- 听写模式自动切换单词并倒计时
- 单词列表支持快速切换
- 已学习单词会在列表中高亮显示

## 项目结构

- `index.html`：入口 HTML
- `src/main.js`：应用入口，注册 Pinia 和 Router
- `src/App.vue`：核心页面逻辑与界面
- `src/router/index.js`：Vue Router 配置
- `src/stores/counter.js`：Pinia 示例状态管理
- `src/data/data.json`：词汇数据源
- `package.json`：依赖与脚本配置

## 运行提示

- 若浏览器不支持远程 `tts` 播放，应用会自动切换到浏览器内置语音合成
- 本地学习进度会保存在 `localStorage`，刷新页面后可继续

## 未来扩展建议

- 增加路由页面和课程详情
- 引入更多书籍或单词数据
- 支持用户自定义词汇本和复习计划
- 添加考试模式和记忆曲线
