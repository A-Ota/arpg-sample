import { Actor, Z_FRONT } from '../actor/Actor'
import { DashAppearance } from '../appearance/DashAppearance'
import { DashAttackRoutine } from '../routine/attack/DashAttackRoutine'
import { FallRoutine } from '../routine/interrupt/FallRoutine'
import { wait } from '../routine/Util'
import { getStage } from '../stage/Stage'
import { calcMoveXY } from '../Util'
import { ActionContext, ActionDefinition, MovementCancel, stepIn, WALK_SPEED } from './PlayerAction'

// 通常ダッシュの予備動作と停止後の硬直（フレーム）
const DASH_STARTUP = 6
const DASH_RECOVERY = 8
// ダッシュの速度（ピクセル/フレーム）、等速のフレーム数とその後の減速率
const DASH_SPEED = WALK_SPEED * 3
const DASH_FULL_FRAMES = 12
const DASH_DECAY = 0.8
// 必殺技の突進速度（ピクセル/フレーム）、持続と硬直（フレーム）、波の中心までの距離と半径（ピクセル）
const RUSH_SPEED = 6
const RUSH_FRAMES = 18
const RUSH_RECOVERY = 6
const WAVE_OFFSET = 9
const WAVE_RADIUS = 18
// ジャンプの初速、重力と頂点の滞空フレーム数
const JUMP_SPEED = 4
const JUMP_GRAVITY = 0.35
const JUMP_APEX_FRAMES = 5

export const dash: ActionDefinition = {
  name: 'ダッシュ',
  price: 100,
  levels: ['前方へ走る', '走行時間 +2F', '走行時間 +4F・必殺技「衝撃波」'],
  build: level => ({
    run: ctx => run(ctx, DASH_FULL_FRAMES + 2 * (level - 1)),
    special: level >= 3 ? rush : undefined,
    textures: level >= 3 ? [DashAppearance.URL] : []
  })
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
  build: () => ({ keepFacing: true, run: ctx => stepIn(ctx, -4, 8) })
}

// 発動時の方向を保つ。途中で別の行動に移ったら、同じ時点から慣性を引き継ぐ
function* run (ctx: ActionContext, fullFrames: number): Generator<void, void, unknown> {
  const { actor, state } = ctx
  const direction = state.direction
  let frame = 0
  const speedAt = (n: number) => {
    const speed = DASH_SPEED * DASH_DECAY ** Math.max(0, n - fullFrames)
    return speed >= WALK_SPEED ? speed : 0
  }
  try {
    state.dash = 'ready'
    yield* wait(DASH_STARTUP)
    state.dash = 'run'
    const nextSpeed = () => speedAt(++frame)
    const cancel: MovementCancel = { direction, nextSpeed }
    for (let speed = nextSpeed(); speed > 0; speed = nextSpeed()) {
      const { x, y } = actor
      actor.move(...calcMoveXY(direction, speed))
      if (actor.x === x && actor.y === y) break
      // 次のフレームも走れる間だけ、攻撃やジャンプに慣性を渡して移れる
      ctx.movementCancel = speedAt(frame + 1) > 0 ? cancel : undefined
      yield
    }
  } finally {
    state.dash = undefined
    ctx.movementCancel = undefined
  }
  yield* wait(DASH_RECOVERY)
}

function* rush (ctx: ActionContext): Generator<void, void, unknown> {
  const { actor, state } = ctx
  const [x, y] = calcMoveXY(state.direction, WAVE_OFFSET)
  const wave = new Actor(new DashAppearance(Math.atan2(y, x), RUSH_FRAMES), new DashAttackRoutine(ctx),
    [{ x, y, radius: WAVE_RADIUS }])
  wave.zOffset = Z_FRONT - 1
  // 武器の壁反動は付けず、プレイヤー自身の移動で壁やマップ端に止まる
  getStage().addActor(wave, 'playerShot')
  const wasPassing = actor.passThroughActors
  try {
    actor.passThroughActors = true
    state.dash = 'run'
    ctx.movementCancel = { direction: 'facing', nextSpeed: () => RUSH_SPEED, invincible: true }
    yield* stepIn(ctx, RUSH_SPEED, RUSH_FRAMES)
  } finally {
    ctx.movementCancel = undefined
    wave.kill()
    state.dash = undefined
    actor.passThroughActors = wasPassing
  }
  ctx.cancelable = true
  yield* wait(RUSH_RECOVERY)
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
