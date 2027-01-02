import type { PointData } from 'pixi.js'
import { Actor } from '../actor/Actor'
import { RodAppearance } from '../appearance/WeaponAppearance'
import { RoutineBase } from '../routine/RoutineBase'
import { wait } from '../routine/Util'
import { getStage } from '../stage/Stage'
import { calcMoveXY, Dir8State } from '../Util'
import { ActionContext } from './PlayerAction'

// 術者の中心から杖の回転軸までの距離（ピクセル）
const ROD_OFFSET = 4
// 杖が正面を向く 8 コマ目に発射。振り終わってからの硬直は命中時に必殺技でキャンセルできる
const WINDUP_FRAMES = 7
const SWING_FRAMES = 16
const RECOVERY_FRAMES = 14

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

// 命中通知はその魔法を放ったときの行動にだけ返す
export function castSpell (ctx: ActionContext, release: (origin: PointData, onHit: (enemy: Actor) => void) => void): Generator<void, void, unknown> {
  return swingRod(ctx.actor, ctx.state, origin => {
    release(origin, enemy => getStage().comboSystem.recordHit(enemy, ctx))
  }, () => { ctx.cancelable = true })
}
