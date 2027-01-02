import type { ActionContext } from '../../action/PlayerAction'
import type { Actor } from '../../actor/Actor'
import { getStage } from '../../stage/Stage'
import type { HitSound } from '../../stage/StageSounds'
import { calcMoveXY } from '../../Util'
import { DamagedRoutine, DamageType } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine, KnockBackType } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { spawnHitMark } from '../Util'

export type WeaponHit = {
  damage: number
  damageType: DamageType
  knockBack: KnockBackType | null
  hitStop: number // フレーム
  sound: HitSound
}

export type MeleeWeaponSpec = WeaponHit & {
  forwardOffset: number // 手元を前にずらす距離（px）
  signedRotation?: boolean // -π〜π で初期角を求める。回転斬りの 8 方向への丸めに影響する
  followRotation?: boolean // 振り回す武器は 8 方向に丸めず回転角に沿って手元も動かす
}

// 投げナイフは弾、近接攻撃は持ち主を吹き飛ばしの起点にする
export function applyWeaponHit (weapon: Actor, other: Actor, attacker: Actor, hit: WeaponHit, ctx: ActionContext): void {
  spawnHitMark(weapon, other, hit.sound)
  getStage().comboSystem.recordHit(other, ctx)
  other.interrupt(new DamagedRoutine(hit.damage, hit.damageType))
  if (hit.knockBack) other.interrupt(new KnockBackRoutine(attacker, hit.knockBack))
  getStage().hitStop(hit.hitStop)
}

// 技の進行は行動側に任せ、武器は持ち主への追従と命中処理だけを行う
export class MeleeWeaponRoutine extends RoutineBase {
  private readonly hitActors = new Set<Actor>()
  private hit: WeaponHit

  constructor (private ctx: ActionContext, private spec: MeleeWeaponSpec) {
    super()
    this.hit = spec
  }

  // 槍の最終段や回転斬りの最終周だけ吹き飛ばし方を変えられる
  resetHits (knockBack = this.spec.knockBack): void {
    this.hitActors.clear()
    this.hit = { ...this.spec, knockBack }
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    const { actor: parent, state } = this.ctx
    const { forwardOffset, followRotation } = this.spec
    while (true) {
      // 踏み込み、壁反動、移動床で持ち主の位置が確定したあとに合わせる
      const [dx, dy] = followRotation
        ? [Math.sin(this.actor.rotation) * forwardOffset, -Math.cos(this.actor.rotation) * forwardOffset]
        : calcMoveXY(state.direction, forwardOffset)
      this.actor.position.set(parent.x + dx, parent.y + dy)
      yield
    }
  }

  onHit (other: Actor): void {
    if (this.hitActors.has(other)) return
    this.hitActors.add(other)
    applyWeaponHit(this.actor, other, this.ctx.actor, this.hit, this.ctx)
  }
}
