import { Actor } from '../actor/Actor'
import { LongSwordSpecialAppearance, WeaponAppearance } from '../appearance/WeaponAppearance'
import { LongSwordRoutine, SWORD_RUSH_FRAMES } from '../routine/attack/LongSwordRoutine'
import { wait } from '../routine/Util'
import { ActionContext, ActionDefinition, stepIn, STEP_IN_FRAMES } from './PlayerAction'

const SWORD_URL = '/arpg-sample/images/game/04/attack/long-sword.json'
// 2 撃目と必殺技の踏み込み速度（ピクセル/フレーム）
const STEP_SPEED = 5
const RUSH_SPEED = 8

export const longSword: ActionDefinition = {
  name: 'ロングソード',
  price: 100,
  levels: ['斬り払い', '2連撃', '必殺技・突進斬り'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => swing(ctx, false, false),
    followUps: level >= 2 ? [ctx => swing(ctx, true, false)] : [],
    special: level >= 3 ? ctx => swing(ctx, false, true) : undefined,
    sheets: level >= 3 ? [SWORD_URL, LongSwordSpecialAppearance.URL] : [SWORD_URL]
  })
}

function* swing (ctx: ActionContext, mirrored: boolean, special: boolean): Generator<void, void, unknown> {
  const { actor, state } = ctx
  const appearance = special ? new LongSwordSpecialAppearance(state) : new WeaponAppearance(SWORD_URL, state, mirrored)
  const weapon = new Actor(appearance, new LongSwordRoutine(actor, state, mirrored, () => {
    ctx.hit = true
  }, special))
  ctx.addMeleeWeapon(weapon)
  try {
    if (special) {
      // 必殺技の踏み込みには直前のダッシュの滑りを乗せない
      ctx.slideSpeed = 0
      state.attacking = true
      yield* stepIn(ctx, RUSH_SPEED, SWORD_RUSH_FRAMES)
      state.attacking = false
      yield* wait(4)
      ctx.cancelable = true
      yield* wait(12)
    } else {
      yield* mirrored ? stepIn(ctx, STEP_SPEED) : wait(STEP_IN_FRAMES)
      state.attacking = true
      yield* wait(10)
      state.attacking = false
      ctx.cancelable = true
    }
    yield* wait(mirrored || special ? 16 : 11)
  } finally {
    weapon.kill()
  }
}
