import type { PointData } from 'pixi.js'
import { Actor, Z_FRONT } from '../../actor/Actor'
import { FrameSelectAppearance } from '../../appearance/FrameSelectAppearance'
import { getStage } from '../../stage/Stage'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { isInPlayArea, spawnHitMark, wait } from '../Util'

export const THUNDER_URL = '/arpg-sample/images/game/04/attack/thunder.json'
// 48×96 の絵の地面は (24, 84)。idx_006〜008 だけ雷が地面に届いている
const ANCHOR_Y = 84 / 96
const FRAMES = Array.from({ length: 16 }, (_, i) => 'idx_' + String(i).padStart(3, '0'))
const FALL = FRAMES.slice(0, 6)
const IMPACT = FRAMES.slice(6, 9)
const AFTERGLOW = FRAMES.slice(9)
const FRAME_INTERVAL = 2
const HIT_RADIUS = 16 // ピクセル
const HIT_CIRCLES = [{ x: 0, y: 0, radius: HIT_RADIUS }]
const DAMAGE = 2
const HIT_STOP_FRAMES = 6
// 必殺技で 1 周するフレーム数と開始・終了半径（ピクセル）
const SPIN_FRAMES = 36
const START_RADIUS = 18
const END_RADIUS = 56

type ThunderCast = {
  center: PointData
  origin: PointData
  special: boolean
  onHit: () => void
  hitActors: Set<Actor>
}

export function strikeThunderbolt (center: PointData, origin: PointData, special: boolean, onHit: () => void): void {
  // 杖先から飛ばさず、壁の向こうでも指定した位置に直接落とす
  if (!isInPlayArea(center)) return
  const cast = { center, origin, special, onHit, hitActors: new Set<Actor>() }
  for (const side of special ? [0, -1, 1] : [0]) {
    const routine = new ThunderboltRoutine(cast, side)
    const bolt = new Actor(new FrameSelectAppearance(THUNDER_URL, routine, ANCHOR_Y), routine)
    bolt.position.set(center.x + side * START_RADIUS, center.y)
    bolt.zOffset = Z_FRONT
    bolt.hitSize = HIT_RADIUS * 2
    getStage().addActor(bolt, 'playerShot')
  }
}

class ThunderboltRoutine extends RoutineBase {
  public frame = FRAMES[0]

  constructor (private cast: ThunderCast, private side: number) {
    super()
  }

  private *play (frames: string[]): Generator<void, void, unknown> {
    for (const frame of frames) {
      this.frame = frame
      yield* wait(FRAME_INTERVAL)
    }
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    this.actor.visible = isInPlayArea(this.actor)
    yield* this.play(FALL)
    const { center, special } = this.cast
    const duration = special ? SPIN_FRAMES : IMPACT.length * FRAME_INTERVAL
    for (let i = 0; i < duration; i++) {
      // 3 本が同時に明滅しないよう、左右の雷は 1 コマずつずらす
      const index = Math.floor(i / FRAME_INTERVAL) + this.side
      this.frame = IMPACT[(index + IMPACT.length) % IMPACT.length]
      if (this.side !== 0) {
        // 雷は垂直のまま、対になる 2 本の着弾点だけを反時計回りに動かす
        const t = i / (duration - 1)
        const radius = this.side * (START_RADIUS + (END_RADIUS - START_RADIUS) * t)
        const angle = -2 * Math.PI * t
        this.actor.position.set(center.x + radius * Math.cos(angle), center.y + radius * Math.sin(angle))
        this.actor.visible = isInPlayArea(this.actor)
      }
      this.actor.hitCircles = this.actor.visible ? HIT_CIRCLES : []
      yield
    }
    this.actor.hitCircles = []
    yield* this.play(AFTERGLOW)
    this.actor.kill()
  }

  onHit (other: Actor): void {
    // 中央と外周の雷が重なっても、1 回の発動で同じ敵には 1 回だけ当てる
    if (this.cast.hitActors.has(other)) return
    this.cast.hitActors.add(other)
    spawnHitMark(this.actor, other)
    this.cast.onHit()
    getStage().comboSystem.recordHit(other)
    other.interrupt(new DamagedRoutine(DAMAGE))
    other.interrupt(new KnockBackRoutine(this.actor, 'normal', this.cast.origin))
    getStage().hitStop(HIT_STOP_FRAMES)
  }
}
