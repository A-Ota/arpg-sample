import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"
import { DeadRoutine } from "./DeadRoutine"

type DamageType = 'weak' | 'normal'

// 点滅するフレーム数と、表示・非表示を切り替える間隔（フレーム）
const DAMAGED_PARAMS: Record<DamageType, { frames: number }> = {
  weak: {
    frames: 18
  },
  normal: {
    frames: 24
  }
}
const BLINK_INTERVAL = 3

// 被弾：点滅する。HP が 0 になっていたら点滅後に死亡する。Actor.interrupt で割り込ませて使う
export class DamagedRoutine extends RoutineBase {
  constructor (private damage: number, private damageType: DamageType = 'normal') {
    super()
  }
  // 被弾した時点で HP を減らす（点滅中に次の被弾で置き換えられても、ダメージは失われない）
  init (actor: Actor): void {
    super.init(actor)
    if (actor.status != null) {
      actor.status.hp = Math.max(0, actor.status.hp - this.damage)
      // HP が 0 になったら当たり判定をなくし、死亡までの間に再び被弾したり他キャラの移動を妨げたりしないようにする
      if (actor.status.hp === 0) {
        actor.hitCircles = []
      }
    }
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    try {
      this.actor.pauseAnimation = true
      for (let i = 0; i < DAMAGED_PARAMS[this.damageType].frames; i++) {
        this.actor.visible = Math.floor(i / BLINK_INTERVAL) % 2 === 1
        yield
      }
    } finally {
      this.actor.visible = true
      this.actor.pauseAnimation = false
    }
    // 点滅し終えた時点で HP が 0 なら死亡する
    if (this.actor.status?.hp === 0) {
      this.actor.interrupt(new DeadRoutine())
    }
  }
}
