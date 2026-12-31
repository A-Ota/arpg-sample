import type { ActionContext } from '../../action/PlayerAction'
import { Actor } from '../../actor/Actor'
import { FrameSelectAppearance } from '../../appearance/FrameSelectAppearance'
import { getStage } from '../../stage/Stage'
import { calcMoveXY } from '../../Util'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { spawnHitMark } from '../Util'

const FORWARD_OFFSET = 6
// idx_003〜013 の刃に沿って手元と剣先に判定を置く。座標は手元からの相対位置。
const SWEEP_START = 3
const SWEEP = [
  [-32, -17], [-26, -25], [-19, -31], [-11, -35], [-2, -37], [8, -36],
  [17, -33], [26, -27], [32, -19], [36, -11], [37, -2]
].map(([x, y]) => [{ x: x / 2, y: y / 2, radius: 9 }, { x, y, radius: 9 }])

export class LargeSwordRoutine extends RoutineBase {
  public frame = 'idx_000'
  private hitActors = new Set<Actor>()
  private lastTurn = false

  constructor (private ctx: ActionContext, private move: 'first' | 'second' | 'spin') {
    super()
  }

  equip (sheet: string): Actor {
    const weapon = new Actor(new FrameSelectAppearance(sheet, this, 0.8, this.move === 'second'), this)
    const [dx, dy] = calcMoveXY(this.ctx.state.direction, 1)
    weapon.rotation = Math.atan2(dx, -dy)
    this.ctx.addMeleeWeapon(weapon)
    return weapon
  }

  private pose (index: number): void {
    this.frame = 'idx_' + String(index).padStart(3, '0')
    const circles = SWEEP[index - SWEEP_START] ?? []
    this.actor.hitCircles = this.move === 'second' ? circles.map(c => ({ ...c, x: -c.x })) : circles
  }

  swing (index: number): void {
    this.pose(index)
    this.ctx.state.attacking = index >= SWEEP_START
    this.ctx.cancelable = index >= SWEEP_START + SWEEP.length
  }

  // 真上に振った絵と判定を一緒に回す。最後の 1 周だけ吹き飛ばす
  beginTurn (lastTurn: boolean): void {
    this.pose(7)
    this.hitActors.clear()
    this.lastTurn = lastTurn
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    // プレイヤーの移動と壁からの反動が確定してから、回転後の手元に合わせる
    const parent = this.ctx.actor
    while (true) {
      const angle = this.actor.rotation
      this.actor.position.set(parent.x + Math.sin(angle) * FORWARD_OFFSET, parent.y - Math.cos(angle) * FORWARD_OFFSET)
      yield
    }
  }

  onHit (other: Actor): void {
    if (this.hitActors.has(other)) return
    this.hitActors.add(other)
    this.ctx.hit = true
    spawnHitMark(this.actor, other, 'slash')
    getStage().comboSystem.recordHit(other)
    other.interrupt(new DamagedRoutine(this.move === 'spin' ? 2 : 3, 'strong'))
    if (this.move !== 'spin' || this.lastTurn) {
      other.interrupt(new KnockBackRoutine(this.ctx.actor, this.move === 'first' ? 'weak' : 'normal'))
    }
    getStage().hitStop(9)
  }
}
