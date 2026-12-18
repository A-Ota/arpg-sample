import { RoutineBase } from "../RoutineBase"

// 点滅するフレーム数と、表示・非表示を切り替える間隔（フレーム）
const DAMAGED_FRAMES = 30
const BLINK_INTERVAL = 3

// 被弾：点滅する。Actor.interrupt で割り込ませて使う
export class DamagedRoutine extends RoutineBase {
  protected *generateUpdate (): Generator<void, void, unknown> {
    try {
      for (let i = 0; i < DAMAGED_FRAMES; i++) {
        this.actor.visible = Math.floor(i / BLINK_INTERVAL) % 2 === 1
        yield
      }
    } finally {
      this.actor.visible = true
    }
  }
}
