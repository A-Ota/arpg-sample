import type { PointData } from 'pixi.js'
import type { Actor } from '../../actor/Actor'
import { ChasePath } from '../../stage/ChasePath'
import { getStage } from '../../stage/Stage'
import { direction8, Dir8State } from '../../Util'

const REPATH_FRAMES = 10 // 迂回中に経路を見直す間隔（フレーム）

// 経路の角で行き過ぎないように、残り距離が 1 歩に満たなければそこまで進む
function moveToward (actor: Actor, state: Dir8State, target: PointData, speed: number): boolean {
  const dx = target.x - actor.x
  const dy = target.y - actor.y
  const distance = Math.hypot(dx, dy)
  if (distance === 0) return false
  state.direction = direction8(dx, dy)
  const rate = Math.min(1, speed / distance)
  const blocked = actor.move(dx * rate, dy * rate)
  return !blocked && distance > speed
}

type ChaseOptions = {
  destination?: PointData
  avoidEnemy?: (enemy: Actor) => boolean
}

// 追跡するフレームだけ進める。見通せるときと、迂回中の曲がり角に着いたときはすぐに進路を選び直す
export function* chaseTarget (actor: Actor, state: Dir8State, speed: number,
  { destination, avoidEnemy }: ChaseOptions = {}): Generator<void, void, unknown> {
  const stage = getStage()
  const path = new ChasePath(stage.field, actor)
  let target: PointData | null = null
  let remaining = 0
  while (true) {
    const player = stage.player
    if (!player?.exists) {
      remaining = 0
      yield
      continue
    }
    if (remaining === 0) {
      const all = stage.actorsMap.get('enemy') ?? []
      const enemies = avoidEnemy ? all.filter(avoidEnemy) : all
      // 入場中は目的地までの経路上にいるプレイヤーも迂回する
      const goal = destination ?? player
      const obstacles = destination ? [...enemies, player] : enemies
      target = path.waypoint(actor, goal, obstacles)
      remaining = target === goal ? 1 : REPATH_FRAMES
      // 先着した敵がプレイヤーを囲んでも、後続は地形に沿って近づく。敵との接触は move で止まる
      if (!target && obstacles.length > 1) target = path.waypoint(actor, goal, [])
    }
    remaining--
    if (target && !moveToward(actor, state, target, speed)) remaining = 0
    const { x, y } = actor
    yield
    // ノックバックや後退で経路を外れたときは、復帰した位置から引き直す
    if (actor.x !== x || actor.y !== y) remaining = 0
  }
}
