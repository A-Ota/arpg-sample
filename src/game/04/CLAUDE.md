# game/04 開発ガイド

リポジトリ全体の約束事（ビルド・lint・PixiJS 8 の書き方・動作確認の報告形式）はルートの `AGENTS.md` に従う。ここには game/04 固有のことだけを書く。

戦闘処理の置き場所に迷ったら、[設計メモ](DESIGN.md) の判断基準と壁反動の実装例を参照する。

## ゲームコンセプト

- 見下ろし型 2D アクション。8 方向移動、近接攻撃中心。
- **ローグライト**：タイトル → キャンプ（ステージ選択・ショップ）→ ステージ → … → リザルトで 1 ラン。ラン中に手に入れた攻撃をボタンに割り当てて差し替えられる。ランが終われば所持品はリセットされる。
- **格闘ゲーム級の手触り**：攻撃はフレーム単位で発生・持続・硬直を持ち、ヒットストップ・ノックバック・のけぞり・コンボ数を厳密に管理する。「何フレーム目に何が起きるか」を常に説明できる状態を保つ。

## 技術構成

- Vue 2（`@vue/composition-api`）+ PixiJS 8 + TypeScript。シーンは Vue の子ルート、ゲーム本体は Pixi。
- ルート：`/game/04` → `title` / `camp` / `shop` / `stage/:id` / `result`（`src/router/index.ts`）。`View.vue` が `<router-view>` と幕の `Overlay.vue` を重ね、幕はシーンをまたいで残る。
- シーン切り替えは必ず `scene/Scene.ts` の `changeScene()` を使い、遷移先は準備ができたら `openCurtain()` を呼ぶ。`router.push` を直接呼ばない。
- ラン単位の状態は `scene/Scene.ts` の `session`（`Vue.observable`）に置き、`resetSession()` で初期化する。Pixi オブジェクトは入れない。

### ディレクトリ

| パス | 役割 |
| --- | --- |
| `scene/` | Vue のシーン、`Scene.ts`（遷移・`session`・ステージ/ショップのマスタ）、`Transition.ts`（幕） |
| `stage/Stage.ts` | メインループ、Actor グループ、衝突判定、ヒットストップ、デバッグ切り替え。`getStage()` で取得 |
| `stage/Field.ts` | Tiled マップと壁・穴、カメラ追従 |
| `stage/master/` | ステージごとの素材・配置・クリア条件。ルールごとに `StageMasterBase` の派生を作る |
| `system/` | 複数の Actor の処理結果を集計して反映する。`KnockBackSystem` は壁際の反動を担当 |
| `actor/Actor.ts` | 全オブジェクト共通の器。見た目（Appearance）と振る舞い（Routine）を受け取る |
| `appearance/` | 見た目。`Dir8Appearance`（8 方向キャラ）、`WeaponAppearance`（武器の 1 回再生）など |
| `routine/actor/` | キャラの振る舞い（`PlayerRoutine`、敵 AI） |
| `routine/attack/` | 攻撃判定を持つ Actor の振る舞い（武器・体当たり・床のトゲ） |
| `routine/interrupt/` | 割り込み（被弾・ノックバック・死亡・穴への落下） |
| `routine/effect/` | 演出 |
| `Util.ts` / `routine/Util.ts` | 共通関数（幾何・ジェネレーター操作 / `wait`・`spawnHitMark`） |
| `useInputManager.ts` | キーボードとゲームパッド。押下・押した瞬間・離した瞬間 |

素材は `public/images/game/04/{actor,attack,effect,gimik,map}/`。URL は `/arpg-sample/images/game/04/...`。新しい素材は `StageMaster*.resourceUrls()` に追加して `Assets.load` させる（スプライトシートは `spritesheet()` で `cachePrefix` を付ける）。

## コアの仕組み（変えるときは影響範囲を確認する）

### 固定 60FPS のフレーム進行

- `Stage.tick` が経過時間を貯め、1/60 秒ごとに `input.enterUpdate()` → `stage.update()` → `input.leaveUpdate()` を回す。
- **ゲームロジックはすべて「1 フレーム = 1 update」の整数フレームで書く**。`ticker.deltaTime` や ms を戦闘ロジックに持ち込まない（スロー再生 F2 やリフレッシュレートの違いでフレームデータが崩れる）。
- 1 フレーム内では、クリア判定 → デバッグキー → `master.update()` → タイルアニメ → プレイヤーと敵の更新 → `knockBackSystem.resolve()` → 武器・敵の攻撃・演出・UI の更新 → 穴の判定（`dropIntoPits`）→ `hitStopFrame` を 1 減らす → 衝突判定（`playerShot`×`enemy`、`enemyShot`×`player`）→ `sweep`（消えた Actor の後始末）→ カメラの順に進める。
- 増援など、時間経過に応じた処理が必要なステージでは `StageMasterBase` の派生クラスで `*generateUpdate(stage)` を実装する。基底クラスが初期配置後に生成し、ヒットストップ中とクリア後を除いて毎フレーム進める。ステージを離れるときに終了する。
- 衝突は全 Actor が動いた後に判定するので、`onHit` での処理は次フレームの `update` から効く。

### Actor = Appearance + Routine

- Routine / Appearance は `generateUpdate()` のジェネレーターで書き、`yield` 1 回が 1 フレーム。待ちは `yield* wait(n)`。
- 後始末は `try { ... } finally { ... }` に書く。キャンセル（`return()`）でも `finally` が走るので、出した武器の `kill()` などはここで行う。
- `actor.interrupt(routine)` で通常ルーチンを止めて割り込ませる（被弾・ノックバック・死亡）。同じクラスの割り込みは置き換わる。割り込みが空になると元のルーチンが続きから再開する。
- 消すときは `kill()`（または `stage.removeActor()`）。実際の破棄は `sweep` でまとめて行う。ルーチン実行中に自分のジェネレーターへ `return()` しない。
- グループ：`player` / `playerShot` / `enemy` / `enemyShot` / `effect` / `ui`。動きを妨げ合うのは `player` と `enemy` だけ。`ui` は画面座標でスクロールしない。
- 当たり判定は `hitCircles`（Actor の rotation に合わせて回転する円の配列）。壁判定は `hitSize` の正方形。
- `actor.invincible` で敵対する shot の命中を無視し、`actor.passThroughActors` で他キャラと互いにすり抜ける。どちらも初期値は `false` で、独立して切り替えられる。壁・プレイ範囲・穴の判定は変わらない。

### ヒットストップ

- `stage.hitStopFrame` による**全体停止**。Actor 単位ではなく、通常ルーチン・割り込み・見た目がそれぞれ自分の `updateDuringHitstop`（どれも既定 `false`）に従って止まる。
  - 通常ルーチン：`PlayerRoutine` は `true` で、停止中も先行入力だけ受け付ける。
  - 割り込み（`interrupt`）：通常ルーチンの設定に関係なく、割り込み自身の値に従う。
  - 見た目（Appearance の `generateUpdate`）：ルーチンとは別に判定するので、プレイヤーは入力を受け付けつつ歩行モーションは止まる。ヒットマークの `SpriteSheetAppearance` は `true` で、停止中も再生する。当たり判定の表示は常に更新する。
- かけるときは `getStage().hitStop(N)` を呼ぶ。`hitStopFrame` に直接代入しない。
- `onHit` で `hitStop(N)` すると、**次のフレームからちょうど N フレーム**止まる。減算を衝突判定の前に行っているので、ヒットしたフレームの分は数に入らない。
- 同じフレームに複数ヒットしたときや、止まっている最中に重なったときは、残りの長い方を採る（`Math.max`）。

## 戦闘システムの方針

ここは目指す形。実装済みのものは「現状」と明記する。新しい攻撃や敵を足すときはこの方針に寄せ、既存コードを移行するときも段階的に寄せていく。

### 攻撃はフレームデータで定義する

- 現状：`PlayerRoutine` の `Attack` 型で武器と必殺技の指定を持ち、`startAttack()` で技を選ぶ。判定の出るフレームは `LongSwordRoutine` などに散らばっている。
- 方針：1 つの攻撃を 1 つのデータ（例 `AttackSpec`）にまとめる。最低限持たせるもの：
  - 発生 / 持続 / 硬直のフレーム数、フレームごとの `hitCircles`
  - ダメージ、ヒットストップのフレーム数、のけぞり（被弾硬直）のフレーム数
  - ノックバック（初速・フレーム数・減衰率）
  - キャンセル可能になるフレーム範囲と、キャンセル先の条件（ヒット時のみ、同じ攻撃のみ、何連撃まで等）
  - 踏み込みなど自分の移動
  - 見た目（スプライトシート URL、コマ送り間隔）
- 数値は「フレーム数」と「ピクセル/フレーム」で書く。秒やミリ秒は使わない。
- 有利フレーム（のけぞり − 攻撃側の残り硬直）が計算できる形を保つ。コンボの繋がりはこの値で調整する。

### 攻撃の差し替え（ローグライト要素）

- ボタン（A/B/X/Y、キーボードは Z/X/A/S）ごとに攻撃 ID を割り当てる「ロードアウト」を `session` に持たせ、`PlayerRoutine` はボタン → 攻撃 ID → `AttackSpec` の順に引く。武器ごとの分岐を `PlayerRoutine` に書かない。
- 攻撃の入手はショップ・ステージ報酬など。マスタ（`SHOP_ITEMS` 等）と攻撃 ID を対応させる。
- ステージ開始時にロードアウトの攻撃が使う素材も `resourceUrls()` で読み込む。

### 被弾・のけぞり・ノックバック・コンボ

- 現状：被弾は `DamagedRoutine`、吹き飛びは `KnockBackRoutine`。武器の命中時は `DamagedRoutine` を入れ替える前に `ComboSystem.recordHit()` を呼ぶ。のけぞり中の追撃を敵ごとに数え、2 ヒット目から `ComboTextRoutine` が頭上にヒット数を表示する。
- 方針：
  - **のけぞり中にヒットしたらコンボ継続**、のけぞりが切れたらコンボ終了。コンボ数・合計ダメージはステージ単位の System で管理し、`ui` グループの Actor で表示する。
  - 同じ攻撃が同じ相手に 1 回だけ当たる管理（現状 `LongSwordRoutine.hitActors`）は全攻撃で共通にする。
  - コンボ補正（ヒット数に応じたダメージ・ノックバックの減衰）を入れる場合も `AttackSpec` と System が持つコンボ状態から計算し、各攻撃に個別に書かない。
- ヒット処理は「ヒットマーク → ダメージ → のけぞり/ノックバックの割り込み → ヒットストップ」の順を全攻撃で揃える。

### 再現性

- 乱数は引数で差し替えられるようにする（`SlimeRoutine` の `random` 引数）。フレームデータやコンボ計算など Pixi に依存しない部分は純粋な関数に寄せ、Jest でテストできるようにする。

## コーディングの約束

- 共通関数は関数ごとにファイルを作らず、近くの `Util.ts` に追加する。
- 構成上起きないケースのガードや、設計変更で不要になった判定は書かない・残さない。
- コメントは日本語で、「なぜそうするか」「何フレーム目に何が起きるか」を書く。
- 調整用の数値はファイル先頭の定数にまとめ、単位（フレーム、ピクセル/フレーム）をコメントに書く。
- 新しいシーン用の画面を足すときは `src/router/index.ts` の `/game/04` の `children` と `SceneName` を両方更新する。

## 動作確認

- `http://127.0.0.1:8081/arpg-sample/#/game/04/title` から開始する。ステージだけ確認するなら `#/game/04/stage/1` を直接開いてよい（`session` は初期値になる）。
- 操作：I（上）・K（下）・J（左）・L（右）またはパッドの十字キーで移動、Z（パッド A）で長剣、X（パッド B）でナイフ、A（パッド X）でジャンプ、S（パッド Y）でダッシュ（押した時点の向きへ一定フレーム走る。ダッシュ中の攻撃・ジャンプには慣性が乗る）。
- 長剣とナイフは命中時に同じボタンでもう 1 撃。Space（パッド SP）を押しながら Z で長剣の必殺技、X で投げナイフ 2 本。通常攻撃の 1・2 撃目が命中したらどちらの必殺技にも繋がる。必殺技の命中後は別の武器の必殺技にだけ繋がる。投げナイフはどちらか 1 本が命中すれば、2 本を投げ終えた後の硬直をキャンセルできる。
- **F1**：当たり判定の表示（緑の円 = プレイヤーと敵のやられ判定、赤の円 = 攻撃判定、青の四角 = 壁判定、緑の点 = 中心）。**F2**：0.2 倍スロー。状態は localStorage に保存される。
- **F3**：一時停止・再開。停止中はゲームの更新を止め、再開時は停止前の速度に戻る。一時停止は保存しない。
- 戦闘の変更は F2 のスローと F1 の判定表示を併用し、発生フレーム・ヒットストップの長さ・ノックバック距離・キャンセル受付を目で確認する。報告にはフレーム数で書く。
- ステージから別シーンへ移って戻り、入力やヒットが二重に反応しないことを確かめる（`Stage.dispose()` で ticker を外している）。
