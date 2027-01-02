import { RodAppearance } from '../appearance/WeaponAppearance'
import { strikeThunderbolt, THUNDER_URL } from '../routine/attack/ThunderboltRoutine'
import { calcMoveXY } from '../Util'
import { ActionContext, ActionDefinition } from './PlayerAction'
import { castSpell } from './Rod'

// 杖を振り下ろしたときの術者から着弾点までの距離（ピクセル）
const RANGE = 80

export const thunderbolt: ActionDefinition = {
  name: 'サンダーボルト',
  price: 100,
  levels: ['壁を越えて前方に落雷', '必殺技・渦巻く雷'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => cast(ctx, false),
    special: level >= 2 ? ctx => cast(ctx, true) : undefined,
    sheets: [RodAppearance.URL, THUNDER_URL]
  })
}

function cast (ctx: ActionContext, special: boolean): Generator<void, void, unknown> {
  return castSpell(ctx, (origin, onHit) => {
    const [dx, dy] = calcMoveXY(ctx.state.direction, RANGE)
    const center = { x: ctx.actor.x + dx, y: ctx.actor.y + dy }
    strikeThunderbolt(center, origin, special, onHit)
  })
}
