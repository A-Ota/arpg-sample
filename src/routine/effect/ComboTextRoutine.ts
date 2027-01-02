import { Actor } from "../../actor/Actor"
import { getStage } from "../../stage/Stage"
import { RoutineBase } from "../RoutineBase"

// 命中したフレームを含む表示時間と、最後に薄くなる時間（フレーム）
const DISPLAY_FRAMES = 24
const FADE_FRAMES = 8
// 足元から表示位置までの高さと、そこから浮かぶ距離（ピクセル）
const HEAD_OFFSET = 32
const RISE = 22
// 画面の上端で文字が切れないように取る余白（ピクセル）
const TOP_MARGIN = 9

// ヒットストップ中も文字は浮かび続ける。敵が下へ吹き飛んでも文字は下がらない
export class ComboTextRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  private readonly startY: number

  constructor (private readonly enemy: Actor) {
    super()
    this.startY = enemy.y - HEAD_OFFSET
  }

  // 衝突判定は UI の更新後なので、命中したフレームの位置はここで決める
  init (actor: Actor): void {
    super.init(actor)
    this.showFrame(0)
  }

  private showFrame (frame: number): void {
    const field = getStage().field
    const rise = RISE * (1 - (1 - frame / DISPLAY_FRAMES) ** 2)
    const x = this.enemy.x + field.x
    const y = this.startY - rise + field.y
    this.actor.position.set(Math.round(x), Math.max(TOP_MARGIN, Math.round(y)))
    this.actor.alpha = Math.min(1, (DISPLAY_FRAMES - frame) / FADE_FRAMES)
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let frame = 1; frame < DISPLAY_FRAMES; frame++) {
      this.showFrame(frame)
      yield
    }
    this.actor.kill()
  }
}
