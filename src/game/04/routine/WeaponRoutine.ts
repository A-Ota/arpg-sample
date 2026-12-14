import { Actor } from "../actor/Actor"
import { calcMoveXY, Dir8State } from "../Util"
import { RoutineBase } from "./RoutineBase"

// 武器をプレイヤーの中心から向いている方向へずらす距離（ピクセル）
const FORWARD_OFFSET = 4

// 持ち主（parent）の位置に追従する。再生が終わったら WeaponAppearance が Actor を消す
export class WeaponRoutine extends RoutineBase {
  constructor (private parent: Actor, private dir8State: Dir8State) {
    super()
  }
  *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      const direction = this.dir8State.direction
      const [x, y] = calcMoveXY(direction, FORWARD_OFFSET)
      this.actor.position.set(this.parent.x + x, this.parent.y + y)
      yield
    }
  }
}
