import { Actor, Z_FRONT } from "../../actor/Actor"
import { SpriteSheetAppearance } from "../../appearance/SpriteSheetAppearance"
import { getStage } from "../../stage/Stage"
import { calcMoveXY, contactPoint, Dir8State, findOverlap } from "../../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { KnockBackRoutine } from "../interrupt/KnockBackRoutine"
import { EmptyRoutine } from "../EmptyRoutine"
import { RoutineBase } from "../RoutineBase"

// 武器をプレイヤーの中心から向いている方向へずらす距離（ピクセル）
const FORWARD_OFFSET = 6

// 持ち主（parent）の位置に追従する。再生が終わったら WeaponAppearance が Actor を消す
export class LongSwordRoutine extends RoutineBase {
  // この一振りで当たった相手
  private hitActors = new Set<Actor>()
  constructor (private parent: Actor, private dir8State: Dir8State, private onHitCallback: (other: Actor) => void) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let i = 0; i < 16; i++) {
      const direction = this.dir8State.direction
      const [x, y] = calcMoveXY(direction, FORWARD_OFFSET)
      this.actor.position.set(this.parent.x + x, this.parent.y + y)
      if (i === 5) {
        this.actor.hitCircles = [{ x: -18, y: -16, radius: 6 }]
      }
      if (i === 8) {
        this.actor.hitCircles = [{ x: 16, y: -18, radius: 6 }, { x: 0, y: -21, radius: 8 }, { x: -16, y: -18, radius: 6 }]
      }
      if (i === 10) {
        this.actor.hitCircles = [{ x: 18, y: -16, radius: 6 }]
      }
      if (i === 13) {
        this.actor.hitCircles = []
      }
      yield
    }
    this.actor.kill()
  }
  // 当たった位置（武器と相手の円の接点）にヒットマークを出し、相手にダメージを与える
  onHit (other: Actor): void {
    // 一振りで同じ敵に複数回当たらないようにする
    if (this.hitActors.has(other)) {
      return
    }
    this.hitActors.add(other)
    this.onHitCallback(other)
    // Stage が重なりを確認してから呼ぶので、組は必ず見つかる
    const [mine, others] = findOverlap(this.actor.worldHitCircles(), other.worldHitCircles())!
    const { x, y } = contactPoint(mine, others)
    const hitMark = new Actor(new SpriteSheetAppearance('/arpg-sample/images/game/04/effect/hit_mark.json', 2), new EmptyRoutine(16))
    hitMark.position.set(x, y)
    hitMark.scale.set(0.7)
    hitMark.zOffset = Z_FRONT
    getStage().addActor(hitMark, 'effect')
    // 相手にダメージを与える。
    other.interrupt(new DamagedRoutine(2))
    other.interrupt(new KnockBackRoutine(this.actor))
    // ヒットストップ
    getStage().hitStopFrame = 6

    super.onHit(other)
  }
}
