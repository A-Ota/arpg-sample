import { Actor } from "../../actor/Actor"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { KnockBackRoutine } from "../interrupt/KnockBackRoutine"
import { RoutineBase } from "../RoutineBase"
import { getStage } from "../../stage/Stage"
import { spawnHitMark } from "../Util"

// 体当たりの攻撃判定を持ち主（parent）の当たり判定より外側にはみ出させる量（ピクセル）
const MARGIN = 1

// 体当たり：持ち主の位置に毎フレーム追随し、持ち主の当たり判定より MARGIN だけ大きい円で触れた相手にダメージを与える。
// 持ち主の当たり判定を毎フレーム写すので、持ち主が死亡して判定がなくなればこちらも当たらなくなる。
// 消すのは持ち主のルーチン（finally で kill する）
export class BodyAttackRoutine extends RoutineBase {
  constructor (private parent: Actor) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      this.actor.position.set(this.parent.x, this.parent.y)
      this.actor.hitCircles = this.parent.hitCircles.map(circle => ({ ...circle, radius: circle.radius + MARGIN }))
      yield
    }
  }
  // 被弾の点滅中（無敵時間）の相手には当たらない。当たったら接点にヒットマークを出す
  onHit (other: Actor): void {
    if (other.isInterruptedBy(DamagedRoutine)) {
      return
    }
    spawnHitMark(this.actor, other)
    other.interrupt(new DamagedRoutine(1))
    other.interrupt(new KnockBackRoutine(this.actor))
    getStage().hitStopFrame = 6  
    super.onHit(other)
  }
}
