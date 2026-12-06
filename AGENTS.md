# AGENTS.md

## プロジェクト

見下ろし型 2D アクション RPG の試作と、ブラウザゲーム「みかん」を収録するリポジトリ。Vue 2、Vue CLI 4、TypeScript、PixiJS 5 を使用する。

## 開発と確認

- 依存関係は `package-lock.json` に従い `npm ci` で導入する。インストール時に `postinstall` が `patches/pixi-layers+0.3.1.patch` を適用する。
- `node-sass` 4 系は Node.js のバージョンに依存する。既存のローカル環境は Node.js 14.21.3 / npm 6.14.18。インストールやビルドに失敗したら、まず Node.js のバージョンとネイティブバインディングを確認する。
- `npm run serve` で開発サーバーを起動する。既定 URL は `http://127.0.0.1:8081/arpg-sample/`。Vue Router はハッシュルーティングを使うため、個別の画面は `/arpg-sample/#/stages/003` のように開く。
- `npm run build` で本番用の成果物を `dist/` に生成する。このファイル作成時点の作業ツリーでは、`src/game/02/useInputManager.ts` や `src/stages/017/Field.ts` の型エラーでビルドが失敗した。変更後に同じエラーが出た場合は、変更前との差分を確認する。
- `npm run deploy` は `dist/` を GitHub Pages に公開する操作なので、公開を依頼されたときに実行する。
- `npm run lint -- --no-fix` でソースを書き換えずに lint を実行できる。 `npm run test:unit` は Jest 用。現時点ではテストファイルがないため、ゲームの変更は対象ルートを開き、変更に関係する操作や表示を確認する。

## 依頼から編集箇所を探す

| 対象 | 参照先 |
| --- | --- |
| アプリ起動と画面遷移 | `src/main.ts`、`src/App.vue`、`src/router/index.ts` |
| `/` → `/mikan` | `src/mikan/View.vue`、`TitleScene.ts`、`StageScene.ts` |
| `/stages/*` の RPG 試作 | `src/stages/<番号>/` のルートコンポーネント。多くは `View.vue`、016 と 017 は `AppView.vue` |
| `/list` の試作一覧（001〜006） | `src/views/ListPage.vue` |
| `/game/01` と `/game/02` | `src/game/01/View.vue` と `src/game/02/View.vue`。02 のゲーム処理は `Game.ts`、入力は `useInputManager.ts` |
| Vuex とタイル描画 | `src/store/` と `src/pixi-tilemap/` |

ルートの全件は `src/router/index.ts` で確認する。旧 URL の `/top` は `/stages/001` に転送される。016 は `AppView.vue` の下に `title` と `home` の子ルートを持つため、片方の画面だけに関わる変更は対応する `TitleView.vue` または `HomeView.vue` から追う。

- **みかん**：`View.vue` が Pixi アプリを作り、最初に `TitleScene` を表示する。遊び方は `TutorialModal.ts`、プレイ開始後の処理は `StageScene.ts` を参照する。効果音の登録は `TitleScene.ts` にある。
- **ゲーム 02**：`View.vue` がプレイヤーの `Actor` に外見の `SimpleAppearance` と操作の `PlayerRoutine` を渡す。入力を変更するときは、毎フレームの `enterUpdate()` → `game.update(delta)` → `leaveUpdate()` の順序を保ち、入力を読む側も確認する。

## 変更時の注意

- 番号付きの試作はそれぞれ個別にルーティングされる。似た実装が複数あっても、対象の画面をルーターで特定してから編集する。
- `vue.config.js` の `publicPath` は `/arpg-sample/`。 `public/images/` や `public/sounds/` の素材を URL で読み込むときは、この配信パスを含める。スプライトシートを差し替える場合は JSON と対応する画像の両方を確認する。
- `src/main.ts` で Vue 2 向けの `@vue/composition-api` と `pixi-layers` を読み込んでいる。使用する API は既存の Vue / PixiJS のバージョンに合わせる。

## ゲーム変更の動作確認

- **画面と入力**：対象のハッシュ URL を直接開き、報告された操作を再現する。「みかん」のプレイ中の変更ならタイトルから開始して該当操作まで試す。移動入力なら押す・押し続ける・離すまで確認する。
- **更新処理とイベント**：ticker や入力リスナーを変更したら、別ルートへ移動してから元の画面へ戻る。再訪後も一度の入力に対して一度だけ反応することを確かめる。
- **素材の読み込み**：画像や音声を変更したら、実際にそれを使う場面でブラウザの Network を開く。404 の場合はリクエスト URL の配信パス、ファイル名の大文字小文字、スプライトシート JSON が参照する画像名を照合する。
- 確認結果には対象ルート、試した操作、観察した結果を記す。ビルドエラーで画面確認まで進めなかった場合は、失敗したコマンドとエラー箇所を残す。
