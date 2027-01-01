import type { ActionContext } from "../action/PlayerAction"
import { Actor } from "../actor/Actor"
import { TextAppearance } from "../appearance/TextAppearance"
import type { ActionButton } from "../GamepadSettings"
import { ComboTextRoutine } from "../routine/effect/ComboTextRoutine"
import { DamagedRoutine } from "../routine/interrupt/DamagedRoutine"
import { getStage } from "../stage/Stage"

type Combo = {
  hits: number
  label?: Actor
}

export type ComboStatus = {
  active: boolean
  usedSpecials: ActionButton[]
}

// 同じ攻撃で複数の敵に当たっても、連続ヒット数は敵ごとに数える
export class ComboSystem {
  private readonly combos = new Map<Actor, Combo>()
  readonly status: ComboStatus = { active: false, usedSpecials: [] }

  // キャラの更新後、新しい命中を判定する前にのけぞりが切れた相手を外す
  expire (): void {
    for (const enemy of this.combos.keys()) {
      if (!enemy.exists || !enemy.isInterruptedBy(DamagedRoutine)) this.combos.delete(enemy)
    }
    if (this.status.active && !this.combos.size) {
      this.status.active = false
      this.status.usedSpecials = []
    }
  }

  // ステージ中は装備が固定で、同じ武装は 1 ボタンだけに割り当てられる
  usedSpecial (button: ActionButton): boolean {
    return this.status.usedSpecials.includes(button)
  }

  recordSpecial (button: ActionButton): void {
    if (this.status.active && !this.usedSpecial(button)) this.status.usedSpecials.push(button)
  }

  // 前の攻撃ののけぞりが残っているかを見るため、DamagedRoutine を入れ替える前に呼ぶ
  recordHit (enemy: Actor, ctx: ActionContext): void {
    ctx.hit = true
    this.status.active = true
    // 初撃が SP の場合や、技の終了後に飛び道具が届いた場合も発射元の SP を記録する
    if (ctx.specialButton) this.recordSpecial(ctx.specialButton)
    const combo = this.combos.get(enemy)
    combo?.label?.kill()
    if (!combo || !enemy.isInterruptedBy(DamagedRoutine)) {
      this.combos.set(enemy, { hits: 1 })
      return
    }

    combo.hits++
    const text = new TextAppearance(`${combo.hits}HIT`, {
      fontFamily: ['Arial Black', 'Arial', 'sans-serif'],
      fontSize: 8,
      fontWeight: '900',
      fontStyle: 'italic',
      fill: 0xFFEB70,
      stroke: { color: 0x271632, width: 2.5, join: 'round' },
      dropShadow: { color: 0xA13819, angle: Math.PI / 2, distance: 1 }
    })
    combo.label = new Actor(text, new ComboTextRoutine(enemy))
    getStage().addActor(combo.label, 'ui')
  }
}
