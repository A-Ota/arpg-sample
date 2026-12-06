# PixiJS 8 移行 TODO

作業ブランチ: `feature/pixi8-all`（main から作成）
参照ブランチ: `feature/pixi8`（stage/001 のみ移行済み。`git show feature/pixi8:vue-app/...` で参照）

## 方針

- 段階ごとにコミットする。下の「フェーズ」1 つを 1〜数コミットの単位にする。
- フェーズ 0 で依存関係を v8 に上げた時点で、未移行のルートは型エラーや実行時エラーになる。途中のコミットでは `npm run build` が通らない前提で進め、main へのマージは全フェーズの完了後に行う。
  - 各フェーズでは、そのフェーズで移行したファイルにエラーが残っていないことを確認する（`npm run build` の出力を対象パスで絞り込む）。
- 共通の置き換え（FPS 表示、zOrder ソート、初期化）は先に共通部品を作り、各ステージから使う。
- ファイル削除は Claude 側では行わない。削除が必要なものは「ユーザー作業」として列挙する。
- 進め方：フェーズ 0 から順に進める。完了した項目はこのファイルのチェックボックスを `[x]` にし、フェーズごとにコミットする。作業中に分かった注意点も該当フェーズの下に追記する。

## 決定事項

- **タイルマップ**：自前の `src/pixi-tilemap/` をやめ、`@pixi/tilemap` v5 系に置き換える（v5.x が PixiJS v8 対応。最新は 5.0.2、peer は `pixi.js >=8.5.0`）。
  - `CompositeRectTileLayer` → `CompositeTilemap`、`addFrame(tex, x, y)` → `tile(tex, x, y)`（`addFrame` / `addRect` は非推奨として残っている）
  - `tileAnimX(offset, count)` / `tileAnimY` はそのまま使える
  - フレーム送り：`renderer.plugins.tilemap.tileAnim[0] = frame` → `renderer.renderPipes.tilemap.tileAnim[0] = frame`（`CompositeTilemap.tileAnim` を設定すればそちらが優先される）
- **pixi-ease**：v4.0.0 が `pixi.js ^8` を peer にしているので、v4 に上げて継続する。使っている API は `ease.add` / `ease.removeEase` / `Easing`。v3 との差分を確認する。
- **@pixi/sound**：feature/pixi8 と同じく v6 系（ロック 6.0.1）。使っている API は `sound.add` / `sound.play`。
- **ディレクトリ構成**：`vue-app/` への移動はしない。ルート構成のまま移行する。feature/pixi8 のファイルを参照するときは、パスの `vue-app/` を読み替える。
- **レンダラー**：当面は WebGL にする。共通の初期化で `preference: 'webgl'` に統一し、みかんのフィルターは `GlProgram` だけで書く（WGSL / `GpuProgram` 版は作らない）。feature/pixi8 の 001 にある `preference: 'webgpu'` とレンダラー種別の `console.log` は移植しない。WebGPU 対応は後日の別作業とする（`@pixi/tilemap` v5 は WebGPU にも対応している）。

## v5 → v8 置き換え早見表（各フェーズ共通）

> PixiJS 公式の v8 移行ガイド（Context7 `/pixijs/pixijs`、v8.22.0 のドキュメント）で確認済み。

| v5 | v8 |
| --- | --- |
| `new PIXI.Application(opts)` | `new PIXI.Application()` → `await app.init(opts)`。コンストラクタに渡した options は無視される。`mounted` を `async` にする |
| `app.view` | `app.canvas` |
| `PIXI.settings.RESOLUTION` | `init({ resolution, autoDensity: true })`、または `AbstractRenderer.defaultOptions.resolution`。`settings` は廃止 |
| `PIXI.settings.SCALE_MODE = SCALE_MODES.NEAREST` | 文字列 `'nearest'`。テクスチャごとに `texture.source.scaleMode = 'nearest'`、まとめて設定するなら `TextureSource.defaultOptions.scaleMode = 'nearest'`（読み込み前に設定する） |
| `PIXI.Loader.shared.reset().add(url).load(cb)` / `resources[url].spritesheet` | `const sheet = await PIXI.Assets.load(url)`。JSON から Spritesheet が返り、`sheet.textures` / `sheet.animations` を使う |
| `g.beginFill(c).drawRect(...).endFill()` | `g.rect(...).fill(c)`（形状 → 塗りの順） |
| `g.lineStyle(w, c)` | 形状の後に `.stroke({ width: w, color: c })` |
| `interactive = true` / `buttonMode = true` | `eventMode = 'static'` / `cursor = 'pointer'` |
| `new PIXI.Text(text, style)` | `new PIXI.Text({ text, style })` |
| `ticker.add((delta) => ...)` | `ticker.add((ticker) => ticker.deltaTime ...)`。v5 の書き方もコンパイルは通るが、引数は Ticker オブジェクトなので計算結果が `NaN` になる |
| `cacheAsBitmap = true` | `cacheAsTexture(true)`。destroy 前に `cacheAsTexture(false)` する |
| `PIXI.DisplayObject` | `PIXI.Container` |
| `ParticleContainer` に Sprite を `addChild` | v8 では例外になる。`new Particle(texture)` を `addParticle` で追加する。AnimatedSprite や zIndex ソートは使えない |
| `new PIXI.Filter(vert, frag, uniforms)` | `new PIXI.Filter({ glProgram: GlProgram.from({ vertex, fragment }), resources: { xxxUniforms: { uTime: { value: 0, type: 'f32' } } } })`。uniform は型付きでグループ化し、テクスチャは resources に入れる。シェーダー本体も v8 の形式に合わせる |
| pixi-layers の `zOrder` / `parentGroup` / `display.Stage` / `display.Layer` | 同じコンテナ内の並べ替えは `sortableChildren = true` ＋ `zIndex`。シーングラフと別の描画順が必要なら `RenderLayer`（`attach` / `detach` で登録。`sortableChildren` と `sortFunction` を指定できる） |

- 再訪時：`Assets` はキャッシュを返すため、v5 の `Loader.reset()` に頼っていた処理は見直す。破棄したい場合は、表示オブジェクトを destroy してから `Assets.unload(url)` する。ルートを離れるときに `app.destroy()` が呼ばれているかも確認する。

## フェーズ

### フェーズ 0：基盤

- [x] `package.json`
  - `pixi.js` を `^8`（feature/pixi8 のロックは 8.16.0。`@pixi/tilemap` の要件で 8.5.0 以上）、`@pixi/sound` を `^6`、`pixi-ease` を `^4` に上げる
  - `@pixi/tilemap` `^5` を追加する
  - `@types/pixi.js`、`pixi-layers`、`pixi-fps` を外す
  - `npm install` で `package-lock.json` を更新する
  - 結果：`pixi.js` 8.23.0、`@pixi/sound` 6.0.3、`pixi-ease` 4.0.0、`@pixi/tilemap` 5.0.2 がインストールされた
- [x] `postinstall`（patch-package）の扱いを決める。pixi-layers のパッチが不要になる
  - 決定：`postinstall` スクリプトと devDependencies の `patch-package` を外した。パッチは pixi-layers 用の 1 件だけで、pixi-layers を外すと patch-package がパッチの適用に失敗するため。`patches/` の削除はフェーズ 10 のユーザー作業に入れてある
- [x] `vue.config.js`：feature/pixi8 と同じく、`.mjs` を `javascript/auto` で読むルールと `transpileDependencies` を追加する。`transpileDependencies` には `pixi.js` に加えて `@pixi/tilemap`、`@pixi/sound`、`pixi-ease` も入れる（webpack 4 は新しい構文を解釈できない可能性があるため）
- [x] `src/main.ts`：`import 'pixi-layers'` を削除し、`window.PIXI` への代入を型エラーにならない形にする
  - `src/pixi-global.d.ts` で `Window.PIXI` を宣言した（`as any` は lint で警告になるため）
- [x] TypeScript：現在は 4.1。PixiJS 8 の型定義は TS 5 以上を前提にしている（TS 5 では `@webgpu/types` を自動で取り込む）。以下の順で対処する
  1. TS 4.1 のままビルドが通るか試す（`tsconfig.json` は既に `skipLibCheck: true`。feature/pixi8 も TS 4.1.6 と同じ tsconfig のままだった）。ただし、利用側のコードが参照する pixi の型を TS 4.1 が解釈できないとエラーになる
     - 結果：通らない。`node_modules/pixi.js/lib/**/*.d.ts` で 205 件の構文エラー（`import { type X }` は TS 4.5、インターフェース内の get/set アクセサは TS 4.3 以降が必要）。`skipLibCheck` では構文エラーを回避できない
  2. 通らなければ TS 5 への更新を検討する。`@vue/cli-plugin-typescript` 4.2 と、その下の ts-loader / fork-ts-checker との互換性も確認する
     - 結果：`typescript` を `~5.9.3` に上げた。TS 7 は Go 実装なので ts-loader から使えない。TS 6 は pixi.js の `typesVersions`（`<6.0` で `index.legacy.d.ts` を使う）の境界をまたぐため見送った。TS 5.9 の動作要件は Node.js 14.17 以上で、既存環境の 14.21.3 で動く
     - ts-loader 6.2.2、fork-ts-checker-webpack-plugin 1.6.0、@typescript-eslint 2.34 は TS 5.9 で動いた（ビルドと `vue-cli-service lint` を実行して確認）
  - `moduleResolution: "node"` では `exports` のサブパスを解決できない。ただし今回はサブパスを import しないので影響はない見込み
- 確認：`npm run build` の出力に、`node_modules/pixi.js` などライブラリ由来のエラーがないこと
  - 結果：ライブラリ由来のエラーはない。`npx tsc --noEmit -p .` の出力に `node_modules` のエラーはなく、エラーはすべて src 側の v5 API の使用箇所（約 50 ファイル、後続フェーズで対応する）
  - `npm run build` は、`src/pixi-tilemap/` が import する `@pixi/core` などと `pixi-fps` が見つからないモジュール未解決エラーで止まる（フェーズ 1、4、7、8 で解消する）。vue-cli は構文エラーをモジュール未解決より優先して表示するので、ライブラリの Babel 変換で構文エラーが出ていないことはこの出力から判断できる

**フェーズ 0 で分かった注意点**

- **tsconfig の変更**：TS 5 に合わせて次の 2 点を変えた
  - `target` を `esnext` から `es2020` にした。TS 5 は target が ES2022 以上だと static フィールドを `static { }` ブロックで出力し、Babel 7.12（`@vue/cli-plugin-babel` 4.2）がこの構文を解釈できないため（`src/mikan/filter/OutlineFilter.ts`、`src/stages/015/Character.ts` で失敗した）
  - `useDefineForClassFields: false` を明示した。TS 4.1 と同じクラスフィールドの出力（コンストラクタ内での代入）を保つため
- **npm のキャッシュ**：サンドボックス内では `~/.npm` に書き込めないため、`npm install --cache <scratchpad>/npm-cache` で実行した
- **`.vue` の型チェック**：`npx tsc --noEmit -p .` は `.vue` ファイル内のスクリプトを検査しない。`.vue` の型エラーは、モジュール未解決エラーが解消して `npm run build` の型チェック結果が表示されるようになってから確認する

### フェーズ 1：共通部品

- [x] Pixi 初期化ヘルパー：resolution、scaleMode（`TextureSource.defaultOptions.scaleMode = 'nearest'`）、preference、canvas の追加をまとめる（例：`src/common/createPixiApp.ts`）
  - `src/common/createPixiApp.ts` の `createPixiApp(parent, options?)`。既定は `resolution: devicePixelRatio`、`autoDensity: true`、`preference: 'webgl'`、`scaleMode: 'nearest'`。`options` には `width` / `height` / `backgroundColor` などの `ApplicationOptions` を渡せ、既定値も上書きできる
- [x] FPS 表示：`pixi-fps` の代わりに `PIXI.Text` ベースの部品を作る（例：`src/common/FpsText.ts`。`app.ticker.FPS` を表示する）
  - `new FpsText(ticker?, style?, intervalMS?)`。ticker の既定は `Ticker.shared` なので、ステージでは `app.ticker` を渡す。style の既定は pixi-fps を使っていた箇所と同じ `{ fontSize: 16, fill: '#FFF' }`。500ms ごとに `NN fps` を表示し、destroy 時に ticker から外れる
- [x] zOrder ソート：`SortableParticleContainer`（005）の代わりに、`Container` を継承して同じ `addChildZ` / `sortChildren` を持つ部品を作る（例：`src/common/SortableContainer.ts`）。中身は `sortableChildren = true` ＋ `zIndex` で実装する。v8 の ParticleContainer は Sprite や AnimatedSprite を保持できないため
  - `src/common/SortableContainer.ts`。`addChildZ(child, z)` は `child.zIndex = z` にして追加する。`sortChildren()` は v8 の `Container` 標準のもの（zIndex が変わったときだけ並べ替える。描画時にも自動で並べ替わる）。zIndex が同じ子は追加順を保つ
- [x] 背景用の `ParticleContainer`（`{ uvs: false }` などで静的な Sprite を並べているもの）は、通常の `Container` に置き換える。静的な背景で負荷が問題になるなら `cacheAsTexture(true)` を使う
  - 方針として決定。置き換え自体は各ステージのフェーズで行う（対象：005〜009、999 の `Field.ts`、game 03 の `Field.ts`）
- [ ] 確認：各部品を 001 で表示できること
  - 型チェック（`npx tsc --noEmit -p .` で `src/common` にエラーなし）と `vue-cli-service lint --no-fix src/common` は通過。画面での確認は未実施（フェーズ 2 の 001 移行時にあわせて行う）
  - 001 で使うのは `createPixiApp` だけ。`FpsText` は 004、`SortableContainer` は 005 で使い始めるので、それぞれのフェーズで画面確認する

**フェーズ 1 で分かった注意点**

- **`SortableSprite` は作らない**：v8 では全表示オブジェクトに `zIndex` があるので、`SortableSprite` は通常の `PIXI.Sprite` に、`sprite.zOrder = y` は `sprite.zIndex = y` に置き換える。`(treeSprite as any).zOrder` も `zIndex` にすれば `as any` が不要になる
- **初期化の非同期化**：`createPixiApp` は `await` が必要なので `mounted` を `async` にする。`init` の完了前にルートを離れると、`beforeDestroy` の時点で `pixiApp` が未設定の場合がある。`beforeDestroy` では `pixiApp` の null チェックをする
- **`scaleMode` の設定時期**：`TextureSource.defaultOptions` はグローバルなので、`createPixiApp` の呼び出し後に読み込んだテクスチャに効く。`Assets` のキャッシュに既にあるテクスチャには効かない

### フェーズ 2：stage 001

- [x] feature/pixi8 の `vue-app/src/stages/001/View.vue` の差分を移植する（初期化ヘルパーを使う形に整える）
  - `createPixiApp(el, { width: 320, height: 240 })` で初期化し、`PIXI.settings` を除いた。Loader を `await PIXI.Assets.load()` にした。feature/pixi8 の `preference: 'webgpu'` とレンダラー種別の `console.log` は移植していない
  - 移行前は後片付けがなかったので、`this.$once('hook:beforeDestroy', ...)` で `window.onkeydown` / `onkeyup` を外し、`app.destroy(true, { children: true })` を呼ぶようにした。`init` や `Assets.load` の完了前にルートを離れた場合は、`destroyed` フラグで後続の処理を止める
  - ticker の登録をスプライトシートの読み込み後にした。移行前は、読み込みが終わる前にキーを押すと `this.chara!` が null で例外になったため
  - ticker のコールバックは引数の `ticker.elapsedMS` を使う
- [ ] 確認：`#/stages/001` でキャラクターの表示と移動を確認し、別ルートへ移動してから戻る
  - スクリプト部分を `./tmp` に取り出して `tsc --noEmit` で型チェックし、エラーなし。`vue-cli-service lint --no-fix src/stages/001/View.vue` はエラーなし（警告 11 件は移行前からある `any` と非 null アサーション）。画面での確認は未実施

**フェーズ 2 で分かった注意点**

- **`.vue` の型チェック方法**：`npm run build` はモジュール未解決エラーで止まり、型チェック結果が出ない。それまでの間は `<script lang="ts">` の中身を `./tmp/*.ts` に取り出し、`tsconfig.json` を extends して `src/shims-*.d.ts` と `src/pixi-global.d.ts` を include した tsconfig で `npx tsc --noEmit -p` を実行して確認する
- **Pixi オブジェクトを `data` に置かない**：`Application` を `data` に入れると Vue 2 が深いリアクティブ化を行う。001 では `mounted` 内のローカル変数とクロージャで保持した（`chara` は移行前から `data` にあるので変えていない）

### フェーズ 3：stage 002〜004

- [x] 002、003（Graphics、Loader、settings）
  - 001 と同じ形にした：`createPixiApp(el, { width: 320, height: 240 })`、`await PIXI.Assets.load()`、`$once('hook:beforeDestroy')` でキー入力を外して `app.destroy(true, { children: true })`、`destroyed` フラグで読み込み完了前の離脱に対応する
  - 影の Graphics は `ellipse(0, 28, 16, 10).fill({ color: 0x000000, alpha: 1 })` にした（`lineStyle(0)` は不要になった）
  - ticker の登録をスプライトシートの読み込み後にした（002 は 001 と同じく、読み込み前にキーを押すと例外になっていた）。更新は移行前と同じく 1 描画フレームに 1 回のままにした。001 にある 60FPS 固定の更新ループは入れていない
  - 003 の 2 つのスプライトシートは `Promise.all` でまとめて読み込む
- [x] 004（Character の Graphics、Field の ParticleContainer、pixi-fps）
  - `Field` の `fieldContainer` を `ParticleContainer` から `Container` にした
  - `texture.clone()` の後に `frame` を代入する書き方は v8 では使えない（`Texture.frame` が読み取り専用）。`Field.cutTexture(x, y, w, h)` を追加し、`new PIXI.Texture({ source: this.texture.source, frame })` で切り出す
  - `PIXI.utils.clearTextureCache()` は削除した（`Assets` のキャッシュを使う）
  - `pixiApp` を `data` から外し、`mounted` 内のローカル変数にした。`beforeDestroy` の `pixiApp!.destroy(true)` と `console.log('bdd')` は `$once` の後片付けにまとめた
  - pixi-fps の import を削除した。FPS 表示は移行前からコメントアウトされていたので、`FpsText` で書き直したうえでコメントアウトのままにした。`FpsText` の画面確認は 005 で行う
- [ ] 確認：各ルートで表示、移動、再訪
  - スクリプト部分を `./tmp` に取り出し、`src/stages/004/*.ts` とあわせて `npx tsc --noEmit -p tmp/tsconfig.phase3.json` で型チェックし、エラーなし。画面での確認は未実施
  - `vue-cli-service lint --no-fix src/stages/002 src/stages/003 src/stages/004`：エラー 3 件はすべて移行前からある（下の注意点を参照）。警告は移行前より減った

**フェーズ 3 で分かった注意点**

- **lint の Parsing error**：@typescript-eslint 2.34 は TS 5 のタプル型（`[number, number]` など）を解析できず、`Parsing error: Cannot read property 'map' of undefined` になる。003 の `View.vue` と 004 の `Character.ts` は移行前の `calcMoveXY` の戻り値の型が原因で、HEAD 版でも同じエラーになる。新しく書くコードではタプル型の注釈を避ける（例：`Promise.all` の結果に注釈を付ける代わりに `Assets.load<T>()` に型引数を渡す）。根本的な対処はフェーズ 10 で検討する
- **改行コード**：002〜004 のファイルは CRLF。スクリプトで書き換えるときは改行コードを保つ（005〜011 も CRLF）

### フェーズ 4：stage 005〜011

- [x] 005（SortableParticleContainer / SortableSprite の定義元。zOrder、タイルマップ、pixi-fps）
  - View は 004 と同じ形にした（`createPixiApp`、`await PIXI.Assets.load()`、`$once('hook:beforeDestroy')` で片付け、`destroyed` フラグ、`pixiApp` を `data` から外す）。FPS 表示は `FpsText(app.ticker)`
  - `Field` の背景用 `ParticleContainer` を `Container` に、`SortableParticleContainer` を `SortableContainer` にした。木の `(treeSprite as any).zOrder` は `treeSprite.zIndex` にした
  - `texture.clone()` ＋ `frame` 代入は、004 と同じ `cutTexture(x, y, w, h)` に置き換えた
  - `Character` の `SortableSprite` は `PIXI.Sprite` に、`zOrder` は `zIndex` にした。歩行アニメはフレームを書き換えるので、体のテクスチャを `dynamic: true` で作り、`texture.frame.copyFrom(frame)` → `texture.update()` で更新する
  - 実際には 005 にタイルマップはなかった（タイルマップを使うのは 010、011）
- [x] 006〜008（zOrder、pixi-fps）
  - 005 と同じ置き換え。007、008 は FPS 表示を `Field` が持つので、`Field` のコンストラクタに `app.ticker` を渡して `FpsText` を作る。`this.parent.addChild` は v8 で `parent` が null になりうる型なので、`added` イベントの引数の親に追加する
  - 当たり判定・壁のデバッグ表示の Graphics は `circle()` / `rect()` → `.stroke({ width, color, alpha })` にした
  - デバッグ表示ボタンは読み込み完了前に押しても例外にならないよう `this.field?.setDebugMode()` にした
- [x] 009〜011（タイルマップを `@pixi/tilemap` へ、Graphics。011 はマップエディタの Vue コンポーネントを含む）
  - 3 枚の画像を 1 枚の `RenderTexture` に描き込む処理は `app.renderer.render({ container, target: renderTexture, clear: false })` にした。描き込み用のスプライトは描画後に破棄する
  - 010、011 の `CompositeRectTileLayer(0, [texture])` は `new CompositeTilemap([texture.source])`、`addFrame` は `tile`、`Constant.use32bitIndex` は `settings.use32bitIndex`（`@pixi/tilemap` から import）にした
  - 011 の `generateMap()` のチップ切り出しも `cutTexture` にした。マップエディタの Vue コンポーネント（`components/`）は `PIXI.Point` / `PIXI.Rectangle` しか使っておらず、変更不要
  - `ticker.maxFPS` / `minFPS` の 60 固定と、画面上の自前の FPS 表示（`FpsCounter`）はそのまま残した
- [ ] 確認：各ルートで表示、移動、重なり順（キャラクターと障害物の前後関係）、再訪
  - スクリプト部分を `./tmp` に取り出し、`src/stages/005〜011/*.ts` と 011 の `components/*.vue` とあわせて `npx tsc --noEmit -p tmp/tsconfig.phase4.json` で型チェックした。フェーズ 4 で書き換えたファイルにエラーはない。残る 1 件は `src/stages/005/SortableParticleContainer.ts`（v8 の `ParticleContainer.sortChildren` がプロパティのため）で、012〜017、999 から参照されているのでフェーズ 5〜7 の後に削除する
  - `vue-cli-service lint --no-fix`（005 の View / Character / Field、006〜011）：エラー 14 件はすべて HEAD 版でも出る（タプル型の Parsing error と `isTarget: boolean = false` の no-inferrable-types）。警告は 84 件から 49 件に減った
  - 画面での確認は未実施

**フェーズ 4 で分かった注意点**

- **フレームを書き換えるテクスチャ**：v8 の `Texture.frame` は読み取り専用なので代入できない。アニメーションでフレームを切り替える場合は、テクスチャを `dynamic: true` で作り、`frame` の中身を書き換えてから `texture.update()` を呼ぶ（`dynamic` でないと Sprite に変更が伝わらない）。012〜015、017、999 の `Character.ts` / `Field.ts` にも `texture.frame = ` の代入があるので、同じ方法で置き換える
- **`SortableParticleContainer.ts` の型エラー**：v8 では `ParticleContainer.sortChildren` がメソッドではなくプロパティなので、このファイル自体が型エラーになる。全参照の置き換え後に削除するまで、`npm run build` の型チェックに出続ける
- **RenderTexture の解像度**：v5 の `RenderTexture.create` は `settings.RESOLUTION`（devicePixelRatio）を既定にしていたが、v8 の既定は 1。ドット絵を nearest で拡大するので見た目は変わらない想定（画面確認で確かめる）

### フェーズ 5：stage 012〜015

- [x] 012、013（タイルマップ、SortableParticleContainer）
  - View は 009〜011 と同じ形にした（`createPixiApp`、`$once('hook:beforeDestroy')` で片付け、`destroyed` フラグ、`pixiApp` を `data` から外す、ticker の登録は読み込み後、RenderTexture への描き込みは `app.renderer.render({ container, target, clear: false })` で、描き込み用のスプライトは描画後に破棄）
  - Loader で読み込んでいた Tiled の JSON（`mapchip.json` / `map01.json`）は、画像とは別の `PIXI.Assets.load([...])` で読み込み、戻り値のオブジェクトを `Field` に渡す（v5 の `resources[url].data` に当たる）。どちらの JSON も `frames` を持たないので、Spritesheet としては解釈されない
  - `Field`：`CompositeRectTileLayer(0, [texture])` → `new CompositeTilemap([texture.source])`、`addFrame` → `tile`、`Constant.use32bitIndex` → `settings.use32bitIndex`、`SortableParticleContainer` → `SortableContainer`、`texture.clone()` ＋ `frame` 代入 → `cutTexture()`（013 の対象キャラの矢印も同じ）
  - `Character`：005〜011 と同じ置き換え。影も体と同じ値の `zIndex` にする（移行前と同じく、同じ値なら先に追加した影が下になる）
  - 013 の `components/CharacterCell.vue` は `bodySprite.alpha` しか使っておらず、変更不要
- [x] 014（InputManager あり）
  - `InputManager.ts` は Pixi を使っておらず、変更不要。入力の順序（`update()` の最後で `inputManager.endTurn()`）は変えていない
  - `Character` は `TextureInfo` 経由でテクスチャを受け取るので、`textureInfo.texture.source` から切り出す
- [x] 015（`rotation` 付きの ParticleContainer、武器画像）
  - `rotation: true` の `SortableParticleContainer` は `SortableContainer` にした（通常の `Container` なので回転はそのまま効く）
  - `Weapon` は攻撃中に 5 回フレームを切り替えるので、テクスチャを `dynamic: true` で作り、`setFrame(rect)`（`frame.copyFrom` → `texture.update()`）で切り替える。攻撃判定のデバッグ表示の Graphics は `circle().stroke()` にした
- [ ] 確認：各ルートで表示、移動、攻撃などの操作、再訪
  - スクリプト部分を `./tmp` に取り出し、`src/stages/012〜015/*.ts` とあわせて `npx tsc --noEmit -p tmp/tsconfig.phase5.json` で型チェックし、エラーなし
  - `vue-cli-service lint --no-fix src/stages/012 src/stages/013 src/stages/014 src/stages/015`：エラー 8 件はすべて HEAD 版でも出る（`Character.ts` / `Field.ts` のタプル型の Parsing error）。警告は 109 件から 70 件に減った
  - 画面での確認は未実施。012 は NPC が 1000 体いるので、v8 の `sortableChildren` による並べ替えで FPS が落ちないかも見る

**フェーズ 5 で分かった注意点**

- **Vue の `data` に Pixi オブジェクトが残っている**：013〜015 は `renderTexture` と `characters`（Sprite を持つ Character の配列）、012〜015 は `field` を `data` に置いたままにしている。013 のキャラクター一覧が `character.x` / `y` を表示するのに `characters` のリアクティブ化が必要なため、今回は構造を変えていない。画面確認で、Vue のリアクティブ化による例外や重さがないかを見る
- **`SortableParticleContainer.ts` / `SortableSprite.ts` の残りの参照**：017、999（`Character.ts` / `Field.ts`）。`src/pixi-tilemap/` は 017、999 の `Field.ts` と 997、998 の `View.vue` から参照されている

### フェーズ 6：stage 016、017

- [x] 016：`Overlay.ts`（Loader、Graphics）。`title` / `home` の子ルート間の遷移
  - `preloadAsync` は `PIXI.Assets.load()` にした。`TransitionObject` の `PIXI.Texture.from(BG_IMAGE_PATH)` は Assets のキャッシュから取り出す
  - `TilingSprite` はオプションオブジェクトのコンストラクタ（`{ texture, width, height }`）にした
  - マスク用の Graphics は `rect().fill()` / `circle().fill()` にした。パタパタは条件に合う矩形をすべて追加してから 1 回 `fill` する。RenderTexture への描き込みは `AnimationMask.renderGraphics()`（`renderer.render({ container, target, clear: true })`）にまとめた
  - v8 のスプライトマスクも既定は赤チャンネルで判定するので（`MaskFilter` の `channel: 'red'`）、白で表示・黒で隠すマスク画像はそのまま使える
  - `Overlay.vue`：既存の `<canvas>` に描くので `createPixiApp` は使わず、`new PIXI.Application()` → `await init({ canvas, width, height, backgroundAlpha: 0, preference: 'webgl' })` にした（`transparent` は廃止）。resolution は移行前と同じく既定値のまま
  - ticker のコールバックは `ticker.deltaTime` を使う。`ticker.remove(update, this)` の `this` は setup 内で undefined なので外した
  - 手動の `WEBGL_lose_context` は削除した（v8 の `renderer.destroy()` が `loseContext()` を呼ぶ）。アンマウント時にステージから外れている `transition` は個別に破棄する。`init` の完了前のアンマウントは `destroyed` フラグで止める
- [x] 017：`GameArea.vue`、`Field.ts`、`Character.ts`
  - `Field` は 015、`Character` は 014 と同じ置き換え（`CompositeTilemap`、`SortableContainer`、`cutTexture`、`dynamic: true` の体テクスチャ、`zIndex`、Graphics の `stroke`）。前方判定のデバッグ表示の円弧は `arc().stroke()` にした
  - `Character` が型として 014 の `Field` を import していたので、017 の `Field` に直した（private メンバーを持つクラスは構造的に互換にならず、型エラーになるため）
  - `GameArea.vue`：014 の View と同じ形にした（`createPixiApp(el, { width: 640, height: 480 })`、`Assets.load`、RenderTexture への描き込み、描き込み用スプライトの破棄、`destroyed` フラグ）。`update` / `update-lock` のイベントリスナーは読み込み後に登録し、アンマウント時に両方外す（移行前は `update-lock` を外していなかった）
  - `AppView.vue`：`Ticker.shared` に登録する tick 関数をアンマウント時に外し、`window.onkeydown` / `onkeyup` も外すようにした。移行前は再訪のたびに tick が追加され、`update` イベントと `inputManager.endTurn()` が重複していた
  - `MessageWindow.vue` は Pixi を import しているだけで使っておらず、変更不要
- [ ] 確認：016 は `#/stages/016/title` ⇄ `home` を往復する。017 はメッセージウィンドウを含めて操作する
  - スクリプト部分を `./tmp/p6` に取り出し、`src/stages/016`、`017` の `*.ts` とあわせて `npx tsc --noEmit -p tmp/tsconfig.phase6.json` で型チェックした。残る 1 件は取り出した `AppView` が `MessageWindow.vue` の名前付き export（`MessageInfo`）を shim 経由で解決できないためで、移行とは関係ない
  - `vue-cli-service lint --no-fix src/stages/016 src/stages/017`：エラー 4 件はすべて HEAD 版でも出る（`Overlay.ts` の no-use-before-define、`Character.ts` / `Field.ts` のタプル型の Parsing error）。警告は 45 件から 37 件に減った
  - 画面での確認は未実施。016 は spotlight / pataPata の両方のトランジション（ランダム）でマスクが v5 と同じ向き（黒の部分から背景が見える）になるか、017 は再訪後にキャラの移動速度が倍にならないか、Z キーでメッセージが一度だけ出るかを見る

**フェーズ 6 で分かった注意点**

- **`src/pixi-tilemap/` の残りの参照**：999 の `Field.ts` と 997、998 の `View.vue`。`SortableParticleContainer.ts` / `SortableSprite.ts` の残りの参照は 999 だけ

### フェーズ 7：stage 997〜999（実験用）

- [x] 997：ParticleContainer のベンチマーク（`Particle` ＋ `addParticle` で書き直す）。タイルマップの比較部分は `@pixi/tilemap` に置き換える
  - View は 001〜017 と同じ形にした（`createPixiApp(el, { width: 640, height: 480 })`、`await PIXI.Assets.load()`、`$once('hook:beforeDestroy')` で片付け、`destroyed` フラグ、`pixiApp` を `data` から外す、ticker の登録は読み込み後）
  - ParticleContainer は `new PIXI.ParticleContainer({ texture })` に `new PIXI.Particle({ texture, x, y })` を `addParticle` で追加する。タイルマップは `new CompositeTilemap([texture.source])` ＋ `tile()`
  - 各ボタンは、テクスチャの読み込み前に押すと何もしないようにした（移行前は `this.texture!` が null のまま Sprite を作っていた）。`clearContainers` は `destroy()` だけにした（v8 の `destroy` は親からも外す）
- [x] 998、999：タイルアニメを `renderer.renderPipes.tilemap.tileAnim` に置き換える。998 の `tileAnimX(34, 2)` はそのまま使う
  - `renderer.renderPipes.tilemap` は `renderPipes` の型に含まれず `as any` が必要になるため、型のある `CompositeTilemap.tileAnim = [frame, frame]` を使った（TilemapPipe はレンダラー共通の値より `CompositeTilemap.tileAnim` を優先する）。999 は `Field.setTileAnimFrame(frame)` を追加した
  - 998：`atlas.json` は `Assets.load<Spritesheet>()`、`button.png` は `Assets.load<Texture>()` で読み込む。`tile("grass.png", ...)` の文字列指定は、Assets がスプライトシートのフレーム名をキャッシュに登録するので v8 でもそのまま使える
  - 998 の回転：`@pixi/tilemap` v5 の `tile()` はテクスチャの `rotate` を見ないので、`new Texture(baseTexture, frame, orig, trim, rotate)` で回転テクスチャを作る代わりに `tile(tex, x, y, { rotate, tileWidth, tileHeight })` を渡す（90 度回転では幅と高さを入れ替える）
  - 998 の `setInterval`（400ms ごとのフレーム送り）は、移行前は止めていなかった。アンマウント時に `clearInterval` する
  - 999 の `Field`：`Constant.maxTextures = 1` の設定はやめた（テクスチャが 1 枚だけなので不要。`@pixi/tilemap` の settings はグローバルで他のルートにも効くため）。チップの切り出しは `cutTexture()`
  - 999 の `Character`（View は import しているが使っていない）：005〜017 と同じ置き換え（`PIXI.Sprite`、`dynamic: true` の体テクスチャ、`zIndex`、Graphics の `stroke`）
- [ ] 確認：各ルートで表示とアニメーション
  - スクリプト部分を `./tmp/p7` に取り出し、`src/stages/999/*.ts` とあわせて `npx tsc --noEmit -p tmp/tsconfig.phase7.json` で型チェックし、エラーなし
  - `vue-cli-service lint --no-fix src/stages/997 src/stages/998 src/stages/999`：エラー 1 件は HEAD 版でも出る（999 の `Character.ts` のタプル型の Parsing error）。HEAD 版で出ていた `pixi_tilemap` の camelcase エラー 4 件は解消した。警告は 52 件から 14 件に減った
  - 画面での確認は未実施。997 は 3 種類のボタンで表示と FPS を比べる。998 は宝箱の赤／通常の切り替えアニメと、下段の回転した宝箱 8 個の向きを見る。999 はスクロールしながらタイルが表示されるかを見る

**フェーズ 7 で分かった注意点**

- **ステージ側からの旧部品の参照はなくなった**：`src/pixi-tilemap/` と `src/stages/005/SortableParticleContainer.ts` / `SortableSprite.ts` を import しているステージはない。これらの型エラーは削除（フェーズ 10 のユーザー作業）まで `npm run build` に出続ける。`pixi-fps` の参照は game 03 の `Field.ts` に残っている（フェーズ 8）
- **Vue の `data` に Pixi オブジェクトが残っている**：997 は `container` / 各比較用コンテナ / `texture`、999 は `field` を `data` に置いたまま。997 はベンチマークなので、Vue のリアクティブ化が計測に影響しないかを画面確認で見る

### フェーズ 8：game 01〜03

- [x] 01：Loader、settings、view
  - View は 001〜017 と同じ形にした（`createPixiApp(el, { width: 640, height: 480 })`、`$once('hook:beforeDestroy')` でキー入力を外して `app.destroy(true, { children: true })`、`destroyed` フラグ、`pixiApp` を `data` から外す、ticker の登録は読み込み後）。`ticker.maxFPS` / `minFPS` の 60 固定と stage の 2 倍拡大はそのまま
  - 47 枚の画像は `PIXI.Assets.load([...])` でまとめて読み込む。`PIXI.Loader.shared.resources[url].texture` は `PIXI.Texture.from(url)` にした（v8 の `Texture.from(文字列)` は Assets のキャッシュを引く。`Sprite.from(url)` も同じ）。`PIXI.utils.clearTextureCache()` は削除した
  - `bubble.parent.removeChild(bubble)` は `removeFromParent()` にした（v8 では `parent` が null になりうる型）
  - エディタモードでのキャンバスのクリックは、読み込み完了前なら何もしないようにした
- [x] 02：`display.Stage`（pixi-layers）、pixi-ease。入力処理の順序（`enterUpdate()` → `game.update(delta)` → `leaveUpdate()`）は変えない。ticker の引数が Ticker になる点に注意する
  - テンプレートの `<canvas>` に描くので、016 の `Overlay.vue` と同じく `new PIXI.Application()` → `await init({ canvas, ..., preference: 'webgl' })` にした。resolution と scaleMode は移行前と同じく指定しない。canvas は Vue が管理するので、`destroy(false, { children: true })` で canvas を残す
  - `app.stage = new PIXI.display.Stage()` は削除し、通常の `app.stage` を使う
  - ticker のコールバックは `(ticker) => game.update(ticker.deltaTime)`。入力の順序は変えていない
  - 移行前は後片付けがなかったので、`onUnmounted` で `app.destroy` する。`init` や読み込みの完了前のアンマウントは `destroyed` フラグで止める
  - v8 の `Sprite.from(文字列)` はキャッシュを引くだけなので、ゲーム内で使う画像を `Game.ts` の `TEXTURE_URLS` にまとめ、ゲーム開始前に `PIXI.Assets.load(TEXTURE_URLS)` する。弾やレーザーを後から作る場合も、ここに追加する
  - 画像パスが `/images/game/02/...` で配信パス（`/arpg-sample/`）を含んでいなかったので、`/arpg-sample/images/game/02/...` に直した
  - `Game.ts`、`Actor.ts`、`appearance/*.ts` は import なしでグローバルの `PIXI`（`@types/pixi.js` の名前空間）を使っていたので、`import * as PIXI from "pixi.js"` を追加した
  - 当たり判定の `getBounds().contains(x, y)` は `containsPoint(x, y)` にした（v8 の `getBounds()` は `Bounds` を返す）
  - pixi-ease の `Easing` / `ease` は import されていただけで使っていなかったので、import を削除した
- [x] 03：pixi-fps、Graphics、ParticleContainer
  - 007 と同じ置き換え（背景の `ParticleContainer` → `Container`、`texture.clone()` ＋ `frame` 代入 → `cutTexture()`、`PixiFps` → `FpsText(app.ticker)`、`added` イベントの引数の親に FPS 表示を追加、Graphics の `rect()` / `circle()` → `.stroke()`）
  - View は 007 と同じ形にした。画像とスプライトシート 2 つは `Promise.all` で `Assets.load<T>()` する。キャラの影は `new PIXI.Texture({ source, frame })` で切り出す
  - デバッグ表示ボタンは読み込み完了前に押しても例外にならないよう `this.field?.setDebugMode()` にし、読み込み後に現在の `isDebugMode` を反映する
- [ ] 確認：各ルートで操作し、再訪後も一度の入力に一度だけ反応すること
  - スクリプト部分を `./tmp/p8` に取り出し（02 の相対 import は `@/game/02/` に読み替え、01 は `$route` の型のため `import "vue-router"` を追加）、`src/game/**/*.ts` とあわせて `npx tsc --noEmit -p tmp/tsconfig.phase8.json` で型チェックし、エラーなし
  - `vue-cli-service lint --no-fix src/game`：エラー 3 件はすべて HEAD 版でも出る（01 の `View.vue` と 03 の `Character.ts` のタプル型の Parsing error、03 の `Field.ts` の no-inferrable-types）。警告は 24 件から 14 件に減った
  - 画面での確認は未実施。01 はチュートリアルの TIPS 表示とスコア・コンボの数字の切り替え、`?editorMode=1` での泡の配置、02 は自機の移動・Z の連射・X のレーザー（押す・押し続ける・離す）と、弾が敵に当たると消えること、03 はキャラの移動・壁との衝突・デバッグ表示（FPS を含む）を見る。02 の敵の画像は外部 URL（pixijs.io）から読み込むので、オフラインでは読み込みに失敗してゲームが始まらない

**フェーズ 8 で分かった注意点**

- **Vue の `data` に Pixi オブジェクトが残っている**：01 は `field` / `scoreArea` / `comboArea` を `data` に置いたまま。エディタのテンプレートが `field.maxLength` / `field.x` を `v-model` で使うため、構造は変えていない
- **`Sprite.from(文字列)` / `Texture.from(文字列)`**：v5 は未読み込みの URL を渡すとその場で読み込んだが、v8 は Assets のキャッシュを引くだけで、未読み込みなら警告を出して `undefined` を返す。みかんでも URL 文字列で `from` を呼んでいる箇所は、事前に `Assets.load` されているかを確認する

### フェーズ 9：みかん

- [x] `View.vue`：`display.Stage` の除去、初期化
  - テンプレートの `<canvas>` に描くので、game 02 と同じく `new PIXI.Application()` → `await init({ canvas, width: 1280, height: 720, backgroundAlpha: 0, preserveDrawingBuffer: true, preference: 'webgl' })` にした（`transparent` は廃止）。resolution と scaleMode は移行前と同じく指定しない
  - 移行前は後片付けがなかったので、`onUnmounted` で `ease.removeAll()`（繰り返しのアニメーションを止める）、`app.destroy(false, { children: true })`（canvas は Vue が管理するので残す）、`window.app` の削除を行う。`init` や読み込みの完了前のアンマウントは `destroyed` フラグで止める
  - シーン切り替えは移行前と同じく `window.app` 経由のまま
- [x] `TitleScene.ts` / `StageScene.ts`：`display.Group(0, true)` / `Layer` → `RenderLayer({ sortableChildren: true })`、または親コンテナの `sortableChildren` ＋ `zIndex`。Loader → Assets。効果音の登録（`@pixi/sound` v6）
  - 使う画像 19 枚を `TitleScene.ts` の `MIKAN_TEXTURE_URLS` にまとめ、`View.vue` でシーンを作る前に `PIXI.Assets.load` する（v8 の `Sprite.from(URL)` はキャッシュを引くだけのため）。`TitleScene` にあった `Loader.shared` での一部画像の先読みは削除した
  - `TitleScene`：Group に入っていたのは土俵と屋根だけで、タイトルとボタンはその上に描かれていた。v8 で `sortableChildren` ＋ `zIndex`（屋根 100）にすると屋根がボタンより上に来るので、Group をやめて追加順（土俵 → 屋根 → タイトル・ボタン）で重ねた
  - 効果音は `sound.exists(alias)` で未登録のものだけ `sound.add` する（移行前はタイトルに戻るたびに同じ alias を登録し直し、`console.assert` が出ていた）。`@pixi/sound` v6 の `add` / `play` はそのまま使える
  - `StageLayer`：`RenderLayer({ sortableChildren: true })` をフィルターを掛ける `container` に追加し、背景・皿・影・みかん本体を `attach` する。描画順は zIndex で、背景 -3、皿 -2、影 -1、みかん本体は y 座標（ドラッグ中は 10000）。移行前の zOrder 0 同士（背景・皿・影）の順は走査順任せだったので、値を分けて固定した
  - `Gauge`：`Text` はオプションオブジェクトのコンストラクタ、マスクの扇形は `moveTo().arc().fill()`。スポットライトの黒い枠は `rect()` ×4 → `fill()`
  - Blur / Noise は `PIXI.BlurFilter({ strength: 4, quality: 2 })` / `PIXI.NoiseFilter({ noise: 1.5 })`（`PIXI.filters` 名前空間は廃止）。v8 の `filters` は凍結された配列で `push` できないので、新しい配列を代入する。`update` の `as any` は外した
  - `Scene.update` は `PIXI.Ticker.shared` から Ticker を受け取るので `ticker.deltaTime` を使う。`destroy` をオーバーライドして共有 ticker から外す（ルートを離れても更新が続いていたため）。シェア画像の取得は `app.renderer.view` → `app.canvas`
- [x] `Mikan.ts` / `Sara.ts`：`parentGroup` → `RenderLayer.attach`（または `zIndex`）、`zOrder` → `zIndex`
  - コンストラクタの引数を Group から `RenderLayer` にした。`removeChild` で RenderLayer から自動的に外れるのは直接の子だけなので、みかんの本体と影（孫）は `Mikan.detachFromLayer()` で外してから `removeChild` する。皿は直接の子なので自動で外れる
  - イベントは `interactive` → `eventMode = 'static'`、`event.data.global` → `event.global`（`FederatedPointerEvent`）。v8 の `touchmove` / `mousemove` は対象の上にあるときしか届かないので、ドラッグ中は `globaltouchmove` / `globalmousemove` を使う（v5 と同じく対象の外でも届く）
  - 影の Graphics は `ellipse().fill()`。`ColorMatrixFilter` は `PIXI.ColorMatrixFilter`。グローバルの `PIXI` に頼っていたので `import * as PIXI from 'pixi.js'` を追加した（Button、TutorialModal も同じ）
- [x] `Button.ts` / `TutorialModal.ts`：`eventMode` / `cursor`
  - `eventMode = 'static'` にした。移行前は `buttonMode` を使っておらずポインターのカーソルにならなかったので、`cursor` は設定していない。チュートリアルを閉じる処理は `removeFromParent()`
- [x] `filter/CRTFilter.ts`、`OutlineFilter.ts`、`ReflectionFilter.ts`：v8 の `Filter` / `GlProgram` に書き直す（uniform を型付きの resources に移す）
  - 頂点シェーダーは v8 標準の `defaultFilterVert`。フラグメントは v8 の書式（`in` / `out vec4 finalColor` / `texture` / `uTexture`）にし、`filterArea` → `uInputSize`、`filterClamp` → `uInputClamp` にした。`#version 300 es` を書かないので、v8 のマクロで WebGL1 でも動く
  - uniform は `xxxUniforms` にまとめ、型付き（`f32` / `vec2<f32>` / `vec4<f32>`）にした。v8 に `bool` の uniform 型はないので、`verticalLine` / `mirror` は `f32`（0 / 1）で渡し、シェーダー内で `> 0.5` と比べる
  - `apply` は v8 の `(filterManager, input: Texture, output, clearMode)`。`input.filterFrame` / `input._frame` は `input.frame` にした。OutlineFilter の色は `PIXI.utils.hex2rgb` の代わりに `Color` で変換する
  - `time` / `seed` は public にし、StageScene から `as any` なしで更新する
- [x] pixi-ease v4 の API 差分に合わせる（`ease.add` / `ease.removeEase` / `Easing`）
  - v4 の型定義（`node_modules/pixi-ease/@types/index.d.ts`）を確認した。`ease.add` / `removeEase` / `removeAll`、`Easing` の `each` / `complete` イベント、`scale` などのパラメーターは使い方を変えずに動く。破棄済みの要素は ease 側で自動的に外される
  - 使っていない `Easing` の import と、`each` のコールバックの未使用引数は削除した
- [ ] 確認：タイトル → 遊び方 → プレイ開始 → 終了まで通し、効果音・フィルター・Network（404 がないこと）を確認する
  - スクリプト部分を `./tmp/p9` に取り出し、`src/mikan/**/*.ts` とあわせて `npx tsc --noEmit -p tmp/tsconfig.phase9.json` で型チェックし、エラーなし
  - `vue-cli-service lint --no-fix src/mikan`：エラー 1 件は変更していない `Util.ts` のタプル型の Parsing error（移行前から出る）
  - 画面での確認は未実施。重なり順（ドラッグ中のみかんが最前面、みかんの影が皿の上）、皿のアウトライン、CRT・ノイズ・ぼかし・反射・スポットライトの各フィルター（ステージ 3 で CRT が出る。それ以降はランダム）、タイムアップ後にタイトルへ戻って再プレイしたときに効果音の警告やタイマーの重複がないか、別ルートへ移動して戻ったときに動作が重複しないかを見る

**フェーズ 9 で分かった注意点**

- **RenderLayer から外れるのは直接の子だけ**：`removeChild` / `removeChildren` は外した子自身の `parentRenderLayer` しか `detach` しない。孫を `attach` している場合は、親を外す前に明示的に `detach` しないと、シーングラフから外れた後も描画され続ける
- **フィルターの厚み**：OutlineFilter の厚みは v5 版と同じく `input.frame` のサイズで割っている。v8 の `vTextureCoord` は入力テクスチャ（プールのサイズ）基準なので、正確なピクセル幅にするなら `input.source` のサイズで割る。見た目を v5 と揃えるため変えていない

### フェーズ 10：仕上げ

- [x] `npm run build` と `npm run lint -- --no-fix` が通ること（削除予定のファイルを除く）
  - `npm run build`：型エラーは削除予定の `src/pixi-tilemap/RectTileShader.ts`（4 件）、`shaderGenerator.ts`（2 件）、`src/stages/005/SortableParticleContainer.ts`（1 件）だけ。`tsconfig.json` の `exclude` に削除予定のファイルを一時的に加えてビルドすると成功し、警告はアセットサイズの 2 件だけだった（`tsconfig.json` は元に戻した）
  - lint のタプル型の Parsing error（26 ファイル）の根本対処として、`@typescript-eslint/parser` / `eslint-plugin` を 2.34 から `^4.33.0` に、`@vue/eslint-config-typescript` を 5 から `^7.0.0` に上げた。eslint 6 と `eslint-plugin-vue` 6 のまま使え、peer 依存も合う組み合わせ。v5 系の `@typescript-eslint` は eslint 6 で使えるが、対応する `@vue/eslint-config-typescript` 9 以降が `eslint-plugin-vue` 8 を要求するので見送った
  - 上げた結果、隠れていた自動修正できるエラー（`prefer-const`、`no-inferrable-types`、`no-extra-semi`、`ban-types` の `String` → `string`）が出たので、削除予定以外の 26 ファイルだけ `vue-cli-service lint`（自動修正あり）で直した。改行コード（CRLF）は保たれている
  - `src/main.ts` の `@ts-ignore`（`ban-ts-ignore` は v3 で廃止され、`ban-ts-comment` でエラーになる）は、`src/vue-virtual-scroller.d.ts` で `vue-virtual-scroller` のモジュールを宣言して不要にした
  - `vue.config.js` の `require`（`no-var-requires`）は、`.eslintrc.js` の overrides で `*.config.js` を対象外にした
  - 結果：lint のエラーは削除予定のファイルの 89 件だけ。警告は 640 件（v4 の recommended で増えた `explicit-module-boundary-types` 266 件を含む）で、lint は失敗しない
- [x] `AGENTS.md` を更新する（PixiJS 8、`@pixi/tilemap`、pixi-layers のパッチの記述、ビルドエラーの記述）
  - 使用ライブラリ、`postinstall` の記述の削除、ビルド・lint の現状、`src/common/` の共通部品、v8 での注意点（初期化と後片付け、`Assets` の先読み、ticker の引数、`data` に Pixi オブジェクトを置かない）を反映した
- [ ] ユーザー作業：不要になったファイルを削除する
  - `patches/`（`pixi-layers+0.3.1.patch` だけが入っている）
  - `src/pixi-tilemap/` 一式
  - `src/stages/005/SortableParticleContainer.ts`、`src/stages/005/SortableSprite.ts`
  - 削除後に `npm run build` と `npm run lint -- --no-fix` を実行し、エラーが出ないことを確認する
- [ ] 画面での確認：フェーズ 1〜9 の「確認」に挙げた項目を、各ルートで実施する（Claude 側では未実施）

**フェーズ 10 で分かった注意点**

- **lint の自動修正**：`npm run lint` は `--no-fix` を付けないとソースを書き換える。今回の自動修正はクラスフィールドの型注釈の削除（`private x_: number = 0` → `private x_ = 0`）と `let` → `const` などで、動作は変わらない
