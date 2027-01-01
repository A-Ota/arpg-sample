import type { ActionContext } from '../../action/PlayerAction'
import type { Actor } from '../../actor/Actor'
import { RoutineBase } from '../RoutineBase'
import { moveShot } from '../Util'
import { applyWeaponHit, WeaponHit } from './MeleeWeaponRoutine'

// 行動をキャンセルしても弾は飛び続け、命中通知は投げたときの行動にだけ返す
export class ThrownKnifeRoutine extends RoutineBase {
  constructor (private dx: number, private dy: number, private frames: number,
    private hit: WeaponHit, private ctx: ActionContext) {
    super()
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let i = 0; i < this.frames; i++) {
      if (!moveShot(this.actor, this.dx, this.dy)) break
      yield
    }
    this.actor.kill()
  }

  onHit (other: Actor): void {
    applyWeaponHit(this.actor, other, this.actor, this.hit, this.ctx)
    this.actor.kill()
  }
}
