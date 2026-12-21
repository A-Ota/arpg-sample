import { RoutineBase } from "../RoutineBase"
import { calcMoveXY, Dir8State } from "../../Util"
import { wait } from "../Util"
import { PitFallRoutine } from "../interrupt/PitFallRoutine"
import { Actor } from "../../actor/Actor"
import { EmptyAppearance } from "../../appearance/EmptyAppearance"
import { getStage } from "../../stage/Stage"
import { BodyAttackRoutine } from "../attack/BodyAttackRoutine"

const DIRECTIONS = [1, 2, 3, 4, 6, 7, 8, 9]

// うろうろ：待機と、ランダムな方向への歩行を繰り返す。ぶつかったら歩行をやめて待機に戻る
// random はテストで差し替えるための引数
export class SlimeRoutine extends RoutineBase {
  public readonly updateDuringHitstop = false
  constructor (private dir8State: Dir8State, private random: () => number = Math.random) {
    super()
  }

  private randomInt (n: number) {
    return Math.floor(this.random() * n)
  }

  // direction の方向へ speed で frames フレーム歩く。壁にぶつかったらその場でやめる
  private *walk (direction: number, speed: number, frames: number) {
    const [moveX, moveY] = calcMoveXY(direction, speed)
    this.dir8State.direction = direction
    for (let i = 0; i < frames; ++i) {
      if (this.actor.move(moveX, moveY)) {
        return
      }
      yield
    }
  }

  // 穴に落ちたら縮んで消える
  onFallIntoPit (): void {
    this.actor.interrupt(new PitFallRoutine(this.dir8State))
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    // 当たるだけでダメージを受けるように、生まれた瞬間に体当たりの攻撃判定を纏う。スライムが消えたら（finally）一緒に消す
    const bodyAttack = new Actor(new EmptyAppearance(), new BodyAttackRoutine(this.actor))
    bodyAttack.position.set(this.actor.x, this.actor.y)
    getStage().addActor(bodyAttack, 'enemyShot')
    try {
      let waitFrames = 60
      while (true) {
        yield* wait(waitFrames)
        yield* this.walk(DIRECTIONS[this.randomInt(DIRECTIONS.length)], 0.6, 60)
        waitFrames = 60 + 30 * this.randomInt(3)
      }
    } finally {
      bodyAttack.kill()
    }
  }
}
