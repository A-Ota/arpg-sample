import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { Dir8Appearance, SHADOW_TEXTURE_URL } from "../appearance/Dir8Appearance"
import { Field, MAP_CHIP_URL, MAP1_URL, MAP2_URL } from "./Field"
import { PlayerRoutine } from "../routine/actor/PlayerRoutine"
import { UroUroRoutine } from "../routine/actor/UroUroRoutine"
import { circlesOverlap } from "../Util"
import { InputManager } from "../useInputManager"
import { StageMasterEliminate } from "./master/StageMasterEliminate"

type ActorGroup = 'player' | 'playerShot' | 'enemy' | 'enemyShot' | 'effect'

export const KEY_CODE_LEFT = 37
export const KEY_CODE_UP = 38
export const KEY_CODE_RIGHT = 39
export const KEY_CODE_DOWN = 40
// スーファミ型コントローラーの ABXY ボタン。キーボードは Z / X / A / S に割り当てる
export const KEY_CODE_A = 90 // Z
export const KEY_CODE_B = 88 // X
export const KEY_CODE_X = 65 // A
export const KEY_CODE_Y = 83 // S
export const KEY_CODE_DASH = 16 // Shift
export const KEY_CODE_DEBUG = 112 // F1
export const KEY_CODE_SLOW = 113 // F2
// standard マッピングの右側 4 ボタン（0:下 1:右 2:左 3:上）を、スーファミの配置（A:右 B:下 X:上 Y:左）に合わせる
export const GAME_PAD_A = 1
export const GAME_PAD_B = 0
export const GAME_PAD_X = 3
export const GAME_PAD_Y = 2
export const GAME_PAD_UP = 12
export const GAME_PAD_RIGHT = 15
export const GAME_PAD_DOWN = 13
export const GAME_PAD_LEFT = 14

// スプライトシートは各コマのテクスチャもコマ名をキーにして Cache に登録される。
// witch と alre はコマ名（character-{方向}-{コマ}）が同じでキーが衝突するため、JSON の URL を接頭辞にする。
// コード側は sheet.textures（接頭辞なしのコマ名）から引くので影響しない
const spritesheet = (url: string): PIXI.UnresolvedAsset => ({ alias: url, src: url, data: { cachePrefix: `${url}#` } })

// ゲーム内で PIXI.Sprite.from(url) に渡す画像。
// v8 の Sprite.from(文字列) は Assets のキャッシュを引くだけなので、ゲーム開始前に PIXI.Assets.load() で読み込んでおく
export const RESOURCE_URLS: (string | PIXI.UnresolvedAsset)[] = [
  spritesheet('/arpg-sample/images/game/04/actor/witch.json'),
  spritesheet('/arpg-sample/images/game/04/actor/alre.json'),
  spritesheet('/arpg-sample/images/game/04/actor/zundamon.json'),
  spritesheet('/arpg-sample/images/game/04/actor/metan.json'),
  spritesheet('/arpg-sample/images/game/04/actor/student.json'),
  spritesheet('/arpg-sample/images/game/04/attack/long-sword.json'),
  spritesheet('/arpg-sample/images/game/04/attack/knife.json'),
  spritesheet('/arpg-sample/images/game/04/effect/hit_mark.json'),
  MAP_CHIP_URL,
  SHADOW_TEXTURE_URL,
]

// 内部処理は 60FPS（1フレーム 1000/60 ms）固定。
// モニタのリフレッシュレートに関わらず、経過時間を貯めて必要な回数だけ更新する。
// 入力の押した瞬間・離した瞬間の判定も 1 回の更新ごとに行う
const STEP_MS = 1000 / 60
// スロー再生時は経過時間を縮めて貯め、更新回数を減らす
const SLOW_RATE = 0.2

// キャラ同士の当たり判定に使う円（Actor の中心に半径 12）
const CHARACTER_HIT_CIRCLES = [{ x: 0, y: 0, radius: 12 }]

let current: Stage | null = null

// どこからでも現在の Stage を取得する。生成前や View を離れた後に呼ぶのはバグなので例外にする
export const getStage = (): Stage => {
  if (current == null) {
    throw new Error('Stage is not created')
  }
  return current
}

export class Stage {
  // デバッグ表示（当たり判定など）。F1 で切り替える
  public debug = false
  // スロー再生（0.2 倍速）。F2 で切り替える
  public slow = false
  // ヒットストップ残り時間
  public hitStopFrame = 0
  // マップと Actor をまとめたもの。リソースが必要なので start() で作る
  public field!: Field
  public actorsMap: Map<ActorGroup, Actor[]> = new Map([
    ['player', []],
    ['playerShot', []],
    ['enemy', []],
    ['enemyShot', []],
    ['effect', []]
  ])
  // 固定ステップの更新に回す前の、貯まっている経過時間（ms）
  private accumulator = 0
  // 画面全体を 2 倍に拡大するコンテナ。app.stage 自体を拡大すると、@pixi/tilemap が stage の変換を二重にかけて
  // マップだけ 4 倍・2 倍速でスクロールしてしまうため、拡大用のコンテナを挟む
  private screen = new PIXI.Container()
  // dispose() 済みか。start() の読み込み中に破棄された場合、後続の処理を止める
  private disposed = false
  constructor (private app: PIXI.Application, public input: InputManager, public stageId: string) {
    current = this
    this.loadLocalStorage()
    this.screen.scale.set(2.0)
    app.stage.addChild(this.screen)
  }
  // ゲームで使う画像とスプライトシートを読み込んでから、マップとキャラを配置してメインループを始める
  async start (): Promise<void> {
    RESOURCE_URLS.push(Number.parseInt(this.stageId) % 2 === 0 ? MAP1_URL : MAP2_URL)
    await PIXI.Assets.load(RESOURCE_URLS)
    if (this.disposed) {
      return
    }
    this.field = new Field(new StageMasterEliminate(0))
    this.screen.addChild(this.field)
    this.spawnInitialActors()
    this.app.ticker.add(this.tick, this)
  }
  // View を離れるときに呼ぶ。以後 getStage() は例外になる
  dispose (): void {
    this.disposed = true
    this.app.ticker.remove(this.tick, this)
    current = null
  }
  // 開始時に配置するキャラ
  private spawnInitialActors () {
    /*
    const player = new Actor(new SimpleAppearance('/arpg-sample/images/game/02/fighter_a.png'), new StgZikiRoutine())
    player.position.set(320, 400)
    this.addActor(player, 'player')
    */
    {
      const dir8State = { direction: 2 }
      const player = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/alre.json', dir8State), new PlayerRoutine(dir8State), CHARACTER_HIT_CIRCLES)
      player.position.set(200, 160)
      this.addActor(player, 'player')
    }
    {
      const dir8State = { direction: 2 }
      const witch = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/witch.json', dir8State), new UroUroRoutine(dir8State), CHARACTER_HIT_CIRCLES)
      witch.position.set(240, 180)
      this.addActor(witch, 'enemy')
    }
    {
      const dir8State = { direction: 2 }
      const student = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/student.json', dir8State), new UroUroRoutine(dir8State), CHARACTER_HIT_CIRCLES)
      student.position.set(260, 120)
      this.addActor(student, 'enemy')
    }
    {
      const dir8State = { direction: 2 }
      const student = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/zundamon.json', dir8State), new UroUroRoutine(dir8State), CHARACTER_HIT_CIRCLES)
      student.position.set(140, 140)
      this.addActor(student, 'enemy')
    }
    {
      const dir8State = { direction: 2 }
      const student = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/metan.json', dir8State), new UroUroRoutine(dir8State), CHARACTER_HIT_CIRCLES)
      student.position.set(120, 170)
      this.addActor(student, 'enemy')
    }
  }
  // メインループ。経過時間を貯め、STEP_MS ごとに入力の更新を挟んで update を呼ぶ
  private tick (ticker: PIXI.Ticker) {
    this.accumulator += ticker.elapsedMS * (this.slow ? SLOW_RATE : 1)
    while (this.accumulator >= STEP_MS) {
      this.accumulator -= STEP_MS
      this.input.enterUpdate()
      this.update()
      this.input.leaveUpdate()
    }
  }
  public addActor (actor: Actor, actorGroup: ActorGroup): void {
    const actors = this.actorsMap.get(actorGroup)
    if (actors != null) {
      actors.push(actor)
      this.field.addActor(actor)
    }
  }
  // 存在しない状態にするだけ。配列やステージから外して破棄するのは update の最後（sweep）
  public removeActor (actor: Actor): void {
    actor.kill()
  }
  private saveLocalStorage () {
    localStorage.setItem('game/04/saveState', JSON.stringify({
      debug: this.debug,
      slow: this.slow
    }))
  }
  private loadLocalStorage () {
    const saveState = localStorage.getItem('game/04/saveState')
    if (saveState != null) {
      const state = JSON.parse(saveState)
      this.debug = state.debug
      this.slow = state.slow
    }
  }
  update (): void {
    if (this.input.isPressed(KEY_CODE_DEBUG)) {
      this.debug = !this.debug
      this.saveLocalStorage()
    }
    if (this.input.isPressed(KEY_CODE_SLOW)) {
      this.slow = !this.slow
      this.saveLocalStorage()
    }
    // ヒットストップ中はエフェクトだけ更新して他の処理をスキップ
    if (this.hitStopFrame > 0) {
      this.actorsMap.get('effect')?.forEach(actor => actor.update())
      this.hitStopFrame = Math.max(0, this.hitStopFrame - 1)
      return
    }
    this.actorsMap.forEach(actors => actors.forEach(actor => actor.update()))
    // 衝突判定。このフレームで消えた Actor は判定しない
    this.actorsMap.get('playerShot')?.forEach(playerShot => {
      this.actorsMap.get('enemy')?.forEach(enemy => {
        if (!playerShot.exists || !enemy.exists) {
          return
        }
        // フィールド上の座標（hitCircles）どうしで判定する。getBounds() は画面上の座標なので使わない
        if (circlesOverlap(playerShot.worldHitCircles(), enemy.worldHitCircles())) {
          playerShot.hit(enemy)
          enemy.hit(playerShot)
        }
      })
    })
    this.sweep()
    this.field.follow(this.actorsMap.get('player')![0])
  }
  // 存在しなくなった Actor を配列とステージから外し、後始末する。
  // finalize でルーチンの finally が走り、別の Actor が消されることがある（プレイヤー → レーザーなど）ので、なくなるまで繰り返す
  private sweep () {
    let deadActors: Actor[]
    do {
      deadActors = []
      this.actorsMap.forEach((actors, group) => {
        deadActors.push(...actors.filter(actor => !actor.exists))
        this.actorsMap.set(group, actors.filter(actor => actor.exists))
      })
      deadActors.forEach(actor => {
        this.field.removeActor(actor)
        actor.finalize()
      })
    } while (deadActors.length > 0)
  }
}
