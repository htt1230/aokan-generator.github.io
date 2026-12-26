# 道路看板工房

北海道の道路案内標識をモデルに、ブラウザーで青看板を作成できる無料の道路標識ジェネレーターです。地名や矢印を組み合わせ、完成した道路標識をSVGで保存できます。

**[道路看板工房を開く](https://htt1230.github.io/aokan-generator.github.io/)**

Aokan Generator is a free Japanese road sign generator for creating and exporting guide signs as SVG.

![北海道の交差点案内標識を編集している青看板ジェネレーターの画面](./assets/aokan-editor.png)

## 主な機能

- 108系の交差点案内、106-Aの方面・距離案内、114系の著名地点など、寸法図をもとにした作例
- 地名・ローマ字・距離・矢印の編集と、国道・道道の路線番号の配置
- 白紙からの作成、板面寸法や文字サイズ・字間の調整、寸法図や写真の重ね合わせ
- ブラウザーへの作品保存、SVGとサイズ指定のPNG書き出し
- バス停標識の作成とPNG保存（ソースの `index-bus.html`）

## 使い方

1. 「新規作成」でテンプレートか白紙を選びます。
2. 板面の文字や図形を選び、設定パネルで編集します。文字はダブルクリックで入力欄に移れます。
3. 部品を検索して選び、置きたい場所をクリックします。道路や矢印は始点から終点までドラッグします。配置を終えるには「終了」か Esc を使います。
4. 「作品を保存」で同じブラウザーの「保存済み」から再編集できます。画像にするには「書き出し」で SVG または PNG を選びます。

ホイールで拡大・縮小、スペースを押しながらドラッグすると表示範囲を移動できます。Shift＋クリックで複数選択、Ctrl＋D で複製できます。スマートフォンでは画面下から「部品」「編集」「レイヤー」「板面」を切り替えます。

## 作成した看板の利用

道路看板工房で作成した看板は、個人利用・商用利用を問わず、加工・公開・再配布できます。道路看板工房のクレジット表記は任意です。追加した画像やロゴなどの第三者素材には、それぞれの利用条件が適用されます。

## トップ画面の看板

看板のSVGを `assets/kanbans/` に置き、ファイル名を [index.json](./assets/kanbans/index.json) の配列に追加します。SVGには板面全体の `viewBox` が必要です。トップ画面では一覧からランダムに1枚を選び、回転するたびに別の看板に切り替えます。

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
