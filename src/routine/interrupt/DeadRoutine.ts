import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"

// フェードアウトにかけるフレーム数
const FADE_OUT_FRAMES = 14

// 死亡：アニメーションを止めて alpha でフェードアウトし、消える。Actor.interrupt で割り込ませて使う
export class DeadRoutine extends RoutineBase {
  // 点滅（コンボ）が終わって死亡が始まった時点で当たり判定をなくし、消えるまでの間に再び被弾したり他キャラの移動を妨げたりしないようにする。
  // generateUpdate は次のフレームから進むので、割り込んだその場（init）で消す
  init (actor: Actor): void {
    super.init(actor)
    actor.hitCircles = []
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    this.actor.pauseAnimation = true
    for (let i = 1; i <= FADE_OUT_FRAMES; i++) {
      this.actor.alpha = 1 - i / FADE_OUT_FRAMES
      yield
    }
    this.actor.kill()
  }
}
