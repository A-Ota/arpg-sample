import type { ActionContext } from '../../action/PlayerAction'
import { Actor } from '../../actor/Actor'
import { FrameSelectAppearance } from '../../appearance/FrameSelectAppearance'
import { getStage } from '../../stage/Stage'
import type { HitSound } from '../../stage/StageSounds'
import { calcMoveXY, CircleLike } from '../../Util'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { spawnHitMark } from '../Util'

type KnockBack = 'normal' | 'weak' | null

// 技の側でコマと判定を同時に指定する近接武器。1 撃の間に複数の敵に当てられる。
export class MeleeWeaponRoutine extends RoutineBase {
  public frame = 'idx_000'
  private hitActors = new Set<Actor>()
  private mirrored = false

  constructor (private ctx: ActionContext, public offset: number, private damage: number,
    private hitSound: HitSound = 'impact', private knockBack: KnockBack = 'normal') {
    super()
  }

  equip (sheet: string, mirrored = false): Actor {
    const weapon = new Actor(new FrameSelectAppearance(sheet, this, 0.8, mirrored), this)
    const [dx, dy] = calcMoveXY(this.ctx.state.direction, 1)
    weapon.rotation = Math.atan2(dx, -dy)
    this.mirrored = mirrored
    this.ctx.addMeleeWeapon(weapon)
    return weapon
  }

  pose (index: number, circles: CircleLike[] = []): void {
    this.frame = 'idx_' + String(index).padStart(3, '0')
    this.actor.hitCircles = this.mirrored ? circles.map(c => ({ ...c, x: -c.x })) : circles
  }

  nextStrike (knockBack: KnockBack): void {
    this.hitActors.clear()
    this.knockBack = knockBack
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    // プレイヤーの移動と壁からの反動が確定してから、回転後の手元に合わせる
    const parent = this.ctx.actor
    while (true) {
      const angle = this.actor.rotation
      this.actor.position.set(parent.x + Math.sin(angle) * this.offset, parent.y - Math.cos(angle) * this.offset)
      yield
    }
  }

  onHit (other: Actor): void {
    if (this.hitActors.has(other)) return
    this.hitActors.add(other)
    this.ctx.hit = true
    spawnHitMark(this.actor, other, this.hitSound)
    getStage().comboSystem.recordHit(other)
    other.interrupt(new DamagedRoutine(this.damage))
    if (this.knockBack) other.interrupt(new KnockBackRoutine(this.ctx.actor, this.knockBack))
    getStage().hitStop(6)
  }
}
