import { RoutineBase } from "../RoutineBase"
import { Dir8State } from "../../Util"
import { PitFallRoutine } from "../interrupt/PitFallRoutine"
import { Actor } from "../../actor/Actor"
import { EmptyAppearance } from "../../appearance/EmptyAppearance"
import { getStage } from "../../stage/Stage"
import { chaseTarget } from "./Chase"
import { BodyAttackRoutine } from "../attack/BodyAttackRoutine"

const WALK_SPEED = 0.6 // ピクセル/フレーム

export class SlimeRoutine extends RoutineBase {
  constructor (private dir8State: Dir8State) {
    super()
  }

  // 穴に落ちたら縮んで消える
  onFallIntoPit (): void {
    this.actor.interrupt(new PitFallRoutine(this.dir8State))
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    // 当たるだけでダメージを受けるように、生まれた瞬間に体当たりの攻撃判定を纏う。スライムが消えたら（finally）一緒に消す
    const bodyAttack = new Actor(new EmptyAppearance(), new BodyAttackRoutine(this.actor))
    bodyAttack.position.set(this.actor.x, this.actor.y)
    const stage = getStage()
    stage.addActor(bodyAttack, 'enemyShot')
    try {
      yield* chaseTarget(this.actor, this.dir8State, WALK_SPEED)
    } finally {
      bodyAttack.kill()
    }
  }
}
