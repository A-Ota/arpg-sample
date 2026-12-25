import { Actor } from "../../actor/Actor"
import { getStage } from "../../stage/Stage"
import { calcMoveXY, Dir8State } from "../../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { KnockBackRoutine } from "../interrupt/KnockBackRoutine"
import { spawnHitMark } from "../Util"
import { RoutineBase } from "../RoutineBase"

// ナイフをプレイヤーの中心から向いている方向へずらす距離（ピクセル）
const FORWARD_OFFSET = 1

// 持ち主（parent）の位置に追従する。再生が終わったら WeaponAppearance が Actor を消す
export class KnifeRoutine extends RoutineBase {
  // この一突きで当たった相手
  private hitActorSet = new Set<Actor>()
  constructor (private parent: Actor, private dir8State: Dir8State) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let i = 0; i < 12; i++) {
      const direction = this.dir8State.direction
      const [x, y] = calcMoveXY(direction, FORWARD_OFFSET)
      this.actor.position.set(this.parent.x + x, this.parent.y + y)
      if (i === 6) {
        this.actor.hitCircles = [{ x: 0, y: -22, radius: 6 }]
      }
      if (i === 9) {
        this.actor.hitCircles = []
      }
      yield
    }
    this.actor.kill()
  }
  // 当たった位置（武器と相手の円の接点）にヒットマークを出し、相手にダメージを与える
  onHit (other: Actor): void {
    // 一突きで同じ敵に複数回当たらないようにする
    if (this.hitActorSet.has(other)) {
      return
    }
    this.hitActorSet.add(other)
    spawnHitMark(this.actor, other)
    // 相手にダメージを与える。被弾の点滅中に当たったらコンボ
    if (other.isInterruptedBy(DamagedRoutine)) {
      console.log('Combo hit (Knife)')
    }
    other.interrupt(new DamagedRoutine(1, 'weak'))
    other.interrupt(new KnockBackRoutine(this.parent, 'weak'))
    // ヒットストップ
    getStage().hitStop(6)

    super.onHit(other)
  }
}
