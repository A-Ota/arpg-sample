import { LargeSwordRoutine } from '../routine/attack/LargeSwordRoutine'
import { wait } from '../routine/Util'
import { calcMoveXY, direction8 } from '../Util'
import { ActionContext, ActionDefinition, stepIn, STEP_IN_FRAMES } from './PlayerAction'

const SHEET = '/arpg-sample/images/game/04/attack/large-sword.json'
const SWING_FRAMES = 16
const STEP_SPEED = 3 // ピクセル/フレーム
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

function* swing (ctx: ActionContext, second: boolean): Generator<void, void, unknown> {
  const routine = new LargeSwordRoutine(ctx, second ? 'second' : 'first')
  const weapon = routine.equip(SHEET)
  try {
    yield* wait(4)
    // 返し斬りの踏み込み中も毎フレーム 1 コマずつ進める
    for (let index = 0; index < SWING_FRAMES * 2; index++) {
      routine.swing(Math.floor(index / 2))
      if (second && index < STEP_IN_FRAMES) yield* stepIn(ctx, STEP_SPEED, 1)
      else yield
    }
    yield* wait(4)
  } finally {
    weapon.kill()
    ctx.state.attacking = false
  }
  yield* wait(second ? 20 : 15)
}

function* spin (ctx: ActionContext): Generator<void, void, unknown> {
  ctx.slideSpeed = 0
  const routine = new LargeSwordRoutine(ctx, 'spin')
  const weapon = routine.equip(SHEET)
  const start = weapon.rotation
  const facing = ctx.state.direction
  try {
    ctx.state.attacking = true
    for (let turn = 1; turn <= SPIN_TURNS; turn++) {
      routine.beginTurn(turn === SPIN_TURNS)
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
