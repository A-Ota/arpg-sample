# AGENTS.md

## プロジェクト

見下ろし型 2D アクション RPG のリポジトリ。Vue 2、Vue CLI 4、TypeScript 5.9、PixiJS 8 を使用する。タイルマップは `@pixi/tilemap` 5、効果音は `@pixi/sound` 6。

## 開発と確認

- 依存関係は `package-lock.json` に従い `npm ci` で導入する。
- `node-sass` 4 系は Node.js のバージョンに依存する。既存のローカル環境は Node.js 14.21.3 / npm 6.14.18。インストールやビルドに失敗したら、まず Node.js のバージョンとネイティブバインディングを確認する。
- `npm run serve` で開発サーバーを起動する。既定 URL は `http://127.0.0.1:8081/arpg-sample/`。Vue Router はハッシュルーティングを使うため、個別の画面は `/arpg-sample/#/stage/7` のように開く。
- `npm run build` で本番用の成果物を `dist/` に生成する。型エラーなしで通り、出力される警告はアセットサイズの 2 件だけ。型エラーが出たら変更箇所を確認する。
  - `tsconfig.json` の `target` は `es2020`、`useDefineForClassFields` は `false`。Vue CLI 4 の Babel が `static { }` ブロックを解釈できず、クラスフィールドの出力も TS 4 と揃えるため、変えない。
- `npm run deploy` は `dist/` を GitHub Pages に公開する操作なので、公開を依頼されたときに実行する。
- `npm run lint -- --no-fix` でソースを書き換えずに lint を実行できる。エラーは 0 件で、`any` や戻り値の型の省略などの警告は残っている。`--no-fix` を付けないと自動修正でソースが書き換わる。lint は eslint 6 と `@typescript-eslint` 4 を使う。`npm run test:unit` で `tests/unit/` の Jest テストを実行する。ゲームの変更は対象ルートを開き、変更に関係する操作や表示を確認する。

## 依頼から編集箇所を探す

| 対象 | 参照先 |
| --- | --- |
| アプリ起動と画面遷移 | `src/main.ts`、`src/App.vue`、`src/router/index.ts` |
| `/` → `/title` | `src/View.vue`、`src/scene/TitleScene.vue`、シーン切り替えは `src/scene/Scene.ts` |
| `/controller`、`/camp`、`/shop`、`/result` | `src/scene/` の各 `*Scene.vue` |
| `/stage/:id` | `src/scene/StageScene.vue`、`src/stage/Stage.ts`、マップと初期配置は `src/stage/master/` |
| Pixi の共通部品 | `src/common/`。初期化の `createPixiApp.ts`、FPS 表示の `FpsText.ts`、zIndex で並べ替える `SortableContainer.ts` |

ルートの全件は `src/router/index.ts` で確認する。2D アクションの各シーンは `src/View.vue` の子ルートで、画面を切り替えても `src/scene/Overlay.vue` の幕は残る。

- **2D アクション**は `src/DESIGN.md` に戦闘とマップの設計メモがある。入力は `src/useInputManager.ts` が担当する。入力を変更するときは、毎フレームの `enterUpdate()` → `Stage.update()` → `leaveUpdate(advanced)` の順序を保ち、入力を読む側も確認する。

## 変更時の注意

- `vue.config.js` の `publicPath` は `/arpg-sample/`。 `public/images/` や `public/sounds/` の素材を URL で読み込むときは、この配信パスを含める。スプライトシートを差し替える場合は JSON と対応する画像の両方を確認する。
- `src/main.ts` で Vue 2 向けの `@vue/composition-api` を読み込んでいる。使用する API は既存の Vue 2 / PixiJS 8 のバージョンに合わせる。PixiJS 5 の書き方（`new Application(opts)`、`Loader`、`beginFill`、`interactive`、pixi-layers の `zOrder` など）は使わない。
- Pixi アプリは `src/common/createPixiApp.ts` で作る（`await` が必要。WebGL、`nearest`、devicePixelRatio を既定にする）。テンプレートの `<canvas>` に描く `src/scene/Overlay.vue` は `new Application()` → `await app.init({ canvas, ... })` で作る。ルートを離れるときに `app.destroy()` し、`init` や読み込みの完了前に離れた場合は後続の処理を止める。
- `Sprite.from(URL)` / `Texture.from(URL)` は `Assets` のキャッシュを引くだけ。URL で使う画像は先に `Assets.load` する。ステージ用は `StageMasterBase.resourceUrls()`、装備用は各装備の `sheets` / `textures` に追加する。
- ticker のコールバックの引数は `Ticker` なので、`ticker.deltaTime` や `ticker.elapsedMS` を使う。
- Pixi オブジェクトを Vue の `data` に入れると深いリアクティブ化の対象になる。新しく持たせる場合は `mounted` 内のローカル変数などで保持する。

## ゲーム変更の動作確認

- **画面と入力**：対象のハッシュ URL を直接開き、報告された操作を再現する。移動入力なら押す・押し続ける・離すまで確認する。
- **更新処理とイベント**：ticker や入力リスナーを変更したら、別ルートへ移動してから元の画面へ戻る。再訪後も一度の入力に対して一度だけ反応することを確かめる。
- **素材の読み込み**：画像や音声を変更したら、実際にそれを使う場面でブラウザの Network を開く。404 の場合はリクエスト URL の配信パス、ファイル名の大文字小文字、スプライトシート JSON が参照する画像名を照合する。
- 確認結果には対象ルート、試した操作、観察した結果を記す。ビルドエラーで画面確認まで進めなかった場合は、失敗したコマンドとエラー箇所を残す。
