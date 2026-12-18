import { RoutineBase } from "../RoutineBase"

// フェードアウトにかけるフレーム数
const FADE_OUT_FRAMES = 14

// 死亡：アニメーションを止めて alpha でフェードアウトし、消える。Actor.interrupt で割り込ませて使う
export class DeadRoutine extends RoutineBase {
  protected *generateUpdate (): Generator<void, void, unknown> {
    this.actor.pauseAnimation = true
    for (let i = 1; i <= FADE_OUT_FRAMES; i++) {
      this.actor.alpha = 1 - i / FADE_OUT_FRAMES
      yield
    }
    this.actor.kill()
  }
}
