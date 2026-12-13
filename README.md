<div align="center">

<a href="https://turnspot.org/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icon-dark-default.svg">
    <img src="icon-light.svg" alt="TurnSpot" width="72" height="72">
  </picture>
</a>

<h1>TurnSpot · 启源社区</h1>

<p>发现与展示独立开源项目的社区</p>

<p><b>简体中文</b> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a></p>

<a href="https://turnspot.org/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://turnspot.org/api/badge/TurnSpot-org/TurnSpot?theme=dark">
    <img alt="Featured on TurnSpot" src="https://turnspot.org/api/badge/TurnSpot-org/TurnSpot" height="54">
  </picture>
</a>

<p>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white">
</p>

<p><a href="https://turnspot.org/"><b>turnspot.org</b></a></p>

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img alt="TurnSpot 首页截图" src="docs/screenshot-light.png">
</picture>

## 功能

- **浏览与发现**：按标签和日期区间筛选，周 / 月 / 年 / 总榜；命令面板搜索（`/` 或 `⌘K`），支持 `tag:` `author:` `lang:` `stars:>500` 等语法
- **创作**：从 GitHub 导入项目或撰写文章，Markdown 编辑与卡片实时预览，草稿本地保存
- **社区**：评论、收藏、关注、用户等级；项目可生成“Featured on TurnSpot”徽章嵌入 README
- **体验**：浅色 / 深色 / 跟随系统主题（首帧无闪烁）；中 / 英 / 日三语；移动端底部面板；遵循 `prefers-reduced-motion`

## 技术栈

Vue 3 · TypeScript · Vite · markdown-it，样式基于 GitHub Primer 色板，无 UI 框架依赖。

## 本地开发

需要 Node.js 22+。

```bash
npm install
npm run dev        # 开发服务器 http://localhost:5173
npm run build      # 类型检查 + 生产构建（输出到 dist/）
npm run typecheck  # 仅类型检查
```

> [!NOTE]
> 后端 API 位于独立的私有仓库。开发时 Vite 会把 `/api` 代理到 `http://127.0.0.1:8787`，可用 `API_PORT` 环境变量修改端口。没有后端时页面可以打开，但数据请求会失败。

## 目录结构

```
src/
  views/        页面：文章、个人主页、投稿、设置、管理后台、登录注册、法律条款
  components/   通用组件，以及 header/ submit/ settings/ admin/ 子模块
  composables/  路由、账号、主题、项目数据等组合式函数
  utils/        搜索语法解析、日期、本地存储
  legal/        隐私政策与服务条款（三语 Markdown）
  styles/       Primer 色板与样式
  i18n.ts       界面文案
shared/         前后端共用的校验规则与地区数据
```

## 参与贡献

欢迎通过 [Issues](https://github.com/TurnSpot-org/TurnSpot/issues) 反馈问题或提出建议。提交 PR 前请先运行 `npm run build`，确保类型检查通过。

## 许可证

代码以 [MIT](LICENSE) 许可证发布。TurnSpot 名称与 Logo 不在此许可范围内。

第三方素材：

- 平台标签中的 Apple、Android、Windows、Linux、WeChat 标志取自 [Simple Icons](https://simpleicons.org)（CC0），商标归各自所有者。
- Android 机器人由 Google 创作并共享，依据 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 许可使用。
