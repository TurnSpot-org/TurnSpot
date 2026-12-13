<div align="center">

<a href="https://turnspot.org/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icon-dark-default.svg">
    <img src="icon-light.svg" alt="TurnSpot" width="72" height="72">
  </picture>
</a>

<h1>TurnSpot</h1>

<p>A community for discovering and showcasing indie open-source projects</p>

<p><a href="README.md">简体中文</a> · <b>English</b> · <a href="README.ja.md">日本語</a></p>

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
  <img alt="TurnSpot home page" src="docs/screenshot-light.png">
</picture>

## Features

- **Discover**: filter by tag and date range; weekly / monthly / yearly / all-time rankings; command-palette search (`/` or `⌘K`) with `tag:` `author:` `lang:` `stars:>500` syntax
- **Create**: import projects from GitHub or write articles, with a Markdown editor, live card preview, and local drafts
- **Community**: comments, favorites, follows, and user levels; embeddable "Featured on TurnSpot" badges for project READMEs
- **Moderation**: submission review, scheduling, user and comment management
- **Experience**: light / dark / system themes with no flash on load; Chinese / English / Japanese UI; mobile bottom sheets; respects `prefers-reduced-motion`

## Tech Stack

Vue 3 · TypeScript · Vite · markdown-it, styled with the GitHub Primer palette and no UI framework.

## Development

Requires Node.js 22+.

```bash
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # type check + production build (to dist/)
npm run typecheck  # type check only
```

> [!NOTE]
> The API lives in a separate private repository. In development, Vite proxies `/api` to `http://127.0.0.1:8787`; set `API_PORT` to use a different port. Without the backend the UI loads, but data requests fail.

## Project Structure

```
src/
  views/        pages: article, profile, submit, settings, admin, auth, legal
  components/   shared components, plus header/ submit/ settings/ admin/ modules
  composables/  routing, account, theme, project data, and more
  utils/        search syntax parser, dates, local storage
  legal/        privacy policy and terms (Markdown, three languages)
  styles/       Primer palette and styles
  i18n.ts       UI strings
shared/         validation rules and region data shared with the backend
```

## Contributing

Bug reports and suggestions are welcome in [Issues](https://github.com/TurnSpot-org/TurnSpot/issues). Please run `npm run build` before opening a PR to make sure type checks pass.

## License

Code is released under the [MIT](LICENSE) license. The TurnSpot name and logo are not covered by this license.

Third-party assets:

- Apple, Android, Windows, Linux, and WeChat logos in platform tags are from [Simple Icons](https://simpleicons.org) (CC0); trademarks belong to their respective owners.
- The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) license.
