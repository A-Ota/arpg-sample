import { RoutineBase } from "../RoutineBase"

// 点滅するフレーム数と、表示・非表示を切り替える間隔（フレーム）
const DAMAGED_FRAMES = 30
const BLINK_INTERVAL = 3

// 被弾：点滅する。Actor.interrupt で割り込ませて使う
export class DamagedRoutine extends RoutineBase {
  constructor (private damage: number) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    try {
      this.actor.pauseAnimation = true
      for (let i = 0; i < DAMAGED_FRAMES; i++) {
        this.actor.visible = Math.floor(i / BLINK_INTERVAL) % 2 === 1
        yield
      }
    } finally {
      this.actor.visible = true
      this.actor.pauseAnimation = false
      if (this.actor.status != null) {
        this.actor.status.hp = Math.max(0, this.actor.status.hp - this.damage)
        if (this.actor.status.hp === 0) {
          this.actor.kill()
        }
      }
    }
  }
}
