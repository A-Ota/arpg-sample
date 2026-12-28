import { RodAppearance } from '../appearance/WeaponAppearance'
import { FIREBALL, FIREWALL, shootFire } from '../routine/attack/FireballRoutine'
import { calcMoveXY } from '../Util'
import { ActionContext, ActionDefinition } from './PlayerAction'
import { castSpell } from './Rod'

export const fireball: ActionDefinition = {
  name: 'ファイヤーボール',
  price: 100,
  levels: ['火球を放つ', '必殺技・ファイアウォール'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => cast(ctx, false),
    special: level >= 2 ? ctx => cast(ctx, true) : undefined,
    sheets: level >= 2 ? [RodAppearance.URL, FIREBALL.url, FIREWALL.url] : [RodAppearance.URL, FIREBALL.url]
  })
}

function cast (ctx: ActionContext, wall: boolean): Generator<void, void, unknown> {
  return castSpell(ctx, (origin, onHit) => {
    shootFire(ctx.actor, calcMoveXY(ctx.state.direction, 1), { group: 'playerShot', origin, wall, onHit })
  })
}
