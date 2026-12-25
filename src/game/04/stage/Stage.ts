import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { TextAppearance } from "../appearance/TextAppearance"
import { StageClearRoutine } from "../routine/effect/StageClearRoutine"
import { Field } from "./Field"
import { circlesOverlap, EPSILON } from "../Util"
import { InputManager } from "../useInputManager"
import { StageMasterBase } from "./master/StageMasterBase"
import { StageMasterEliminate } from "./master/StageMasterEliminate"

// 'ui' だけはフィールドではなく画面に置き、スクロールしない（座標は画面上の位置）
type ActorGroup = 'player' | 'playerShot' | 'enemy' | 'enemyShot' | 'effect' | 'ui'

export const KEY_CODE_LEFT = 37
export const KEY_CODE_UP = 38
export const KEY_CODE_RIGHT = 39
export const KEY_CODE_DOWN = 40
// スーファミ型コントローラーの ABXY ボタン。キーボードは Z / X / A / S に割り当てる
export const KEY_CODE_A = 90 // Z
export const KEY_CODE_B = 88 // X
export const KEY_CODE_X = 65 // A
export const KEY_CODE_Y = 83 // S
export const KEY_CODE_SHIFT = 16 // 押しながら行動すると必殺技になる
export const KEY_CODE_DEBUG = 112 // F1
export const KEY_CODE_SLOW = 113 // F2

// 内部処理は 60FPS（1フレーム 1000/60 ms）固定。
// モニタのリフレッシュレートに関わらず、経過時間を貯めて必要な回数だけ更新する。
// 入力の押した瞬間・離した瞬間の判定も 1 回の更新ごとに行う
const STEP_MS = 1000 / 60
// スロー再生時は経過時間を縮めて貯め、更新回数を減らす
const SLOW_RATE = 0.2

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
  // ヒットストップの残りフレーム数。0 より大きい間、ルーチン・割り込み・見た目のうち updateDuringHitstop でないものは進まない。
  // 書き込みは hitStop() から行う
  public hitStopFrame = 0
  // このフレームに壁に押し付けられた敵からプレイヤーに返す移動量の合計と敵の数
  private readonly wallRecoil = { x: 0, y: 0, count: 0 }
  // ステージをクリアしたか
  private cleared = false
  // マップ・キャラ配置・ルールを決めるマスタ
  public master: StageMasterBase
  // マップと Actor をまとめたもの。リソースが必要なので start() で作る
  public field!: Field
  // 更新順。敵のノックバックとプレイヤーの押し戻しを済ませてから武器を追従させる
  public actorsMap: Map<ActorGroup, Actor[]> = new Map([
    ['player', []],
    ['enemy', []],
    ['playerShot', []],
    ['enemyShot', []],
    ['effect', []],
    ['ui', []]
  ])
  // 固定ステップの更新に回す前の、貯まっている経過時間（ms）
  private accumulator = 0
  // 画面全体を 2 倍に拡大するコンテナ。app.stage 自体を拡大すると、@pixi/tilemap が stage の変換を二重にかけて
  // マップだけ 4 倍・2 倍速でスクロールしてしまうため、拡大用のコンテナを挟む
  private screen = new PIXI.Container()
  // 'ui' グループの Actor を置くレイヤー。フィールドより手前に描き、スクロールしない
  private uiLayer = new PIXI.Container()
  // dispose() 済みか。start() の読み込み中に破棄された場合、後続の処理を止める
  private disposed = false
  // onClear: クリア演出が終わったときに呼ぶ。シーンの切り替えは呼び出し側（StageScene.vue）が行う
  constructor (private app: PIXI.Application, public input: InputManager, stageId: string, public readonly onClear: () => void) {
    current = this
    this.loadLocalStorage()
    this.screen.scale.set(2.0)
    app.stage.addChild(this.screen)
    this.master = new StageMasterEliminate(stageId)
  }
  // ゲームで使う画像とスプライトシートを読み込んでから、マップとキャラを配置してメインループを始める
  async start (): Promise<void> {
    await PIXI.Assets.load(this.master.resourceUrls())
    if (this.disposed) {
      return
    }
    this.field = new Field()
    this.screen.addChild(this.field, this.uiLayer)
    this.master.setupField(this)
    this.app.ticker.add(this.tick, this)
  }
  // View を離れるときに呼ぶ。以後 getStage() は例外になる
  dispose (): void {
    this.disposed = true
    this.app.ticker.remove(this.tick, this)
    current = null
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
  // frames フレームのヒットストップをかける。衝突判定（onHit）から呼ぶと、次のフレームからちょうど frames フレーム止まる。
  // 同じフレームに複数ヒットしたり、止まっている最中に重なったりしたら、残りの長い方を採る
  public hitStop (frames: number): void {
    this.hitStopFrame = Math.max(this.hitStopFrame, frames)
  }
  private get player (): Actor | undefined {
    return this.actorsMap.get('player')?.[0]
  }
  // 壁に遮られた成分だけを逆向きに返す。体当たりやトゲによるプレイヤーの被弾は対象外
  public addWallRecoil (attacker: Actor, blocked: PIXI.PointData): void {
    if (attacker !== this.player || Math.hypot(blocked.x, blocked.y) < EPSILON) {
      return
    }
    this.wallRecoil.x -= blocked.x
    this.wallRecoil.y -= blocked.y
    this.wallRecoil.count++
  }
  // 複数の敵を同時に押しても人数分の勢いがつかないよう平均し、攻撃や連撃を中断せずに動かす
  private applyWallRecoil (): void {
    const recoil = this.wallRecoil
    if (recoil.count === 0) {
      return
    }
    const player = this.player
    if (player?.exists && player.hitCircles.length > 0) {
      player.move(recoil.x / recoil.count, recoil.y / recoil.count)
      player.updateZIndex()
    }
    recoil.x = recoil.y = recoil.count = 0
  }
  public addActor (actor: Actor, actorGroup: ActorGroup): void {
    const actors = this.actorsMap.get(actorGroup)
    if (actors != null) {
      actors.push(actor)
      if (actorGroup === 'ui') {
        this.uiLayer.addChild(actor)
      } else {
        this.field.addActor(actor)
      }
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
    // ステージクリア判定。クリアした最初のフレームだけ「ステージクリア」を表示する
    if (!this.cleared && this.master.isClear(this)) {
      this.cleared = true
      this.addActor(new Actor(new TextAppearance('ステージクリア'), new StageClearRoutine()), 'ui')
    }
    if (this.input.isPressed(KEY_CODE_DEBUG)) {
      this.debug = !this.debug
      this.saveLocalStorage()
    }
    if (this.input.isPressed(KEY_CODE_SLOW)) {
      this.slow = !this.slow
      this.saveLocalStorage()
    }
    this.field.updateTileAnimation()
    this.actorsMap.forEach((actors, group) => {
      actors.forEach(actor => actor.update())
      if (group === 'enemy') {
        this.applyWallRecoil()
      }
    })
    // 全員が動いた後の位置で穴に落とす。落下の割り込みは次のフレームの update から進む
    this.dropIntoPits()
    // このフレームの停止を消化してから衝突判定する。判定で hitStop(N) されると、次のフレームから N フレーム止まる
    this.hitStopFrame = Math.max(0, this.hitStopFrame - 1)
    this.collide('playerShot', 'enemy')
    this.collide('enemyShot', 'player')
    this.sweep()
    // プレイヤーが死亡して消えた後はカメラを止める
    const player = this.player
    if (player != null) {
      this.field.follow(player)
    }
  }
  // 中心点が穴に入ったキャラ（プレイヤーと敵）を落とす。ノックバック中やジャンプ中など、落下を保留しているキャラは穴の上にいても落ちない
  private dropIntoPits () {
    (['player', 'enemy'] as const).forEach(group => this.actorsMap.get(group)!.forEach(actor => {
      if (actor.exists && this.field.isPit(actor) && !actor.holdsPitFall()) {
        actor.fallIntoPit()
      }
    }))
  }
  // 攻撃側グループと受ける側グループの衝突判定。重なっていれば両方の hit を呼ぶ。このフレームで消えた Actor は判定しない
  private collide (attackerGroup: ActorGroup, targetGroup: ActorGroup) {
    this.actorsMap.get(attackerGroup)!.forEach(attacker => {
      this.actorsMap.get(targetGroup)!.forEach(target => {
        if (!attacker.exists || !target.exists) {
          return
        }
        // フィールド上の座標（hitCircles）どうしで判定する。getBounds() は画面上の座標なので使わない
        if (circlesOverlap(attacker.worldHitCircles(), target.worldHitCircles())) {
          attacker.hit(target)
          target.hit(attacker)
        }
      })
    })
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
        actor.removeFromParent()
        actor.finalize()
      })
    } while (deadActors.length > 0)
  }
}
