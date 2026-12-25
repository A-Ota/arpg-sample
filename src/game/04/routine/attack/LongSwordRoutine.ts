import { Actor } from "../../actor/Actor"
import { getStage } from "../../stage/Stage"
import { calcMoveXY, CircleLike, Dir8State } from "../../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { KnockBackRoutine } from "../interrupt/KnockBackRoutine"
import { spawnHitMark } from "../Util"
import { RoutineBase } from "../RoutineBase"

// 武器をプレイヤーの中心から向いている方向へずらす距離（ピクセル）
const FORWARD_OFFSET = 6

// 持ち主（parent）の位置に追従する。再生が終わったら WeaponAppearance が Actor を消す。
// mirrored なら逆向きに振る（当たり判定を左右反転する）
export class LongSwordRoutine extends RoutineBase {
  // この一振りで当たった相手
  private hitActorSet = new Set<Actor>()
  constructor (private parent: Actor, private dir8State: Dir8State, private mirrored: boolean, private onHitCallback: (other: Actor) => void) {
    super()
  }
  private setHitCircles (circles: CircleLike[]): void {
    this.actor.hitCircles = this.mirrored ? circles.map(c => ({ ...c, x: -c.x })) : circles
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let i = 0; i < 16; i++) {
      const direction = this.dir8State.direction
      const [x, y] = calcMoveXY(direction, FORWARD_OFFSET)
      this.actor.position.set(this.parent.x + x, this.parent.y + y)
      if (i === 5) {
        this.setHitCircles([{ x: -18, y: -16, radius: 6 }])
      }
      if (i === 8) {
        this.setHitCircles([{ x: 16, y: -18, radius: 6 }, { x: 0, y: -21, radius: 8 }, { x: -16, y: -18, radius: 6 }])
      }
      if (i === 10) {
        this.setHitCircles([{ x: 18, y: -16, radius: 6 }])
      }
      if (i === 13) {
        this.setHitCircles([])
      }
      yield
    }
    this.actor.kill()
  }
  // 当たった位置（武器と相手の円の接点）にヒットマークを出し、相手にダメージを与える
  onHit (other: Actor): void {
    // 一振りで同じ敵に複数回当たらないようにする
    if (this.hitActorSet.has(other)) {
      return
    }
    this.hitActorSet.add(other)
    this.onHitCallback(other)
    spawnHitMark(this.actor, other)
    // 相手にダメージを与える。被弾の点滅中に当たったらコンボ
    if (other.isInterruptedBy(DamagedRoutine)) {
      console.log('Combo hit (LongSword)')
    }
    other.interrupt(new DamagedRoutine(2))
    other.interrupt(new KnockBackRoutine(this.parent))
    // ヒットストップ
    getStage().hitStop(6)

    super.onHit(other)
  }
}
