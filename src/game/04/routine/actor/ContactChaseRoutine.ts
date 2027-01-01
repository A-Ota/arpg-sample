import { Actor } from "../../actor/Actor"
import { EmptyAppearance } from "../../appearance/EmptyAppearance"
import { getStage } from "../../stage/Stage"
import { Dir8State } from "../../Util"
import { BodyAttackRoutine } from "../attack/BodyAttackRoutine"
import { RoutineBase } from "../RoutineBase"
import { chaseTarget } from "./Chase"

const CHASE_SPEED = 0.6 // ピクセル/フレーム

export abstract class ContactChaseRoutine extends RoutineBase {
  protected readonly avoidEnemy?: (enemy: Actor) => boolean

  constructor (protected dir8State: Dir8State) {
    super()
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    // 初回の移動から体当たりの判定を持ち、本体が消えたら一緒に消す
    const bodyAttack = new Actor(new EmptyAppearance(), new BodyAttackRoutine(this.actor))
    bodyAttack.position.set(this.actor.x, this.actor.y)
    getStage().addActor(bodyAttack, 'enemyShot')
    try {
      yield* chaseTarget(this.actor, this.dir8State, CHASE_SPEED, { avoidEnemy: this.avoidEnemy })
    } finally {
      bodyAttack.kill()
    }
  }
}
