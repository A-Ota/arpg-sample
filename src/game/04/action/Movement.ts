import { FallRoutine } from '../routine/interrupt/FallRoutine'
import { calcMoveXY } from '../Util'
import { ActionContext, ActionDefinition, stepIn, WALK_SPEED } from './PlayerAction'

// ダッシュの速度（ピクセル/フレーム）、等速のフレーム数とその後の減速率
const DASH_SPEED = WALK_SPEED * 3
const DASH_FULL_FRAMES = 12
const DASH_DECAY = 0.8
// ジャンプの初速、重力と頂点の滞空フレーム数
const JUMP_SPEED = 4
const JUMP_GRAVITY = 0.35
const JUMP_APEX_FRAMES = 5

export const dash: ActionDefinition = {
  name: 'ダッシュ',
  price: 100,
  levels: ['前方へ走る', '走行時間 +2F', '走行時間 +4F'],
  build: level => ({ run: ctx => run(ctx, DASH_FULL_FRAMES + 2 * (level - 1)) })
}

export const jump: ActionDefinition = {
  name: 'ジャンプ',
  price: 100,
  levels: ['穴を飛び越える', '滞空時間 +2F', '滞空時間 +4F'],
  build: level => ({ run: ctx => leap(ctx, JUMP_APEX_FRAMES + 2 * (level - 1)) })
}

export const backStep: ActionDefinition = {
  name: 'バックステップ',
  price: 100,
  levels: ['向きを保って後退'],
  build: () => ({ run: ctx => stepIn(ctx, -4, 8) })
}

// 発動時の方向を保つ。途中で別の行動に移ったら、同じ時点から慣性を引き継ぐ
function* run (ctx: ActionContext, fullFrames: number): Generator<void, void, unknown> {
  const direction = ctx.readDirection() ?? ctx.state.direction
  ctx.state.direction = direction
  let frame = 0
  const nextSpeed = () => {
    const speed = DASH_SPEED * DASH_DECAY ** Math.max(0, ++frame - fullFrames)
    return speed >= WALK_SPEED ? speed : 0
  }
  ctx.interruptible = true
  ctx.momentum = { direction, nextSpeed }
  for (let speed = nextSpeed(); speed > 0; speed = nextSpeed()) {
    ctx.actor.move(...calcMoveXY(direction, speed))
    yield
  }
}

// 慣性と方向入力を合成し、速い方を上限にする
function moveInAir (ctx: ActionContext): void {
  const speed = ctx.momentum?.nextSpeed() ?? 0
  const [inertiaX, inertiaY] = calcMoveXY(ctx.momentum?.direction ?? 0, speed)
  const direction = ctx.readDirection()
  if (direction != null) ctx.state.direction = direction
  const [inputX, inputY] = calcMoveXY(direction ?? 0, WALK_SPEED)
  const dx = inertiaX + inputX
  const dy = inertiaY + inputY
  const length = Math.hypot(dx, dy)
  const limit = Math.max(Math.hypot(inertiaX, inertiaY), Math.hypot(inputX, inputY))
  const rate = length > limit ? limit / length : 1
  ctx.actor.move(dx * rate, dy * rate)
}

function* leap (ctx: ActionContext, hangFrames: number): Generator<void, void, unknown> {
  let hit = false
  function* height (): Generator<void, void, unknown> {
    let y = 0
    let speed = JUMP_SPEED
    try {
      while (speed > 0 && !hit) {
        y += speed
        ctx.state.jumpHeight = y
        yield
        speed -= JUMP_GRAVITY
      }
      for (let i = 0; i < hangFrames && !hit; i++) yield
      speed = Math.min(speed, 0)
      while (true) {
        speed -= JUMP_GRAVITY
        y += speed
        if (y <= 0) return
        ctx.state.jumpHeight = y
        yield
      }
    } finally {
      ctx.state.jumpHeight = 0
    }
  }
  const flight = height()
  ctx.ignoreInput = true
  ctx.holdsPitFall = true
  // 被弾中は通常の更新が止まるため、下降だけを割り込みに引き渡す
  ctx.onDamage = () => {
    hit = true
    ctx.actor.interrupt(new FallRoutine(flight))
  }
  try {
    while (!flight.next().done) {
      moveInAir(ctx)
      yield
    }
    // 着地フレームにも移動し、その場で穴の判定を再開する
    ctx.holdsPitFall = false
    ctx.ignoreInput = false
    ctx.onDamage = undefined
    moveInAir(ctx)
    yield
  } finally {
    if (!hit) flight.return()
  }
}
