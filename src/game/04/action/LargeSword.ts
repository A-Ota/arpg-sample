import type { MeleeWeaponSpec } from '../routine/attack/MeleeWeaponRoutine'
import { wait } from '../routine/Util'
import { calcMoveXY, direction8 } from '../Util'
import { equipMelee, MeleeFrame, MeleeMove, playMelee } from './MeleeAttack'
import type { ActionContext, ActionDefinition } from './PlayerAction'

const SHEET = '/arpg-sample/images/game/04/attack/large-sword.json'
const SWORD: MeleeWeaponSpec = {
  signedRotation: true, forwardOffset: 6, followRotation: true, damage: 3, damageType: 'strong',
  knockBack: 'weak', hitStop: 9, sound: 'slash'
}

const LEFT = [{ x: -24, y: -18, radius: 12 }, { x: -6, y: -30, radius: 12 }]
const RIGHT = [
  { x: -6, y: -30, radius: 12 },
  { x: 16, y: -26, radius: 12 },
  { x: 32, y: -10, radius: 12 }
]

// 4F 構えてから 2F ずつ振る。最後の絵はさらに 4F 残す
function swingFrames (speed: number): MeleeFrame[] {
  return [
    { duration: 4, sprite: 0 },
    { duration: 2, sprite: 0, speed },
    { duration: 2, sprite: 1, speed },
    { duration: 2, sprite: 2 },
    { duration: 2, sprite: 3, attacking: true },
    { duration: 2, sprite: 4, attacking: true },
    { duration: 2, sprite: 5, attacking: true, hits: LEFT },
    { duration: 2, sprite: 6, attacking: true, hits: LEFT },
    { duration: 2, sprite: 7, attacking: true, hits: LEFT },
    { duration: 2, sprite: 8, attacking: true, hits: LEFT },
    { duration: 2, sprite: 9, attacking: true, hits: LEFT },
    { duration: 2, sprite: 10, attacking: true, hits: RIGHT },
    { duration: 2, sprite: 11, attacking: true, hits: RIGHT, cancelable: true },
    { duration: 2, sprite: 12, attacking: true, hits: RIGHT, cancelable: true },
    { duration: 2, sprite: 13, attacking: true, hits: RIGHT, cancelable: true },
    { duration: 2, sprite: 14, attacking: true, cancelable: true },
    { duration: 6, sprite: 15, attacking: true, cancelable: true }
  ]
}

const FIRST: MeleeMove = { sheet: SHEET, weapon: SWORD, frames: swingFrames(0), recovery: 15 }
const SECOND: MeleeMove = {
  sheet: SHEET, weapon: { ...SWORD, knockBack: 'normal' }, mirrored: true, frames: swingFrames(3), recovery: 20
}

// 回転中は方向入力で移動でき、最後の 1 周だけ吹き飛ばす
const SPIN_WEAPON = { ...SWORD, damage: 2, knockBack: null }
const SPIN_TURNS = 3
const TURN: MeleeFrame = { duration: 16, sprite: 7, attacking: true, hits: LEFT, resetHits: true }
const SPIN_SPEED = 0.9 // px/フレーム
const SPIN_RECOVERY = 18

export const largeSword: ActionDefinition = {
  name: 'ラージソード',
  price: 100,
  levels: ['広範囲の斬り払い', '2連撃', '必殺技・回転斬り'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => playMelee(ctx, FIRST),
    followUps: level >= 2 ? [ctx => playMelee(ctx, SECOND)] : [],
    special: level >= 3 ? spin : undefined,
    sheets: [SHEET]
  })
}

function* spin (ctx: ActionContext): Generator<void, void, unknown> {
  ctx.slideSpeed = 0
  ctx.motionFrames = SPIN_TURNS * TURN.duration + SPIN_RECOVERY
  const melee = equipMelee(ctx, { sheet: SHEET, weapon: SPIN_WEAPON })
  const start = melee.weapon.rotation
  const facing = ctx.state.direction
  try {
    for (let turn = 1; turn <= SPIN_TURNS; turn++) {
      melee.setFrame(turn === SPIN_TURNS ? { ...TURN, knockBack: 'normal' } : TURN)
      for (let i = 0; i < TURN.duration; i++) {
        const angle = start + 2 * Math.PI * i / TURN.duration
        melee.weapon.rotation = angle
        ctx.state.direction = direction8(Math.sin(angle), -Math.cos(angle))
        const direction = ctx.readDirection()
        if (direction != null) ctx.actor.move(...calcMoveXY(direction, SPIN_SPEED))
        yield
      }
    }
  } finally {
    melee.remove()
    ctx.state.direction = facing
  }
  ctx.cancelable = true
  yield* wait(SPIN_RECOVERY)
}
