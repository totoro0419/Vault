# Vault アプリ保守メモ

## 起動と検証

Node.js 22以降で `npm test`、`npm run build`、`npm run serve` を実行します。ブラウザーで `http://127.0.0.1:4173/` を開きます。依存パッケージやバックエンドは不要です。

`dist/` をHTTPSの静的ホストに配置すると公開できます。サブパスでも動作します。HTMLと `sw.js` は再検証可能にし、`assets/<版>/` は長期キャッシュできます。

検証教材は `tests/fixture.mjs` にあります。`node scripts/build.mjs --fixture` で `.vault-test/` を作り、`node scripts/serve.mjs .vault-test 4174` で起動します。通常の `dist/` には入りません。通常版と検証版を両方起動し、PlaywrightとChromiumが利用できる環境で `node tests/browser.mjs` を実行すると、操作・保存・オフライン・画面幅を検証できます。Chromiumの実行パスは `CHROMIUM_PATH` で変更できます。

## 正式教材の接続

アプリは `data/wordlist.txt` と `data/basic_wordlist.txt` から番号と見出し語を読み込みます。本編の番号は行番号、基礎編はタブ区切りの明示番号です。IDは `main:1` と `basic:1` のように区分と番号を結合します。学習記録はこのIDを参照するため、割り当てた番号を維持してください。

教材制作側の正式スキーマが決まるまで、公開可能な語を `data/vault-lessons.json` に次の形で出力します。`schemaVersion: 1` と、更新ごとに変える `contentVersion`、`words` 配列が必要です。制作中の語は配列から省くと、アプリが「教材制作中」と表示します。正式スキーマ確定後に変換を置く場所は `app/src/catalog.js` の `adaptContent` です。ビルド時にも同じ変換を通し、元リストと照合します。

| 項目 | 形式 |
| --- | --- |
| `id`、`book`、`number`、`headword` | 必須。元リストのID・区分・番号・表記と完全一致 |
| `core`、`senses` | 必須。コアイメージと1件以上の語義 |
| `pronunciations`、`forms` | 任意。空でない文字列の配列 |
| `translations` | 任意。訳語の配列。構造化した強調も指定可 |
| `origin`、`meaning` | 任意。語源・意味の広がり |
| `senses[].meaning` | 必須。語義の文字列 |
| 語義の `pos`、`pattern`、`relation`、`note` | 任意。品詞、構文、コアとの関係、補足 |
| 語義の `children`、`examples` | 任意。下位語義・例文の配列。件数制限なし |
| 例文の `en`、`ja`、`explanation` | 例文があればすべて必須。`pattern`（構文）・`note`（補足）は任意 |
| `synonyms`、`antonyms`、`derivatives`、`relatives` | 任意。`{ "term": "...", "note": "..." }` の配列。`note` は省略可 |

`core`、`origin`、`meaning`、語義の関係・補足、例文の3項目と補足、関連語の補足、訳語は、文字列または `[{ "text": "通常部分" }, { "text": "強調部分", "highlight": true }]` で記述できます。強調属性を穴埋めと赤シートに使います。各語に明示訳がなければ、出題の訳は語義の `meaning` から取得します。

出題は、指定条件に合い、その形式に必要な教材がある語に限ります。例文穴埋めでは1語の該当例文を順に出題し、最も低かった自己評価をその語の評価として記録します。

## 保存と更新

IndexedDBに設定、レベル、ブックマーク、周回履歴、中断中の学習、閲覧位置を保存します。設定からJSONを書き出して別の端末・URLに移せます。発音には端末の英語音声を使います。オフラインの発音は端末内の音声に依存します。

Service Workerは版ごとにアプリと教材を一括保存します。新しい版を全部取得してから切り替え、取得失敗時は既存の版を利用します。教材更新後も同じIDの記録を引き継ぎます。教材の出典は `data/SOURCES.md` と各制作資料で管理してください。

## コアイメージ・意味分類の先行接続

`content/semantic-classification-v1/words.json` と `taxonomy.json` は分類制作ブランチの確定版をそのまま接続する。全3,016語を元リストと照合し、未制作教材は `stage: 'core-only'`、`senses: []` として配信する。コアイメージを訳語・語義として扱わない。完成教材が追加された場合は優先して表示する。意味分類は主分類の順序を使い、空分類は表示しない。小辞は品詞直下。基礎編・本編の番号と学習記録IDは不変。分類と番号順は併存する。コアイメージ学習は利用可能だが、語義・例文が必要な形式は未収録語を出題しない。
