import { Actor } from '../actor/Actor'
import { RodAppearance } from '../appearance/WeaponAppearance'
import { FIREBALL, FIREWALL, shootFire } from '../routine/attack/FireballRoutine'
import { RoutineBase } from '../routine/RoutineBase'
import { wait } from '../routine/Util'
import { getStage } from '../stage/Stage'
import { calcMoveXY, Dir8State } from '../Util'
import { ActionContext, ActionDefinition } from './PlayerAction'

// プレイヤーの中心から杖の回転軸までの距離（ピクセル）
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

function* cast (ctx: ActionContext, wall: boolean): Generator<void, void, unknown> {
  const { actor, state } = ctx
  const origin = { x: actor.x, y: actor.y }
  const rod = new Actor(new RodAppearance(state), new RodRoutine(actor, state))
  getStage().addActor(rod, 'effect')
  try {
    state.attacking = true
    yield* wait(WINDUP_FRAMES)
    shootFire(actor, state.direction, origin, wall, () => {
      ctx.hit = true
    })
    yield* wait(SWING_FRAMES - WINDUP_FRAMES)
  } finally {
    rod.kill()
    state.attacking = false
  }
  ctx.cancelable = true
  yield* wait(RECOVERY_FRAMES)
}
