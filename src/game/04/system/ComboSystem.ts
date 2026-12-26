import { Actor } from "../actor/Actor"
import { TextAppearance } from "../appearance/TextAppearance"
import { ComboTextRoutine } from "../routine/effect/ComboTextRoutine"
import { DamagedRoutine } from "../routine/interrupt/DamagedRoutine"
import { getStage } from "../stage/Stage"

type Combo = {
  hits: number
  label?: Actor
}

// 同じ攻撃で複数の敵に当たっても、連続ヒット数は敵ごとに数える
export class ComboSystem {
  private readonly combos = new WeakMap<Actor, Combo>()

  // 前の攻撃ののけぞりが残っているかを見るため、DamagedRoutine を入れ替える前に呼ぶ
  recordHit (enemy: Actor): void {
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
