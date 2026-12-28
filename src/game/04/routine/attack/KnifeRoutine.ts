import { Actor, Z_FRONT } from "../../actor/Actor"
import { SimpleAppearance } from "../../appearance/SimpleAppearance"
import { getStage } from "../../stage/Stage"
import { calcMoveXY, Dir8State } from "../../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { KnockBackRoutine } from "../interrupt/KnockBackRoutine"
import { spawnHitMark, spawnHitMarkAt } from "../Util"
import { RoutineBase } from "../RoutineBase"

// ナイフをプレイヤーの中心から向いている方向へずらす距離（ピクセル）
const FORWARD_OFFSET = 1
export const KNIFE_THROW_URL = '/arpg-sample/images/game/04/attack/knife-throw.png'
// 投げナイフの速度（ピクセル/フレーム）、飛ぶフレーム数、判定の半径（ピクセル）
const THROW_SPEED = 6
const THROW_FRAMES = 40
const THROW_RADIUS = 5

// 突きはプレイヤーから、投げナイフは命中した弾から離れる方向に吹き飛ばす
function hitWithKnife (knife: Actor, other: Actor, attacker: Actor): void {
  spawnHitMark(knife, other)
  getStage().comboSystem.recordHit(other)
  other.interrupt(new DamagedRoutine(1, 'weak'))
  other.interrupt(new KnockBackRoutine(attacker, 'weak'))
  getStage().hitStop(6)
}

// 近接攻撃の間は持ち主（parent）の位置に追従する
export class KnifeRoutine extends RoutineBase {
  // この一突きで当たった相手
  private hitActorSet = new Set<Actor>()
  constructor (private parent: Actor, private dir8State: Dir8State, private onHitCallback?: () => void) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let i = 0; i < 12; i++) {
      const direction = this.dir8State.direction
      const [x, y] = calcMoveXY(direction, FORWARD_OFFSET)
      this.actor.position.set(this.parent.x + x, this.parent.y + y)
      if (i === 6) {
        this.actor.hitCircles = [{ x: 0, y: -22, radius: 6 }]
      }
      if (i === 9) {
        this.actor.hitCircles = []
      }
      yield
    }
    this.actor.kill()
  }
  // 当たった位置（武器と相手の円の接点）にヒットマークを出し、相手にダメージを与える
  onHit (other: Actor): void {
    // 一突きで同じ敵に複数回当たらないようにする
    if (this.hitActorSet.has(other)) {
      return
    }
    this.hitActorSet.add(other)
    this.onHitCallback?.()
    hitWithKnife(this.actor, other, this.parent)
  }
}

// 上向きの絵を進行方向へ回転し、横ずれも同じ向きに回す。画像内のナイフの中心は (51, 31)
export function throwKnife (parent: Actor, direction: number, sideOffset: number, onHit: () => void): void {
  const [dx, dy] = calcMoveXY(direction, 1)
  const knife = new Actor(
    new SimpleAppearance(KNIFE_THROW_URL, 51 / 96, 31 / 64),
    new ThrownKnifeRoutine(dx * THROW_SPEED, dy * THROW_SPEED, onHit),
    [{ x: 0, y: 0, radius: THROW_RADIUS }]
  )
  knife.position.set(parent.x - dy * sideOffset, parent.y + dx * sideOffset)
  knife.rotation = Math.atan2(dx, -dy)
  knife.zOffset = Z_FRONT
  knife.hitSize = THROW_RADIUS * 2
  // 移動時に敵の手前で止まると、直後の shot 判定で円が重ならない
  knife.passThroughActors = true
  getStage().addActor(knife, 'playerShot')
}

class ThrownKnifeRoutine extends RoutineBase {
  constructor (private dx: number, private dy: number, private onHitCallback: () => void) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    const { playBounds, mapWidth, mapHeight } = getStage().field
    const { left, top, right, bottom } = playBounds ?? { left: 0, top: 0, right: mapWidth, bottom: mapHeight }
    const blockedByWall = { x: 0, y: 0 }
    for (let i = 0; i < THROW_FRAMES; i++) {
      if (this.actor.move(this.dx, this.dy, blockedByWall)) {
        // 壁で止まった軸だけ、弾の中心から壁に触れた辺までずらす
        spawnHitMarkAt({
          x: this.actor.x + Math.sign(blockedByWall.x) * THROW_RADIUS,
          y: this.actor.y + Math.sign(blockedByWall.y) * THROW_RADIUS
        })
        break
      }
      const { x, y } = this.actor
      if (x < left || x >= right || y < top || y >= bottom) break
      yield
    }
    this.actor.kill()
  }
  onHit (other: Actor): void {
    this.onHitCallback()
    hitWithKnife(this.actor, other, this.actor)
    this.actor.kill()
  }
}
