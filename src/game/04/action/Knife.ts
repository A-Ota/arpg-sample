import { Actor } from '../actor/Actor'
import { WeaponAppearance } from '../appearance/WeaponAppearance'
import { KnifeRoutine, KNIFE_THROW_URL, throwKnife } from '../routine/attack/KnifeRoutine'
import { wait } from '../routine/Util'
import { ActionContext, ActionDefinition, stepIn, STEP_IN_FRAMES } from './PlayerAction'

const KNIFE_URL = '/arpg-sample/images/game/04/attack/knife.json'
const STEP_SPEED = 1
// 突きの姿勢・硬直（フレーム）。2 撃目から次の初撃はのけぞり中に繋がらない
const STAB_FRAMES = 8
const RECOVERY_FRAMES = 9
const SECOND_RECOVERY_FRAMES = 14
// 投げる間隔と姿勢・硬直（フレーム）、左右のずれ（ピクセル）
const THROW_INTERVAL = 6
const THROW_POSE_FRAMES = 4
const THROW_RECOVERY_FRAMES = 16
const THROW_OFFSET = 4

export const knife: ActionDefinition = {
  name: 'ナイフ',
  price: 100,
  levels: ['突き', '2連撃', '必殺技・投げナイフ'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => stab(ctx, false),
    followUps: level >= 2 ? [ctx => stab(ctx, true)] : [],
    special: level >= 3 ? throwKnives : undefined,
    sheets: [KNIFE_URL],
    textures: level >= 3 ? [KNIFE_THROW_URL] : []
  })
}

function* stab (ctx: ActionContext, second: boolean): Generator<void, void, unknown> {
  const { actor, state } = ctx
  const weapon = new Actor(new WeaponAppearance(KNIFE_URL, state, second), new KnifeRoutine(actor, state, () => {
    ctx.hit = true
  }))
  ctx.addMeleeWeapon(weapon)
  try {
    state.attacking = true
    if (second) yield* stepIn(ctx, STEP_SPEED)
    yield* wait(second ? STAB_FRAMES - STEP_IN_FRAMES : STAB_FRAMES)
    state.attacking = false
    ctx.cancelable = true
    yield* wait(second ? SECOND_RECOVERY_FRAMES : RECOVERY_FRAMES)
  } finally {
    weapon.kill()
  }
}

// 片方が命中すれば 2 投後の硬直をキャンセルできる。飛んでいる弾は残す
function* throwKnives (ctx: ActionContext): Generator<void, void, unknown> {
  for (const offset of [-THROW_OFFSET, THROW_OFFSET]) {
    ctx.state.attacking = true
    throwKnife(ctx.actor, ctx.state.direction, offset, () => {
      ctx.hit = true
    })
    yield* wait(THROW_POSE_FRAMES)
    ctx.state.attacking = false
    yield* wait(THROW_INTERVAL - THROW_POSE_FRAMES)
  }
  ctx.cancelable = true
  yield* wait(THROW_RECOVERY_FRAMES)
}
