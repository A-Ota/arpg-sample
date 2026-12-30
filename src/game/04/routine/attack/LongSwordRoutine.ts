import { Actor } from "../../actor/Actor"
import { getStage } from "../../stage/Stage"
import { calcMoveXY, CircleLike, Dir8State } from "../../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { KnockBackRoutine } from "../interrupt/KnockBackRoutine"
import { spawnHitMark } from "../Util"
import { RoutineBase } from "../RoutineBase"

// 武器をプレイヤーの中心から向いている方向へずらす距離（ピクセル）
const FORWARD_OFFSET = 6
// 必殺技の発動停止が明けてからのフレーム数。プレイヤーの踏み込みと判定の切り替えを揃える
export const SWORD_SWING_FRAMES = 15
export const SWORD_RUSH_FRAMES = 10

// 判定が切り替わるフレーム（1 始まり）。次の指定までは同じ円を使う
type HitFrames = Partial<Record<number, CircleLike[]>>
const NORMAL_HITS: HitFrames = {
  6: [{ x: -18, y: -16, radius: 6 }],
  9: [{ x: 16, y: -18, radius: 6 }, { x: 0, y: -21, radius: 8 }, { x: -16, y: -18, radius: 6 }],
  11: [{ x: 18, y: -16, radius: 6 }],
  14: []
}
// 振り切った斬撃波に沿って左端から並べた円（武器の中心からのピクセル数）
const SPECIAL_WAVE = [
  { x: -22, y: -14, radius: 5 },
  { x: -13, y: -26 + 5, radius: 6 },
  { x: 0, y: -28 + 4, radius: 7 },
  { x: 13, y: -26 + 5, radius: 6 },
  { x: 22, y: -14, radius: 5 }
]
// 振っている間は剣先まで判定を広げ、静止中にいったん判定を切って突進で全体を当てる
const SPECIAL_HITS: HitFrames = {
  6: SPECIAL_WAVE.slice(0, 1),
  7: SPECIAL_WAVE.slice(0, 2),
  9: SPECIAL_WAVE.slice(0, 4),
  11: SPECIAL_WAVE.slice(0, 5),
  13: SPECIAL_WAVE,
  14: [],
  [SWORD_SWING_FRAMES + 1]: SPECIAL_WAVE
}

// 持ち主（parent）の位置に追従し、攻撃が終わったら武器を消す。
// mirrored なら逆向きに振る（当たり判定を左右反転する）
export class LongSwordRoutine extends RoutineBase {
  // この段で当たった相手
  private hitActorSet = new Set<Actor>()
  constructor (
    private parent: Actor,
    private dir8State: Dir8State,
    private mirrored: boolean,
    private onHitCallback: (other: Actor) => void,
    private special = false
  ) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    const frames = this.special ? SWORD_SWING_FRAMES + SWORD_RUSH_FRAMES : 16
    const hits = this.special ? SPECIAL_HITS : NORMAL_HITS
    for (let frame = 1; frame <= frames; frame++) {
      const direction = this.dir8State.direction
      const [x, y] = calcMoveXY(direction, FORWARD_OFFSET)
      this.actor.position.set(this.parent.x + x, this.parent.y + y)
      if (this.special && frame === SWORD_SWING_FRAMES + 1) {
        this.hitActorSet.clear()
      }
      const circles = hits[frame]
      if (circles) {
        this.actor.hitCircles = this.mirrored ? circles.map(c => ({ ...c, x: -c.x })) : circles
      }
      yield
    }
    this.actor.kill()
  }
  // 当たった位置（武器と相手の円の接点）にヒットマークを出し、相手にダメージを与える
  onHit (other: Actor): void {
    // 振りと突進でそれぞれ同じ敵に 1 回だけ当てる
    if (this.hitActorSet.has(other)) {
      return
    }
    this.hitActorSet.add(other)
    this.onHitCallback(other)
    spawnHitMark(this.actor, other, 'slash')
    getStage().comboSystem.recordHit(other)
    other.interrupt(new DamagedRoutine(2))
    other.interrupt(new KnockBackRoutine(this.parent))
    // ヒットストップ
    getStage().hitStop(6)

    super.onHit(other)
  }
}
