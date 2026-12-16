# 青看板ジェネレーター

北海道の道路案内標識をモデルに、ブラウザーで青看板を作成できる無料の道路標識ジェネレーターです。地名や矢印を組み合わせ、完成した道路標識をSVGで保存できます。

**[青看板ジェネレーターを開く](https://htt1230.github.io/aokan-generator.github.io/)**

Aokan Generator is a free Japanese road sign generator for creating and exporting guide signs as SVG.

![北海道の交差点案内標識を編集している青看板ジェネレーターの画面](./assets/aokan-editor.png)

## 主な機能

- 108系の交差点案内、106-Aの方面・距離案内、114系の著名地点など、寸法図をもとにした作例
- 地名・ローマ字・距離・矢印の編集と、国道・道道の路線番号の配置
- 白紙からの作成、板面寸法や文字サイズ・字間の調整、寸法図や写真の重ね合わせ
- 完成した道路案内標識のSVG保存
- バス停標識の作成とPNG保存（ソースの `index-bus.html`）

## 使い方

1. 「新規作成」でテンプレートか白紙を選びます。
2. プレビュー上の文字や図形を選び、地名や路線番号を差し替えます。必要ならツールから道路線や矢印を追加します。
3. 「SVGを保存」を押します。

## サイト管理者向けの検索登録手順

### Google Search Console

1. [Google Search Console](https://search.google.com/search-console/) で **URLプレフィックス** プロパティを選び、`https://htt1230.github.io/aokan-generator.github.io/` を入力します。
2. **HTMLファイル**での確認を選び、発行された確認ファイルを公開ソースのルート（`index.html` と同じ位置）に置きます。GitHub Pagesに反映されたら、指定されたURLがHTTP `200` を返すことを確認し、Search Consoleで「確認」を押します。[所有権の確認手順](https://support.google.com/webmasters/answer/9008080?hl=ja)
3. 「サイトマップ」で `sitemap.xml` を送信します。「URL検査」でトップページの正規URLを検査し、必要なら「インデックス登録をリクエスト」を押します。[サイトマップの送信](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=ja) ・ [URLの再クロールを依頼する](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl?hl=ja)

### Bing Webmaster Tools

1. [Bing Webmaster Tools](https://www.bing.com/webmasters/) で **Google Search Consoleからインポート** を選び、確認済みの同じプロパティを選択します。手動で追加する場合は、トップページの正規URLを入力し、Bingが発行する確認ファイルを公開ソースのルートに置いて確認します。[サイトの追加と確認](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b)
2. 「サイトマップ」で `https://htt1230.github.io/aokan-generator.github.io/sitemap.xml` が登録されていることを確認し、一覧になければ送信します。

### robots.txt と正規URL

GitHub Pagesの公開先は `htt1230.github.io` のサブディレクトリです。クローラーが参照するファイルは `https://htt1230.github.io/robots.txt` です。ドメインルートも管理できる場合は、そのサイトの既存ルールを確認し、次の1行を追加できます。このプロジェクトの直下には配置せず、Search ConsoleとBingでサイトマップを送信します。[robots.txtの配置範囲](https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt?hl=ja)

```text
Sitemap: https://htt1230.github.io/aokan-generator.github.io/sitemap.xml
```

トップページの正規URLは末尾スラッシュ付きです。GitHub Pagesが `index.html` を直接返す場合も、HTMLの `canonical` とサイトマップは末尾スラッシュ付きのURLを指定します。バス停ページは公開先で `200` が確認できてからサイトマップに追加してください。

## Lighthouse計測

Lighthouse 12.8.2のモバイル設定で、同じローカル静的サーバーから実装前後のトップページを計測しました。

| 項目 | 実装前 | 実装後 |
| --- | ---: | ---: |
| SEO | 91 | 100 |
| パフォーマンス | 97 | 100 |
| アクセシビリティ | 100 | 100 |
| ベストプラクティス | 96 | 100 |
| LCP | 1.64秒 | 1.51秒 |
| CLS | 0 | 0 |
| TBT | 190 ms | 61 ms |
| 初回表示時の転送量 | 3,998 KiB | 401 KiB |

公開後の実利用データ（INPを含む）は Search Console のウェブに関する主な指標で確認できます。
