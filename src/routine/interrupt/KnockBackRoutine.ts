import * as PIXI from "pixi.js"
import { Actor } from "../../actor/Actor"
import { getStage } from "../../stage/Stage"
import { RoutineBase } from "../RoutineBase"

export type KnockBackType = 'weak' | 'normal'

// frames ノックバックするフレーム数
// speed ノックバックの初速（1 フレームあたりのピクセル数）と、毎フレーム掛ける減衰率。合計でおよそ 初速 / (1 - 減衰率) ピクセル動く
const KNOCKBACK_PARAMS: Record<KnockBackType, { speed: number, frames: number }> = {
  weak: {
    speed: 2,
    frames: 12
  },
  normal: {
    speed: 4,
    frames: 16
  }
}

// 準備フレーム数
const STARTUP_FRAMES = 5
// ノックバックの減衰率
const KNOCKBACK_DECAY = 0.85

// ノックバック：攻撃者から自分へ向かう方向に吹き飛ぶ。Actor.interrupt で割り込ませて使う
export class KnockBackRoutine extends RoutineBase {
  // 壁の反動を受ける攻撃者と、吹き飛ばす向きの基準点を分ける。魔法は発動時の位置を指定する
  private readonly attackerPosition: PIXI.PointData
  constructor (private readonly attacker: Actor, private knockBackType: KnockBackType = 'normal', origin: PIXI.PointData = attacker) {
    super()
    this.attackerPosition = { x: origin.x, y: origin.y }
  }
  // 吹き飛んでいる間は穴の上を通り過ぎられる。止まった位置が穴なら、終わったフレームで落ちる
  holdsPitFall (): boolean {
    return true
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let i = 0; i < STARTUP_FRAMES; i++) {
      yield
    }
    const angle = Math.atan2(this.actor.y - this.attackerPosition.y, this.actor.x - this.attackerPosition.x)
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const blockedByWall = { x: 0, y: 0 }
    let speed = KNOCKBACK_PARAMS[this.knockBackType].speed
    for (let i = 0; i < KNOCKBACK_PARAMS[this.knockBackType].frames; i++) {
      this.actor.move(dx * speed, dy * speed, blockedByWall)
      getStage().knockBackSystem.recordWallBlock(this.attacker, blockedByWall)
      speed *= KNOCKBACK_DECAY
      yield
    }
  }
}
