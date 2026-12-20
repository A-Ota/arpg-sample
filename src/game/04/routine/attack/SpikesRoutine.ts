import { Actor } from "../../actor/Actor"
import { FrameState } from "../../appearance/FrameSelectAppearance"
import { CircleLike } from "../../Util"
import { RoutineBase } from "../RoutineBase"
import { spawnHitMark, wait } from "../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { KnockBackRoutine } from "../interrupt/KnockBackRoutine"
import { getStage } from "../../stage/Stage"

// 引っ込んでいるフレーム数
const DOWN_FRAMES = 90
// 出る直前・引っ込む直前の予兆（半分出た状態）のフレーム数。判定はない
const HALF_FRAMES = 12
// 出ているフレーム数。この間だけ判定がある
const UP_FRAMES = 60

// 出ている間の当たり判定。32×32 のマスを 4 つの円で覆う。
// 絵の端に余白があるので、マスいっぱい（半径 8）より少し小さくして、かすっただけで当たらないようにする
const SPIKES_HIT_CIRCLES: CircleLike[] = [
  { x: -8, y: -3, radius: 7 },
  { x: 8, y: -3, radius: 7 },
  { x: -8, y: 8, radius: 7 },
  { x: 8, y: 8, radius: 7 }
]

// 床のトゲ：引っ込む（DOWN_FRAMES）→ 半分（HALF_FRAMES）→ 出る（UP_FRAMES）→ 半分（HALF_FRAMES）を繰り返す。
// 出ている間だけ触れた相手にダメージを与える。
// startFrames: 最初に引っ込んだまま待つフレーム数。複数のトゲの出るタイミングをずらすのに使う
export class SpikesRoutine extends RoutineBase {
  private hitActorSet = new Set<Actor>()
  constructor (private frameState: FrameState, private startFrames: number = DOWN_FRAMES) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    this.frameState.frame = 'spikes-down'
    yield* wait(this.startFrames)
    while (true) {
      this.frameState.frame = 'spikes-half'
      yield* wait(HALF_FRAMES)
      this.frameState.frame = 'spikes-up'
      this.actor.hitCircles = SPIKES_HIT_CIRCLES
      yield* wait(UP_FRAMES)
      this.frameState.frame = 'spikes-half'
      this.actor.hitCircles = []
      yield* wait(HALF_FRAMES)
      this.frameState.frame = 'spikes-down'
      yield* wait(DOWN_FRAMES)
      // 一巡ごとに当たった相手をリセット
      this.hitActorSet.clear()
    }
  }
  // 当たった位置（トゲと相手の円の接点）にヒットマークを出し、相手にダメージを与える
  onHit (other: Actor): void {
    // 1 回出ている間に同じ相手に複数回当たらないようにする
    if (this.hitActorSet.has(other)) {
      return
    }
    this.hitActorSet.add(other)
    spawnHitMark(this.actor, other)
    other.interrupt(new DamagedRoutine(1))
    other.interrupt(new KnockBackRoutine(this.actor))
    getStage().hitStop(6)
    super.onHit(other)
  }
}
