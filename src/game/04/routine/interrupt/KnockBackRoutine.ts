import * as PIXI from "pixi.js"
import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"

// 準備フレーム数
const STARTUP_FRAMES = 5
// ノックバックするフレーム数
const KNOCKBACK_FRAMES = 16
// ノックバックの初速（1 フレームあたりのピクセル数）と、毎フレーム掛ける減衰率。合計でおよそ 初速 / (1 - 減衰率) ピクセル動く
const KNOCKBACK_SPEED = 4
const KNOCKBACK_DECAY = 0.85

// ノックバック：攻撃者から自分へ向かう方向に吹き飛ぶ。Actor.interrupt で割り込ませて使う
export class KnockBackRoutine extends RoutineBase {
  // 攻撃者の位置。攻撃者はこのフレームで消えて破棄されることがあるので、生成時に写しておく
  private attackerPosition: PIXI.PointData
  constructor (attacker: Actor) {
    super()
    this.attackerPosition = { x: attacker.x, y: attacker.y }
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let i = 0; i < STARTUP_FRAMES; i++) {
      yield
    }
    const angle = Math.atan2(this.actor.y - this.attackerPosition.y, this.actor.x - this.attackerPosition.x)
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    let speed = KNOCKBACK_SPEED
    for (let i = 0; i < KNOCKBACK_FRAMES; i++) {
      this.actor.move(dx * speed, dy * speed)
      // console.log(`KnockBack i: ${i} speed: ${speed}`)
      speed *= KNOCKBACK_DECAY
      yield
    }
  }
}
