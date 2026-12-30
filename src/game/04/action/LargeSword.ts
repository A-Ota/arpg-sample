import { MeleeWeaponRoutine } from '../routine/attack/MeleeWeaponRoutine'
import { wait } from '../routine/Util'
import { calcMoveXY, direction8 } from '../Util'
import { ActionContext, ActionDefinition, stepIn } from './PlayerAction'

const SHEET = '/arpg-sample/images/game/04/attack/large-sword.json'
const SPIN_TURNS = 3
const FRAMES_PER_TURN = 16
const SPIN_SPEED = 0.9 // ピクセル/フレーム

export const largeSword: ActionDefinition = {
  name: 'ラージソード',
  price: 100,
  levels: ['広範囲の斬り払い', '2連撃', '必殺技・回転斬り'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => swing(ctx, false),
    followUps: level >= 2 ? [ctx => swing(ctx, true)] : [],
    special: level >= 3 ? spin : undefined,
    sheets: [SHEET]
  })
}

// idx_003〜013 の刃に沿って手元と剣先に判定を置く。座標は手元からの相対位置。
const SWEEP = [
  [-32, -17], [-26, -25], [-19, -31], [-11, -35], [-2, -37], [8, -36],
  [17, -33], [26, -27], [32, -19], [36, -11], [37, -2]
].map(([x, y]) => [{ x: x / 2, y: y / 2, radius: 9 }, { x, y, radius: 9 }])

function* swing (ctx: ActionContext, second: boolean): Generator<void, void, unknown> {
  const routine = new MeleeWeaponRoutine(ctx, 6, 3, 'slash', second ? 'normal' : 'weak')
  const weapon = routine.equip(SHEET, second)
  try {
    // 初撃は 12 フレーム振りかぶる。返しは短く溜めて踏み込む
    yield* wait(second ? 2 : 4)
    routine.pose(1)
    yield* wait(second ? 2 : 4)
    routine.pose(2)
    yield* second ? stepIn(ctx, 3) : wait(4)
    ctx.state.attacking = true
    for (const [i, circles] of SWEEP.entries()) {
      routine.pose(i + 3, circles)
      yield
    }
    ctx.cancelable = true
    for (const index of [14, 15]) {
      routine.pose(index)
      yield
    }
  } finally {
    weapon.kill()
    ctx.state.attacking = false
  }
  yield* wait(second ? 20 : 15)
}

function* spin (ctx: ActionContext): Generator<void, void, unknown> {
  ctx.slideSpeed = 0
  const routine = new MeleeWeaponRoutine(ctx, 6, 2, 'slash')
  const weapon = routine.equip(SHEET)
  const start = weapon.rotation
  const facing = ctx.state.direction
  try {
    ctx.state.attacking = true
    // 真上に振った絵と判定を一緒に回す。最後の 1 周だけ吹き飛ばす
    routine.pose(7, SWEEP[4])
    for (let turn = 1; turn <= SPIN_TURNS; turn++) {
      routine.nextStrike(turn === SPIN_TURNS ? 'normal' : null)
      for (let i = 0; i < FRAMES_PER_TURN; i++) {
        const angle = start + 2 * Math.PI * i / FRAMES_PER_TURN
        weapon.rotation = angle
        ctx.state.direction = direction8(Math.sin(angle), -Math.cos(angle))
        const direction = ctx.readDirection()
        if (direction != null) ctx.actor.move(...calcMoveXY(direction, SPIN_SPEED))
        yield
      }
    }
  } finally {
    weapon.kill()
    ctx.state.direction = facing
    ctx.state.attacking = false
  }
  ctx.cancelable = true
  yield* wait(18)
}
