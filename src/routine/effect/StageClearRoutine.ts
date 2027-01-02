import { RoutineBase } from "../RoutineBase"
import { wait } from "../Util"
import { getStage } from "../../stage/Stage"
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../../stage/Field"

// 左端から画面中央まで動くフレーム数
const SLIDE_IN_FRAMES = 20
// 画面中央で止まっているフレーム数
const STAY_FRAMES = 60
// フェードアウトにかけるフレーム数
const FADE_OUT_FRAMES = 30

// ステージクリアの表示：画面の左から中央へ滑り込み、しばらく止まってからフェードアウトして消える。
// 消えたら Stage にクリア演出の終了を知らせる。'ui' グループ（画面上の座標）に置いて使う
export class StageClearRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  protected *generateUpdate (): Generator<void, void, unknown> {
    // 画面の左外（Actor の右端が画面の左端に接する位置）から始める
    const startX = -this.actor.width / 2
    const endX = SCREEN_WIDTH / 2
    this.actor.position.set(startX, SCREEN_HEIGHT / 2)
    for (let i = 1; i <= SLIDE_IN_FRAMES; i++) {
      // ease-out（減速しながら止まる）
      const t = 1 - (1 - i / SLIDE_IN_FRAMES) ** 3
      this.actor.x = startX + (endX - startX) * t
      yield
    }
    yield* wait(STAY_FRAMES)
    for (let i = 1; i <= FADE_OUT_FRAMES; i++) {
      this.actor.alpha = 1 - i / FADE_OUT_FRAMES
      yield
    }
    this.actor.kill()
    getStage().onClear()
  }
}
