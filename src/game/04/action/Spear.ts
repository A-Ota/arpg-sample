import { MeleeWeaponRoutine } from '../routine/attack/MeleeWeaponRoutine'
import { wait } from '../routine/Util'
import { ActionContext, ActionDefinition, stepIn } from './PlayerAction'

const SHEET = '/arpg-sample/images/game/04/attack/spier.json'
// 穂先から手元まで連続した細い判定。敵に当たっても奥の判定を残す
const THRUST = [46, 36, 26, 16, 6].map(distance => ({ x: 0, y: -distance, radius: 5 }))
const LUNGE_SPEED = 3 // ピクセル/フレーム
const HAND_OFFSET = 5 // 伸ばし切ったときの手元の位置（ピクセル）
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
  const routine = new MeleeWeaponRoutine(ctx, HAND_OFFSET, 2)
  const weapon = routine.equip(SHEET, move === 'second')
  const strikes = triple ? [QUICK_WINDUP, RETRACT, RETRACT] : [WINDUP]
  try {
    for (const [i, windup] of strikes.entries()) {
      const finishing = move !== 'first' && i === strikes.length - 1
      routine.nextStrike(finishing ? 'normal' : 'weak')
      ctx.state.attacking = false
      // 連続で突くときも毎回手元まで引き戻す
      for (const index of windup) {
        routine.offset = index === 11 ? 0 : -6
        routine.pose(index)
        yield
      }
      // 通常は 9、三連突きは各段の 7 フレーム目から 3 フレーム当たる
      ctx.state.attacking = true
      for (let index = 6; index <= 11; index++) {
        routine.offset = index === 6 ? -3 : index === 7 ? 1 : HAND_OFFSET
        routine.pose(index, index >= 8 && index <= 10 ? THRUST : [])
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
