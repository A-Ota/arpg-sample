import type { PointData } from 'pixi.js'
import { Actor } from '../actor/Actor'
import { RodAppearance } from '../appearance/WeaponAppearance'
import { FIREBALL, FIREWALL, shootFire } from '../routine/attack/FireballRoutine'
import { RoutineBase } from '../routine/RoutineBase'
import { wait } from '../routine/Util'
import { getStage } from '../stage/Stage'
import { calcMoveXY, Dir8State } from '../Util'
import { ActionContext, ActionDefinition } from './PlayerAction'

// 術者の中心から杖の回転軸までの距離（ピクセル）
const ROD_OFFSET = 4
// 杖が正面を向く 8 コマ目に発射。振り終わってからの硬直は命中時に必殺技でキャンセルできる
const WINDUP_FRAMES = 7
const SWING_FRAMES = 16
const RECOVERY_FRAMES = 14

export const fireball: ActionDefinition = {
  name: 'ファイヤーボール',
  price: 100,
  levels: ['火球を放つ', '必殺技・ファイアウォール'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => cast(ctx, false),
    special: level >= 2 ? ctx => cast(ctx, true) : undefined,
    sheets: level >= 2 ? [RodAppearance.URL, FIREBALL.url, FIREWALL.url] : [RodAppearance.URL, FIREBALL.url]
  })
}

// 杖は演出だけ。ダッシュの滑りや壁反動が反映されたあとの手元に追従する
class RodRoutine extends RoutineBase {
  constructor (private caster: Actor, private state: Dir8State) {
    super()
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      const [x, y] = calcMoveXY(this.state.direction, ROD_OFFSET)
      this.actor.position.set(this.caster.x + x, this.caster.y + y)
      yield
    }
  }
}

// 杖の振りと硬直は敵味方で共通。狙う方向は発射フレームに決める
export function* swingRod (actor: Actor, state: Dir8State, release: (origin: PointData) => void,
  onRecovery?: () => void): Generator<void, void, unknown> {
  const origin = { x: actor.x, y: actor.y }
  const rod = new Actor(new RodAppearance(state), new RodRoutine(actor, state))
  getStage().addActor(rod, 'effect')
  try {
    state.attacking = true
    yield* wait(WINDUP_FRAMES)
    release(origin)
    yield* wait(SWING_FRAMES - WINDUP_FRAMES)
  } finally {
    rod.kill()
    state.attacking = false
  }
  onRecovery?.()
  yield* wait(RECOVERY_FRAMES)
}

function cast (ctx: ActionContext, wall: boolean): Generator<void, void, unknown> {
  return swingRod(ctx.actor, ctx.state, origin => {
    shootFire(ctx.actor, calcMoveXY(ctx.state.direction, 1), {
      group: 'playerShot', origin, wall, onHit: () => { ctx.hit = true }
    })
  }, () => { ctx.cancelable = true })
}
