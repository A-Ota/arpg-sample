import { swingRod } from '../../action/Fireball'
import { Actor } from '../../actor/Actor'
import { getStage } from '../../stage/Stage'
import { direction8, Dir8State, EPSILON } from '../../Util'
import { shootFire } from '../attack/FireballRoutine'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { PitFallRoutine } from '../interrupt/PitFallRoutine'
import { RoutineBase } from '../RoutineBase'
import { chaseTarget } from './Chase'

const WALK_SPEED = 0.5 // ピクセル/フレーム
const ATTACK_RANGE = 140 // 中心間の距離（ピクセル）
const COOLDOWN_FRAMES = 60 // 杖の硬直後、移動しながら次の攻撃を待つフレーム数

export class WitchRoutine extends RoutineBase {
  private cast: Generator<void, void, unknown> | null = null

  constructor (private dir8State: Dir8State) {
    super()
  }

  onHit (): void {
    if (this.actor.isInterruptedBy(DamagedRoutine)) this.cast?.return()
  }

  onFallIntoPit (): void {
    this.cast?.return()
    this.actor.interrupt(new PitFallRoutine(this.dir8State))
  }

  // 通路では間合いより入場を優先する。体が入りきった時点から境界を壁として扱う
  private *enterPlayArea (): Generator<void, void, unknown> {
    const bounds = getStage().field.playBounds
    if (!bounds) return
    const { left, top, right, bottom } = bounds
    const half = this.actor.hitSize / 2
    const inside = () => this.actor.x >= left + half && this.actor.x <= right - half &&
      this.actor.y >= top + half && this.actor.y <= bottom - half
    const center = { x: (left + right) / 2, y: (top + bottom) / 2 }
    const enter = chaseTarget(this.actor, this.dir8State, WALK_SPEED, center)
    this.actor.stayInPlayBounds = inside()
    while (!this.actor.stayInPlayBounds) {
      enter.next()
      this.actor.stayInPlayBounds = inside()
      yield
    }
  }

  private attack (player: Actor): Generator<void, void, unknown> {
    return swingRod(this.actor, this.dir8State, origin => {
      // 振り始めから移動した分も含め、射出の瞬間の位置を狙う。発射後は追尾しない
      if (!player.exists || player.status?.hp === 0) return
      const dx = player.x - this.actor.x
      const dy = player.y - this.actor.y
      this.dir8State.direction = direction8(dx, dy)
      const angle = Math.atan2(dy, dx)
      shootFire(this.actor, [Math.cos(angle), Math.sin(angle)], { group: 'enemyShot', origin })
    })
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    yield* this.enterPlayArea()
    const chase = chaseTarget(this.actor, this.dir8State, WALK_SPEED)
    let cooldown = 0
    while (true) {
      const player = getStage().player
      if (!player?.exists || player.status?.hp === 0) {
        yield
        continue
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
          this.cast = this.attack(player)
          yield* this.cast
          this.cast = null
          cooldown = COOLDOWN_FRAMES
          continue
        }
      }
      if (cooldown > 0) cooldown--
      yield
    }
  }
}
