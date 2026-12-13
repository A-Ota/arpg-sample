import { Actor } from "../actor/Actor"
import { RoutineBase } from "./RoutineBase"

// 持ち主（parent）の位置に追従する。再生が終わったら WeaponAppearance が Actor を消す
export class WeaponRoutine extends RoutineBase {
  constructor (private parent: Actor) {
    super()
  }
  *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      this.actor.position.set(this.parent.x, this.parent.y)
      yield
    }
  }
}
