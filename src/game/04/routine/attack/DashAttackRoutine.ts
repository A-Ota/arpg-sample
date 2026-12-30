import type { ActionContext } from '../../action/PlayerAction'
import type { Actor } from '../../actor/Actor'
import { getStage } from '../../stage/Stage'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { spawnHitMark } from '../Util'

const DAMAGE = 3
const HIT_STOP = 4 // フレーム

export class DashAttackRoutine extends RoutineBase {
  private hitActors = new Set<Actor>()

  constructor (private ctx: ActionContext) {
    super()
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      this.actor.position.set(this.ctx.actor.x, this.ctx.actor.y)
      yield
    }
  }

  onHit (other: Actor): void {
    // 敵を通り抜ける間に重なり続けても、1 回の突進で各敵に 1 回だけ当てる
    if (this.hitActors.has(other)) return
    this.hitActors.add(other)
    this.ctx.hit = true
    spawnHitMark(this.actor, other)
    getStage().comboSystem.recordHit(other)
    other.interrupt(new DamagedRoutine(DAMAGE))
    other.interrupt(new KnockBackRoutine(this.ctx.actor))
    getStage().hitStop(HIT_STOP)
  }
}
