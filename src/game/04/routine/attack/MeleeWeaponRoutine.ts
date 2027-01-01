import type { ActionContext } from '../../action/PlayerAction'
import type { Actor } from '../../actor/Actor'
import { getStage } from '../../stage/Stage'
import type { HitSound } from '../../stage/StageSounds'
import { calcMoveXY, directionRotation } from '../../Util'
import { DamagedRoutine, DamageType } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine, KnockBackType } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { spawnHitMark } from '../Util'

export type MeleeWeaponSpec = {
  forwardOffset: number // 手元を前にずらす距離（px）
  damage: number
  damageType: DamageType
  knockBack: KnockBackType
  hitStop: number // フレーム
  sound: HitSound
}

// 技の進行は行動側に任せ、武器は持ち主への追従と命中処理だけを行う
export class MeleeWeaponRoutine extends RoutineBase {
  private readonly hitActors = new Set<Actor>()

  constructor (private ctx: ActionContext, private spec: MeleeWeaponSpec) {
    super()
  }

  // 複数の円やコマをまたいでも、次の段に移るまでは同じ相手に 1 回だけ当たる
  resetHits (): void {
    this.hitActors.clear()
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    const { actor: parent, state } = this.ctx
    while (true) {
      // 踏み込み、壁反動、移動床で持ち主の位置が確定したあとに合わせる
      const [dx, dy] = calcMoveXY(state.direction, this.spec.forwardOffset)
      this.actor.position.set(parent.x + dx, parent.y + dy)
      this.actor.rotation = directionRotation(state.direction)
      yield
    }
  }

  onHit (other: Actor): void {
    if (this.hitActors.has(other)) return
    this.hitActors.add(other)
    this.ctx.hit = true
    const { damage, damageType, knockBack, hitStop, sound } = this.spec
    spawnHitMark(this.actor, other, sound)
    getStage().comboSystem.recordHit(other)
    other.interrupt(new DamagedRoutine(damage, damageType))
    other.interrupt(new KnockBackRoutine(this.ctx.actor, knockBack))
    getStage().hitStop(hitStop)
  }
}
