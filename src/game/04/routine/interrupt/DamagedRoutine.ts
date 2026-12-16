import * as PIXI from "pixi.js"
import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"

// 点滅するフレーム数と、表示・非表示を切り替える間隔（フレーム）
const DAMAGED_FRAMES = 30
const BLINK_INTERVAL = 3
// ノックバックの初速（1 フレームあたりのピクセル数）と、毎フレーム掛ける減衰率。合計でおよそ 初速 / (1 - 減衰率) ピクセル動く
const KNOCKBACK_SPEED = 4
const KNOCKBACK_DECAY = 0.8

// 被弾：攻撃者から自分へ向かう方向に吹き飛びながら点滅する。RoutineBase.interrupt で割り込ませて使う
export class DamagedRoutine extends RoutineBase {
  // 攻撃者の位置。攻撃者はこのフレームで消えて破棄されることがあるので、生成時に写しておく
  private attackerPosition: PIXI.PointData
  constructor (attacker: Actor) {
    super()
    this.attackerPosition = { x: attacker.x, y: attacker.y }
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    const angle = Math.atan2(this.actor.y - this.attackerPosition.y, this.actor.x - this.attackerPosition.x)
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    let speed = KNOCKBACK_SPEED
    try {
      for (let i = 0; i < DAMAGED_FRAMES; i++) {
        this.actor.visible = Math.floor(i / BLINK_INTERVAL) % 2 === 1
        this.actor.move(dx * speed, dy * speed)
        speed *= KNOCKBACK_DECAY
        yield
      }
    } finally {
      this.actor.visible = true
    }
  }
}
