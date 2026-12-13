<div align="center">

<a href="https://turnspot.org/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="icon-dark-default.svg">
    <img src="icon-light.svg" alt="TurnSpot" width="72" height="72">
  </picture>
</a>

<h1>TurnSpot</h1>

<p>インディーのオープンソースプロジェクトを発見・紹介するコミュニティ</p>

<p><a href="README.md">简体中文</a> · <a href="README.en.md">English</a> · <b>日本語</b></p>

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
  <img alt="TurnSpot ホーム画面" src="docs/screenshot-light.png">
</picture>

## 機能

- **発見**：タグと期間で絞り込み、週間 / 月間 / 年間 / 総合ランキング；コマンドパレット検索（`/` または `⌘K`）で `tag:` `author:` `lang:` `stars:>500` などの構文に対応
- **投稿**：GitHub からプロジェクトをインポート、または記事を執筆。Markdown エディタ、カードのリアルタイムプレビュー、下書きのローカル保存
- **コミュニティ**：コメント、お気に入り、フォロー、ユーザーレベル；README に埋め込める「Featured on TurnSpot」バッジ
- **管理**：投稿審査、掲載スケジュール、ユーザーとコメントの管理
- **体験**：ライト / ダーク / システム連動テーマ（初回描画のちらつきなし）；中国語 / 英語 / 日本語 UI；モバイル用ボトムシート；`prefers-reduced-motion` に対応

## 技術スタック

Vue 3 · TypeScript · Vite · markdown-it。GitHub Primer のカラーパレットを使用し、UI フレームワークには依存していません。

## 開発

Node.js 22 以上が必要です。

```bash
npm install
npm run dev        # 開発サーバー http://localhost:5173
npm run build      # 型チェック + 本番ビルド（dist/ に出力）
npm run typecheck  # 型チェックのみ
```

> [!NOTE]
> API は別のプライベートリポジトリで管理されています。開発時、Vite は `/api` を `http://127.0.0.1:8787` にプロキシします。ポートは環境変数 `API_PORT` で変更できます。バックエンドがない場合、画面は表示されますがデータの取得は失敗します。

## ディレクトリ構成

```
src/
  views/        ページ：記事、プロフィール、投稿、設定、管理画面、ログイン・登録、規約
  components/   共通コンポーネント、および header/ submit/ settings/ admin/ モジュール
  composables/  ルーティング、アカウント、テーマ、プロジェクトデータなど
  utils/        検索構文パーサー、日付、ローカルストレージ
  legal/        プライバシーポリシーと利用規約（3 言語の Markdown）
  styles/       Primer パレットとスタイル
  i18n.ts       UI 文言
shared/         バックエンドと共有する検証ルールと地域データ
```

## コントリビュート

不具合の報告や提案は [Issues](https://github.com/TurnSpot-org/TurnSpot/issues) へお寄せください。PR を送る前に `npm run build` を実行し、型チェックが通ることを確認してください。

## ライセンス

コードは [MIT](LICENSE) ライセンスで公開しています。TurnSpot の名称とロゴは本ライセンスの対象外です。

サードパーティ素材：

- プラットフォームタグの Apple、Android、Windows、Linux、WeChat のロゴは [Simple Icons](https://simpleicons.org)（CC0）によるもので、商標は各所有者に帰属します。
- Android ロボットは Google が作成・共有した作品を [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ライセンスに基づいて使用しています。
