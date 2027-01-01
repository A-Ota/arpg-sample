import * as PIXI from "pixi.js"
import { actionResources, equipActions, initialLoadout } from "../action/Loadout"
import type { ActionFrameInfo, ActionFrameLog } from "../action/ActionFrameLog"
import type { EquippedActions } from "../action/PlayerAction"
import { BUTTON_CODES } from "../GamepadSettings"
import { Actor, Status } from "../actor/Actor"
import { TextAppearance } from "../appearance/TextAppearance"
import { StageClearRoutine } from "../routine/effect/StageClearRoutine"
import { ComboStatus, ComboSystem } from "../system/ComboSystem"
import { KnockBackSystem } from "../system/KnockBackSystem"
import { MAX_STAMINA, recoverStamina, Stamina } from "../system/Stamina"
import { Field, FIELD_SCALE, loadTiledMapAssets } from "./Field"
import { HitSound, loadStageSounds, playStageSound } from "./StageSounds"
import { circlesOverlap, findWallContact, PIT_FALL_RADIUS } from "../Util"
import { InputManager } from "../useInputManager"
import { StageMasterBase } from "./master/StageMasterBase"
import { StageMasterEliminate } from "./master/StageMasterEliminate"
import { StageMasterSurvival } from "./master/StageMasterSurvival"
import { TRAINING_MAPS } from "./master/TrainingMaps"

// キャラの位置が確定してから、攻撃判定・演出・UI をこの順に更新する
const CHARACTER_GROUPS = ['player', 'enemy'] as const
const OTHER_GROUPS = ['playerShot', 'enemyShot', 'effect', 'ui'] as const
const ACTOR_GROUPS = [...CHARACTER_GROUPS, ...OTHER_GROUPS] as const
type ActorGroup = typeof ACTOR_GROUPS[number]

// Vue と共有するのは数値やステータスだけ。Actor や Pixi のオブジェクトは持たせない。
export type FrameInfo = {
  frame: number
  paused: boolean
  slow: boolean
  hitStop: number
  action?: ActionFrameInfo
}
export type BattleStatus = {
  frameInfo: FrameInfo | null
  player: Status | null
  targets: Status[]
  stamina: Stamina
  combo: ComboStatus
  survivalCount: number | null
}

export const KEY_CODE_UP = 73 // I
export const KEY_CODE_DOWN = 75 // K
export const KEY_CODE_LEFT = 74 // J
export const KEY_CODE_RIGHT = 76 // L
// スーファミ型コントローラーの ABXY ボタン。キーボードは Z / X / A / S に割り当てる
export const KEY_CODE_A = BUTTON_CODES.A
export const KEY_CODE_B = BUTTON_CODES.B
export const KEY_CODE_X = BUTTON_CODES.X
export const KEY_CODE_Y = BUTTON_CODES.Y
export const KEY_CODE_SPECIAL = 32 // Space（押しながら行動すると必殺技になる）
export const KEY_CODE_DEBUG = 112 // F1
export const KEY_CODE_SLOW = 113 // F2
export const KEY_CODE_PAUSE = 114 // F3
export const KEY_CODE_STEP = 115 // F4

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
  public readonly comboSystem = new ComboSystem()
  public readonly battle: BattleStatus = {
    player: null, targets: [], stamina: { points: MAX_STAMINA, burnout: false },
    combo: this.comboSystem.status, survivalCount: null, frameInfo: null
  }
  // デバッグ表示（当たり判定など）。F1 で切り替える
  public debug = false
  // スロー再生（0.2 倍速）。F2 で切り替える
  public slow = false
  // F3 の一時停止はこのステージだけ。再開後も F2 の速度を維持する
  public paused = false
  public actionLog?: ActionFrameLog
  private frame = 0
  // ヒットストップの残りフレーム数。0 より大きい間、ルーチン・割り込み・見た目のうち updateDuringHitstop でないものは進まない。
  // 書き込みは hitStop() から行う
  public hitStopFrame = 0
  public readonly knockBackSystem = new KnockBackSystem(() => this.player)
  // 同じフレームに複数の敵に当たっても、同じ音は 1 回だけ鳴らす
  public readonly hitSounds = new Set<HitSound>()
  // ステージをクリアしたか
  private cleared = false
  // マップ・キャラ配置・ルールを決めるマスタ
  public master: StageMasterBase
  // マップと Actor をまとめたもの。リソースが必要なので start() で作る
  public field!: Field
  public readonly actorsMap = new Map<ActorGroup, Actor[]>(ACTOR_GROUPS.map(group => [group, []]))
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
  constructor (private app: PIXI.Application, public input: InputManager, stageId: string, public readonly onClear: () => void,
    public readonly actions: EquippedActions = equipActions(initialLoadout())) {
    current = this
    this.loadLocalStorage()
    this.screen.scale.set(FIELD_SCALE)
    app.stage.addChild(this.screen)
    const training = TRAINING_MAPS.find(map => map.id === Number(stageId))
    this.master = training ? new StageMasterSurvival(training) : new StageMasterEliminate(stageId)
  }
  // 画像と効果音を読み込んでから、マップとキャラを配置してメインループを始める
  async start (): Promise<void> {
    await Promise.all([
      loadTiledMapAssets(this.master.mapUrl),
      PIXI.Assets.load([...this.master.resourceUrls(), ...actionResources(this.actions)]),
      loadStageSounds()
    ])
    if (this.disposed) {
      return
    }
    this.field = new Field()
    this.screen.addChild(this.field, this.uiLayer)
    this.master.start(this)
    this.app.ticker.add(this.tick, this)
  }
  // ステージを終了するときに呼ぶ。以後 getStage() は例外になる
  dispose (): void {
    this.disposed = true
    this.app.ticker.remove(this.tick, this)
    this.master.finalize()
    this.screen.destroy({ children: true })
    current = null
  }
  // メインループ。経過時間を貯め、STEP_MS ごとに入力の更新を挟んで update を呼ぶ
  private tick (ticker: PIXI.Ticker) {
    // 一時停止中は経過時間を貯めず、描画ごとに入力だけを1回確認する
    if (this.paused) {
      this.accumulator = STEP_MS
    } else {
      this.accumulator += ticker.elapsedMS * (this.slow ? SLOW_RATE : 1)
    }
    while (this.accumulator >= STEP_MS) {
      this.accumulator -= STEP_MS
      this.input.enterUpdate()
      const advanced = this.update()
      this.input.leaveUpdate(advanced)
      if (this.paused) break
    }
  }
  // frames フレームのヒットストップをかける。衝突判定（onHit）から呼ぶと、次のフレームからちょうど frames フレーム止まる。
  // 同じフレームに複数ヒットしたり、止まっている最中に重なったりしたら、残りの長い方を採る
  public hitStop (frames: number): void {
    this.hitStopFrame = Math.max(this.hitStopFrame, frames)
  }
  public get player (): Actor | undefined {
    return this.actorsMap.get('player')?.[0]
  }
  public addActor (actor: Actor, actorGroup: ActorGroup): void {
    const actors = this.actorsMap.get(actorGroup)
    if (actors != null) {
      actors.push(actor)
      if (actorGroup === 'player') this.battle.player = actor.status ?? null
      actor.onAddedToStage(CHARACTER_GROUPS.some(group => group === actorGroup))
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
  // 自動クリアと手動クリアが重なってもファンファーレは 1 回だけ
  public markCleared (): void {
    if (this.cleared) return
    this.cleared = true
    playStageSound('stage-clear')
  }
  // 戻り値はゲームが 1F 進んだかどうか。停止中の描画更新では行動入力を消費しない
  update (): boolean {
    const pausePressed = this.input.isPressed(KEY_CODE_PAUSE)
    const debugPressed = this.input.isPressed(KEY_CODE_DEBUG)
    const slowPressed = this.input.isPressed(KEY_CODE_SLOW)
    if (pausePressed) this.paused = !this.paused
    const advanced = !pausePressed && (!this.paused || this.input.isPressed(KEY_CODE_STEP))
    if (!advanced && !pausePressed && !debugPressed && !slowPressed) return false
    if (debugPressed) {
      this.debug = !this.debug
      if (!advanced) this.actorsMap.forEach(group => group.forEach(actor => actor.refreshHitDebug()))
    }
    if (slowPressed) this.slow = !this.slow
    if (debugPressed || slowPressed) this.saveLocalStorage()
    if (advanced) {
      this.frame++
      this.advanceFrame()
    }
    if (this.debug || this.paused) {
      const action = this.actionLog?.snapshot()
      if (action && this.battle.stamina.burnout) action.cancelable = false
      this.battle.frameInfo = {
        frame: this.frame, paused: this.paused, slow: this.slow,
        hitStop: this.hitStopFrame, action
      }
    } else if (this.battle.frameInfo) {
      this.battle.frameInfo = null
    }
    return advanced
  }
  private advanceFrame (): void {
    // 最後の敵ののけぞりが切れた次のフレームから、通常時と同じ速度で回復する
    if (!this.battle.combo.active) recoverStamina(this.battle.stamina)
    // ステージクリア判定。クリアした最初のフレームだけ「ステージクリア」を表示する
    if (!this.cleared && this.master.isClear(this)) {
      this.markCleared()
      this.addActor(new Actor(new TextAppearance('ステージクリア'), new StageClearRoutine()), 'ui')
    }
    // サバイバルでは敵が残るため、クリア演出中は戦闘を止めて被弾や落下を防ぐ
    if (this.cleared && this.battle.survivalCount != null) {
      this.updateActors(['ui'])
      this.sweep()
      return
    }
    // ヒットストップ中は増援の待ち時間も止める。生成したキャラはこのフレームから動く
    if (!this.cleared && this.hitStopFrame === 0) {
      this.master.update()
    }
    this.field.updateTileAnimation()
    this.updateActors(CHARACTER_GROUPS)
    this.knockBackSystem.resolve()
    this.updateFloors()
    this.updateActors(OTHER_GROUPS)
    // 全員が動いた後の位置で穴に落とす。落下の割り込みは次のフレームの update から進む
    this.dropIntoPits()
    this.comboSystem.expire()
    // このフレームの停止を消化してから衝突判定する。判定で hitStop(N) されると、次のフレームから N フレーム止まる
    this.hitStopFrame = Math.max(0, this.hitStopFrame - 1)
    this.collide('playerShot', 'enemy')
    this.collide('enemyShot', 'player')
    if (!this.cleared) this.hitSounds.forEach(playStageSound)
    this.hitSounds.clear()
    this.sweep()
    // プレイヤーが死亡して消えた後はカメラを止める
    const player = this.player
    if (player != null) {
      this.field.follow(player)
    }
  }
  private updateActors (groups: readonly ActorGroup[]): void {
    groups.forEach(group => this.actorsMap.get(group)?.forEach(actor => actor.update()))
  }
  // ジャンプや着地が確定してから床で運び、その後に武器や体当たり判定を追従させる
  private updateFloors (): void {
    const { floors } = this.field
    if (this.hitStopFrame > 0 || floors.length === 0) return
    const grounded = new Set<Actor>()
    for (const group of CHARACTER_GROUPS) {
      for (const actor of this.actorsMap.get(group) ?? []) {
        if (actor.exists && actor.hitCircles.length > 0 && !actor.holdsPitFall()) grounded.add(actor)
      }
    }
    // 重なっている場合は手前に描画する床が優先
    for (let i = floors.length - 1; i >= 0; i--) floors[i].update(grounded)
  }
  // 足元の円全体が穴に入り、移動床にもかかっていなければ落下する
  private dropIntoPits () {
    CHARACTER_GROUPS.forEach(group => this.actorsMap.get(group)?.forEach(actor => {
      if (!actor.exists || actor.holdsPitFall() || !this.field.isPit(actor, PIT_FALL_RADIUS)) return
      if (!this.field.floors.some(floor => floor.covers(actor, PIT_FALL_RADIUS))) actor.fallIntoPit()
    }))
  }
  // 攻撃側グループと受ける側グループの衝突判定。重なっていれば両方の hit を呼ぶ。このフレームで消えた Actor は判定しない
  private collide (attackerGroup: ActorGroup, targetGroup: ActorGroup) {
    this.actorsMap.get(attackerGroup)!.forEach(attacker => {
      if (!attacker.exists || attacker.hitCircles.length === 0) return
      // 追従・回転後の全ての円を先に壁と照合する。1 つでも弾かれたら他の円もこのフレームは命中しない
      const circles = attacker.worldHitCircles()
      if (attacker.onShotHitWall) {
        const point = findWallContact(attacker, circles, this.field.walls)
        if (point) {
          attacker.onShotHitWall(point)
          return
        }
      }
      this.actorsMap.get(targetGroup)!.forEach(target => {
        // 無敵中は攻撃側にも命中を通知せず、同じ攻撃が無敵解除後に当たるようにする
        if (!attacker.exists || !target.exists || target.invincible) {
          return
        }
        // フィールド上の座標（hitCircles）どうしで判定する。getBounds() は画面上の座標なので使わない
        if (circlesOverlap(circles, target.worldHitCircles())) {
          const hp = target.status?.hp
          attacker.hit(target)
          target.hit(attacker)
          // 多段攻撃の再命中待ちなど、重なっただけの相手には切り替えない
          if (targetGroup === 'enemy' && hp != null && target.status && target.status.hp < hp) {
            // 最後に攻撃した敵を先頭にし、同じ個体は重複させない
            const others = this.battle.targets.filter(status => status !== target.status)
            this.battle.targets = [target.status, ...others].slice(0, 2)
          }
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
        if (actor.status && this.battle.targets.includes(actor.status)) {
          this.battle.targets = this.battle.targets.filter(status => status !== actor.status)
        }
        actor.removeFromParent()
        actor.finalize()
      })
    } while (deadActors.length > 0)
  }
}
