import type { PointData } from 'pixi.js'
import { swingRod } from '../../action/Rod'
import { Actor } from '../../actor/Actor'
import { ChasePath } from '../../stage/ChasePath'
import { getStage } from '../../stage/Stage'
import { circlesOverlap, direction8, Dir8State, EPSILON, SPECIAL_CHARGE_FRAMES } from '../../Util'
import { shootFire } from '../attack/FireballRoutine'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { PitFallRoutine } from '../interrupt/PitFallRoutine'
import { RoutineBase } from '../RoutineBase'
import { chaseTarget } from './Chase'

const WALK_SPEED = 0.5 // ピクセル/フレーム
const ATTACK_RANGE = 140 // 中心間の距離（ピクセル）
const COOLDOWN_FRAMES = 60 // 杖の硬直後、移動しながら次の攻撃を待つフレーム数
const WARP_STEP = 16 // 着地点を探す距離の刻み（ピクセル）
// プレイヤーを挟んだ反対側に限定し、正反対から左右に 22.5 度ずつ広げる
const WARP_ANGLES = [0, 1, -1, 2, -2, 3, -3].map(n => n * Math.PI / 8)
const WARP_FADE_FRAMES = 10 // 消失・出現それぞれにかけるフレーム数

export class WitchRoutine extends RoutineBase {
  private action: Generator<void, void, unknown> | null = null
  private warpPending = false

  constructor (private dir8State: Dir8State) {
    super()
  }

  onHit (): void {
    if (!this.actor.isInterruptedBy(DamagedRoutine)) return
    this.action?.return()
    // のけぞり中は通常ルーチンが止まる。追撃でのけぞりが更新されても予約は 1 回分だけ
    this.warpPending = this.actor.status?.level === 3
  }

  onFallIntoPit (): void {
    this.action?.return()
    this.actor.interrupt(new PitFallRoutine(this.dir8State))
  }

  // 入場もワープも、壁判定の全体がプレイ範囲に収まる位置を使う
  private insidePlayArea ({ x, y }: PointData): boolean {
    const { playBounds, mapWidth, mapHeight } = getStage().field
    const { left, top, right, bottom } = playBounds ?? { left: 0, top: 0, right: mapWidth, bottom: mapHeight }
    const half = this.actor.hitSize / 2
    return x >= left + half && x <= right - half && y >= top + half && y <= bottom - half
  }

  private *attack (player: Actor, wall: boolean): Generator<void, void, unknown> {
    if (wall) {
      // ウィッチ自身の時間で発動演出を進める。被弾や落下で中断された場合も輪を消す
      try {
        for (let remaining = SPECIAL_CHARGE_FRAMES; remaining > 0; remaining--) {
          this.dir8State.specialChargeFrames = remaining
          yield
        }
      } finally {
        this.dir8State.specialChargeFrames = 0
      }
    }
    yield* swingRod(this.actor, this.dir8State, origin => {
      // 振り始めから移動した分も含め、射出の瞬間の位置を狙う。発射後は追尾しない
      if (!player.exists || player.status?.hp === 0) return
      const dx = player.x - this.actor.x
      const dy = player.y - this.actor.y
      this.dir8State.direction = direction8(dx, dy)
      const angle = Math.atan2(dy, dx)
      shootFire(this.actor, [Math.cos(angle), Math.sin(angle)], { group: 'enemyShot', origin, wall })
    })
  }

  private *warpCandidates (player: Actor): Generator<PointData, void, unknown> {
    const { actorsMap } = getStage()
    const others = (actorsMap.get('enemy') ?? []).filter(other => other !== this.actor && other.exists)
    const occupied = [player, ...others].flatMap(other => other.worldHitCircles())
    const across = Math.atan2(player.y - this.actor.y, player.x - this.actor.x)
    // プレイヤーの向こう側で射撃の間合いを取る。足場がなければ 1 タイルずつ近くを探す
    for (let r = ATTACK_RANGE; r >= this.actor.hitSize; r -= WARP_STEP) {
      for (const offset of WARP_ANGLES) {
        const point = { x: player.x + r * Math.cos(across + offset), y: player.y + r * Math.sin(across + offset) }
        if (!this.insidePlayArea(point) || circlesOverlap(this.actor.worldHitCircles(point), occupied)) continue
        yield point
      }
    }
  }

  private *warp (player: Actor): Generator<void, void, unknown> {
    const path = new ChasePath(getStage().field, this.actor)
    const findDestination = () => path.firstReachable(this.actor, this.warpCandidates(player))
    if (!findDestination()) return
    const wasInvincible = this.actor.invincible
    try {
      // 消え始めから再出現の最終フレームまで無敵。押し合い判定は残す
      this.actor.invincible = true
      for (let frame = 1; frame <= WARP_FADE_FRAMES; frame++) {
        this.dir8State.warpProgress = frame / WARP_FADE_FRAMES
        yield
      }
      // 消える間も他のキャラは動く。移る瞬間に足場を選び直し、塞がれていたら元の位置に戻る
      const destination = player.exists && player.status?.hp !== 0 && findDestination()
      if (destination) {
        this.actor.position.set(destination.x, destination.y)
        this.actor.stayInPlayBounds = true
        this.dir8State.direction = direction8(player.x - destination.x, player.y - destination.y)
      }
      for (let frame = WARP_FADE_FRAMES; frame >= 1; frame--) {
        this.dir8State.warpProgress = frame / WARP_FADE_FRAMES
        yield
      }
    } finally {
      this.actor.invincible = wasInvincible
      this.dir8State.warpProgress = undefined
    }
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    const bounds = getStage().field.playBounds
    let enter = bounds && !this.insidePlayArea(this.actor) ? chaseTarget(this.actor, this.dir8State, WALK_SPEED, {
      destination: { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 }
    }) : null
    this.actor.stayInPlayBounds = !!bounds && !enter
    const chase = chaseTarget(this.actor, this.dir8State, WALK_SPEED)
    // Lv.2 以上は SP と通常の火球を交互に使う
    const canUseSpecial = (this.actor.status?.level ?? 1) >= 2
    let special = canUseSpecial
    let cooldown = 0
    while (true) {
      const player = getStage().player
      if (!player?.exists || player.status?.hp === 0) {
        yield
        continue
      }
      if (this.warpPending) {
        this.warpPending = false
        this.action = this.warp(player)
        yield* this.action
        this.action = null
        continue
      }
      // 通路では間合いより入場を優先。被弾後のワープでも場内に入れば入場を終える
      if (enter) {
        if (!this.actor.stayInPlayBounds) {
          enter.next()
          this.actor.stayInPlayBounds = this.insidePlayArea(this.actor)
          yield
          continue
        }
        enter = null
      }
      const dx = player.x - this.actor.x
      const dy = player.y - this.actor.y
      const distance = Math.hypot(dx, dy)
      if (distance > ATTACK_RANGE + EPSILON) {
        chase.next()
      } else {
        // 追跡の最後の一歩を許容し、間合いの境目で前後に振動させない。
        // 後ろの地形は調べず、壁やプレイ範囲の端で下がれなければその場で撃つ
        const retreat = distance > 0 && distance <= ATTACK_RANGE - WALK_SPEED + EPSILON
        const moving = retreat && !this.actor.move(-dx / distance * WALK_SPEED, -dy / distance * WALK_SPEED)
        this.dir8State.direction = moving ? direction8(-dx, -dy) : direction8(dx, dy)
        if (!moving && cooldown === 0) {
          this.action = this.attack(player, special)
          yield* this.action
          this.action = null
          special = canUseSpecial && !special
          cooldown = COOLDOWN_FRAMES
          continue
        }
      }
      if (cooldown > 0) cooldown--
      yield
    }
  }
}
