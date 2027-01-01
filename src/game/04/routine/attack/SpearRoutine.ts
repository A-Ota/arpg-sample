import type { ActionContext } from '../../action/PlayerAction'
import { Actor } from '../../actor/Actor'
import { getStage } from '../../stage/Stage'
import { calcMoveXY } from '../../Util'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { spawnHitMark, wait } from '../Util'

// 構えから突き終わりまで手元をプレイヤーの前に置く（ピクセル）
const FORWARD_OFFSET = 8
// 穂先から手元まで連続した細い判定。敵に当たっても奥の判定を残す
const THRUST = [46, 36, 26, 16, 6].map(distance => ({ x: 0, y: -distance, radius: 5 }))

export class SpearRoutine extends RoutineBase {
  public frame = 'idx_000'
  private hitActors = new Set<Actor>()
  private finishing = false

  constructor (private ctx: ActionContext) {
    super()
  }

  beginThrust (finishing: boolean): void {
    this.hitActors.clear()
    this.finishing = finishing
  }

  pose (index: number): void {
    this.frame = 'idx_' + String(index).padStart(3, '0')
    this.actor.hitCircles = index >= 8 && index <= 10 ? THRUST : []
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    const { actor: parent, state } = this.ctx
    const [dx, dy] = calcMoveXY(state.direction, FORWARD_OFFSET)
    this.actor.rotation = Math.atan2(dx, -dy)
    while (true) {
      this.actor.position.set(parent.x + dx, parent.y + dy)
      yield
    }
  }

  onHit (other: Actor): void {
    if (this.hitActors.has(other)) return
    this.hitActors.add(other)
    this.ctx.hit = true
    spawnHitMark(this.actor, other)
    getStage().comboSystem.recordHit(other)
    other.interrupt(new DamagedRoutine(2))
    other.interrupt(new KnockBackRoutine(this.ctx.actor, this.finishing ? 'normal' : 'weak'))
    getStage().hitStop(6)
  }
}
