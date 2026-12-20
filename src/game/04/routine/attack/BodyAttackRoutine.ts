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
  private hitDelay = 0
  constructor (private parent: Actor) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      this.actor.position.set(this.parent.x, this.parent.y)
      this.actor.hitCircles = this.parent.hitCircles.map(circle => ({ ...circle, radius: circle.radius + MARGIN }))
      this.hitDelay = Math.max(0, this.hitDelay - 1)
      yield
    }
  }
  onHit (other: Actor): void {
    if (this.hitDelay > 0) {
      return
    }
    // 30フレーム間は攻撃判定がなくなる
    this.hitDelay = 30
    spawnHitMark(this.actor, other)
    other.interrupt(new DamagedRoutine(1))
    other.interrupt(new KnockBackRoutine(this.actor))
    getStage().hitStop(6)
    super.onHit(other)
  }
}
