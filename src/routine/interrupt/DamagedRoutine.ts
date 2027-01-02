import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"
import { DeadRoutine } from "./DeadRoutine"

export type DamageType = 'weak' | 'normal' | 'strong'

// 被弾の点滅が続くフレーム数
const DAMAGED_PARAMS: Record<DamageType, { frames: number }> = {
  weak: {
    frames: 18
  },
  normal: {
    frames: 24
  },
  strong: {
    frames: 32
  }
}
// ヒットストップ中も姿が残るように、黄色と通常色を切り替える（フレーム）
const BLINK_INTERVAL = 3
const FLASH_COLOR = 0xFFFF00

// 被弾：点滅する。HP が 0 になっていたら点滅後に死亡する。Actor.interrupt で割り込ませて使う
export class DamagedRoutine extends RoutineBase {
  constructor (private damage: number, private damageType: DamageType = 'normal') {
    super()
  }
  // 被弾した時点で HP を減らす（点滅中に次の被弾で置き換えられても、ダメージは失われない）。
  // HP が 0 になっても点滅中（コンボ中）は当たり判定を残し、追撃が当たるようにする。当たり判定は DeadRoutine で消す
  init (actor: Actor): void {
    super.init(actor)
    if (actor.status != null) {
      actor.status.hp = Math.max(0, actor.status.hp - this.damage)
    }
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    try {
      this.actor.pauseAnimation = true
      for (let i = 0; i < DAMAGED_PARAMS[this.damageType].frames; i++) {
        this.actor.flashColor = Math.floor(i / BLINK_INTERVAL) % 2 === 0 ? FLASH_COLOR : null
        yield
      }
    } finally {
      this.actor.flashColor = null
      this.actor.pauseAnimation = false
    }
    // 点滅し終えた時点で HP が 0 なら死亡する
    if (this.actor.status?.hp === 0) {
      this.actor.interrupt(new DeadRoutine())
    }
  }
}
