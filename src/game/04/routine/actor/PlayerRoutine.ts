import type { PointData } from 'pixi.js'
import { ActionEnd, ActionFrameLog } from '../../action/ActionFrameLog'
import { ActionContext, ActionMove, EquippedActions, MovementCancel, PlayerAction, WALK_SPEED } from '../../action/PlayerAction'
import { Actor } from '../../actor/Actor'
import { ACTION_BUTTONS, ActionButton, BUTTON_CODES } from '../../GamepadSettings'
import { getStage, KEY_CODE_DOWN, KEY_CODE_LEFT, KEY_CODE_RIGHT, KEY_CODE_SPECIAL, KEY_CODE_UP } from '../../stage/Stage'
import { spendStamina } from '../../system/Stamina'
import { calcMoveXY, Dir8State, SPECIAL_CHARGE_FRAMES } from '../../Util'
import { RoutineBase } from '../RoutineBase'
import { spawnHitMarkAt } from '../Util'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { PitFallRoutine } from '../interrupt/PitFallRoutine'
import { WeaponRecoilRoutine } from '../interrupt/WeaponRecoilRoutine'

// ヒット前の先行入力の有効期間（フレーム）
const RESERVE_FRAMES_BEFORE_HIT = 4
// 慣性を引き継いだ攻撃の毎フレームの減速率と停止速度（ピクセル/フレーム）
const SLIDE_DECAY = 0.85
const SLIDE_MIN_SPEED = 0.5
const PIT_FALL_DAMAGE = 2

type Command = { button: ActionButton, action: PlayerAction, move: ActionMove, special: boolean }
type ActiveAction = Command & {
  context: ActionContext
  comboIndex: number
  routine: Generator<void, void, unknown>
  log: ActionFrameLog
}

export class PlayerRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  private active: ActiveAction | null = null
  private reserved: Command | null = null
  private reservedFrames = 0
  private groundPosition: PointData = { x: 0, y: 0 }

  constructor (private dir8State: Dir8State, private actions: EquippedActions = getStage().actions) {
    super()
  }

  private readDirection (): number | null {
    const input = getStage().input
    const left = input.isPressing(KEY_CODE_LEFT)
    const right = input.isPressing(KEY_CODE_RIGHT)
    const up = input.isPressing(KEY_CODE_UP)
    const down = input.isPressing(KEY_CODE_DOWN)
    if (left) return down ? 1 : up ? 7 : 4
    if (right) return down ? 3 : up ? 9 : 6
    return up ? 8 : down ? 2 : null
  }

  // 物理ボタンの設定は入力側で解決済み。先行入力中に SP を離しても技は変えない。
  // 同時押しは先行入力できる行動を優先し、未解放の必殺技は通常の行動として扱う
  private readCommand (): Command | null {
    const input = getStage().input
    let pressed: Command | null = null
    for (const button of ACTION_BUTTONS) {
      const action = this.actions[button]
      if (!action || !input.isPressed(BUTTON_CODES[button])) continue
      const special = input.isPressing(KEY_CODE_SPECIAL) ? action.special : undefined
      if (special && getStage().comboSystem.usedSpecial(button)) continue
      const command = { button, action, move: special ?? action.run, special: !!special }
      if (special || action.bufferable) return command
      pressed ??= command
    }
    return pressed
  }

  private cancelAction (reason: Exclude<ActionEnd, '完了'>): void {
    this.active?.log.finish(reason)
    this.active?.routine.return()
    this.active = null
    this.reserved = null
  }

  onHit (): void {
    if (!this.actor.isInterruptedBy(DamagedRoutine)) return
    this.active?.context.onDamage?.()
    this.cancelAction('被弾')
  }

  holdsPitFall (): boolean {
    return this.active?.context.holdsPitFall ?? false
  }

  onFallIntoPit (): void {
    this.cancelAction('落下')
    this.actor.interrupt(new PitFallRoutine(this.dir8State, { position: this.groundPosition, damage: PIT_FALL_DAMAGE }))
  }

  private addMeleeWeapon (weapon: Actor): void {
    if (this.active) this.active.log.weapon = weapon
    weapon.position.set(this.actor.x, this.actor.y)
    weapon.onShotHitWall = point => {
      spawnHitMarkAt(point)
      this.cancelAction('壁反動')
      this.actor.interrupt(new WeaponRecoilRoutine())
    }
    getStage().addActor(weapon, 'playerShot')
  }

  // 連撃の段数はその武装の現在のレベルで解放された分だけ。必殺技からは別の必殺技へ繋げる
  private followUp (current: ActiveAction, next: Command): ActionMove | undefined {
    if (next.special) return current.special && next.action === current.action ? undefined : next.move
    if (current.special || next.action !== current.action) return
    return current.action.followUps?.[current.comboIndex]
  }

  private *execute ({ move, special }: Command, ctx: ActionContext, invincible: boolean): Generator<void, void, unknown> {
    const wasInvincible = this.actor.invincible
    try {
      if (invincible) this.actor.invincible = true
      if (special) {
        this.dir8State.specialChargeFrames = SPECIAL_CHARGE_FRAMES
        getStage().hitStop(SPECIAL_CHARGE_FRAMES)
        yield
        this.dir8State.specialChargeFrames = 0
      }
      yield* move(ctx)
      this.active?.log.finish('完了')
    } finally {
      getStage().actionLog = undefined
      // 連撃への移行、壁反動、穴への落下でもこの技が付けた無敵だけを解除する
      if (invincible) this.actor.invincible = wasInvincible
      if (special) this.dir8State.specialChargeFrames = 0
      this.dir8State.attacking = false
    }
  }

  private start (command: Command, comboIndex = 0, cancel?: MovementCancel): void {
    // 先行入力の時点では消費しない。攻撃・ダッシュのどちらからでもキャンセル SP は半額
    const canceling = this.active != null
    if (canceling) this.cancelAction('キャンセル')
    this.reserved = null
    // 通常・SP ダッシュの走行を直接キャンセルした通常攻撃は追加消費なし
    const freeAttack = cancel && !command.special && !command.action.movement
    if (comboIndex === 0 && !freeAttack) {
      spendStamina(getStage().battle.stamina, canceling && command.special ? 0.5 : 1)
    }
    if (command.special) getStage().comboSystem.recordSpecial(command.button)
    // 初撃も連撃も技が成立したときの入力で振り向く。必殺技の発動停止中にキーを離しても向きを保つ
    this.dir8State.direction = this.readDirection() ?? this.dir8State.direction
    const momentum = cancel && {
      direction: cancel.direction === 'facing' ? this.dir8State.direction : cancel.direction,
      nextSpeed: cancel.nextSpeed
    }
    const context: ActionContext = {
      actor: this.actor,
      specialButton: command.special ? command.button : undefined,
      state: this.dir8State,
      readDirection: () => this.readDirection(),
      addMeleeWeapon: weapon => this.addMeleeWeapon(weapon),
      hit: false,
      cancelable: false,
      momentum,
      slideSpeed: command.action.slide && momentum ? momentum.nextSpeed() : 0
    }
    const invincible = command.special || !!cancel?.invincible
    const log = new ActionFrameLog(command.button, command.action, command.special, comboIndex, context)
    getStage().actionLog = log
    this.active = { ...command, context, comboIndex, routine: this.execute(command, context, invincible), log }
    if (this.active.routine.next().done) this.active = null
  }

  private updateAction (next: Command | null): void {
    const current = this.active
    if (current) {
      current.log.sampleWeapon()
      const followUp = next && this.followUp(current, next)
      if (next && followUp && current.context.hit && current.context.cancelable) {
        this.start({ ...next, move: followUp }, next.special ? 0 : current.comboIndex + 1)
        return
      }
      const cancel = current.context.movementCancel
      if (cancel && next && next.action !== current.action) {
        this.start(next, 0, cancel)
        return
      }
      if (!current.routine.next().done) {
        // 命中後も、未解放の連撃などは硬直が終わるまで持ち越さない
        if (this.reserved && !(current.context.hit && followUp) && --this.reservedFrames < 0) {
          this.reserved = null
        }
        return
      }
      this.active = null
    }
    if (next) {
      this.start(next)
      return
    }
    const direction = this.readDirection()
    if (direction != null) {
      this.actor.move(...calcMoveXY(direction, WALK_SPEED))
      this.dir8State.direction = direction
    }
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    try {
      while (true) {
        // 復帰時には移動床が離れていることがあるので、穴の上では復帰地点を更新しない
        if (!getStage().field.isPit(this.actor)) {
          this.groundPosition = { x: this.actor.x, y: this.actor.y }
        }
        // 先行入力の後に同じ SP の弾が命中した場合は、予約を次のコンボへ持ち越さない
        if (this.reserved?.special && getStage().comboSystem.usedSpecial(this.reserved.button)) this.reserved = null
        // 使い切った技は最後まで進める。満タンに戻るまで歩行以外の入力は予約もしない
        const pressed = getStage().battle.stamina.burnout || this.active?.context.ignoreInput ? null : this.readCommand()
        if (pressed?.special || pressed?.action.bufferable) {
          this.reserved = pressed
          this.reservedFrames = RESERVE_FRAMES_BEFORE_HIT
        }
        if (this.dir8State.specialChargeFrames) {
          // プレイヤーの発動演出は全体停止に合わせて進める
          this.dir8State.specialChargeFrames = getStage().hitStopFrame
        }
        if (getStage().hitStopFrame === 0) {
          this.updateAction(this.reserved ?? pressed)
          const ctx = this.active?.context
          if (ctx && ctx.slideSpeed > 0 && getStage().hitStopFrame === 0) {
            // 滑る向きはキャンセル成立時に確定し、その後の入力では曲げない
            this.actor.move(...calcMoveXY(ctx.momentum?.direction ?? this.dir8State.direction, ctx.slideSpeed))
            ctx.slideSpeed *= SLIDE_DECAY
            if (ctx.slideSpeed < SLIDE_MIN_SPEED) ctx.slideSpeed = 0
          }
        }
        this.active?.log.count(!!this.dir8State.specialChargeFrames, getStage().hitStopFrame > 0)
        yield
      }
    } finally {
      this.cancelAction('中断')
    }
  }
}
