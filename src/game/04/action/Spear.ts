import { Actor } from '../actor/Actor'
import { FrameSelectAppearance } from '../appearance/FrameSelectAppearance'
import { SpearRoutine } from '../routine/attack/SpearRoutine'
import { wait } from '../routine/Util'
import { ActionContext, ActionDefinition, stepIn } from './PlayerAction'

const SHEET = '/arpg-sample/images/game/04/attack/spier.json'
const LUNGE_SPEED = 3 // ピクセル/フレーム
const WINDUP = [0, 1, 2, 3, 4, 5]
const QUICK_WINDUP = [0, 2, 4, 5]
const RETRACT = [11, 7, 6, 5]

export const spear: ActionDefinition = {
  name: 'スピア',
  price: 100,
  levels: ['貫通突き', '2連撃', '必殺技・三連突き'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => thrust(ctx, 'first'),
    followUps: level >= 2 ? [ctx => thrust(ctx, 'second')] : [],
    special: level >= 3 ? ctx => thrust(ctx, 'triple') : undefined,
    sheets: [SHEET]
  })
}

function* thrust (ctx: ActionContext, move: 'first' | 'second' | 'triple'): Generator<void, void, unknown> {
  const triple = move === 'triple'
  if (triple) ctx.slideSpeed = 0
  const routine = new SpearRoutine(ctx)
  const weapon = new Actor(new FrameSelectAppearance(SHEET, routine, 0.8, move === 'second'), routine)
  yield* wait(6)
  ctx.addMeleeWeapon(weapon)
  const strikes = triple ? [QUICK_WINDUP, RETRACT, RETRACT] : [WINDUP]
  try {
    for (const [i, windup] of strikes.entries()) {
      const finishing = move !== 'first' && i === strikes.length - 1
      routine.beginThrust(finishing)
      ctx.state.attacking = false
      // 三連突きの 2・3 段目は穂先を引き戻すコマから始める
      for (const index of windup) {
        routine.pose(index)
        yield
      }
      // 通常は 9、三連突きは各段の 7 フレーム目から 3 フレーム当たる
      ctx.state.attacking = true
      for (let index = 6; index <= 11; index++) {
        routine.pose(index)
        if (move !== 'first' && index <= 9) yield* stepIn(ctx, LUNGE_SPEED, 1)
        else yield
      }
    }
  } finally {
    weapon.kill()
    ctx.state.attacking = false
  }
  ctx.cancelable = true
  yield* wait(move === 'first' ? 13 : 18)
}
