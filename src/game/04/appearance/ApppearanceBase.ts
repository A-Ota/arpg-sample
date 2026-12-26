import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor";
import { step } from "../Util";
import { getStage } from "../stage/Stage";

// Actor の見た目。派生クラスは setup で表示物を作り、generateUpdate で毎フレームの変化を書く。
// 当たり判定の表示（デバッグ表示が ON のときだけ）はこのクラスが毎フレーム描き直すので、派生クラスは気にしなくてよい
export abstract class AppearanceBase {
  protected actor!: Actor
  private updater: Generator | null = null
  private hitDebug!: PIXI.Graphics
  protected readonly showHitDebug: boolean = true
  // ヒットストップ中も generateUpdate を進めるか。既定では止める（当たり判定の表示は止めない）。
  // ルーチンや割り込みの updateDuringHitstop とは別に判定するので、入力を受け付け続けるプレイヤーでも見た目は止められる
  public readonly updateDuringHitstop: boolean = false
  // Actor のコンストラクタは init の完了を待たないので、setup は同期的に初期化する
  protected abstract setup (): void
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  protected *generateUpdate (): Generator {
    while (true) {
      yield
    }
  }
  // Actor のコンストラクタから呼ぶ
  init (actor: Actor): void {
    this.actor = actor
    this.setup()
    // 当たり判定の表示は派生クラスの表示物より手前に置く
    this.hitDebug = new PIXI.Graphics()
    this.hitDebug.alpha = 0.7
    actor.addChild(this.hitDebug)
    this.refreshHitDebug()
    this.updater = this.generateUpdate()
  }
  // Actor.update から毎フレーム呼ぶ。generateUpdate が終わった後も当たり判定の表示は更新し続ける
  update (): void {
    if (this.updateDuringHitstop || getStage().hitStopFrame === 0) {
      this.updater = step(this.updater)
    }
    this.refreshHitDebug()
  }
  // Actor.finalize から呼ぶ。generateUpdate を終わらせる（finally が実行される）
  finalize (): void {
    const updater = this.updater
    this.updater = null
    updater?.return(undefined)
  }
  // デバッグ表示の ON/OFF に合わせて当たり判定の表示を切り替え、ON なら描き直す。
  // 更新中に追加された Actor は update されずに描画されることがあるので、init でも呼ぶ
  private refreshHitDebug (): void {
    this.hitDebug.visible = this.showHitDebug && getStage().debug
    if (this.hitDebug.visible) {
      this.drawHitDebug()
    }
  }
  // 当たり判定の表示を描き直す（赤：他キャラとの判定に使う円、青：壁との判定に使う正方形、緑：中心点）。
  // hitCircles や hitSize は生成後に変わることがあるので毎フレーム呼ぶ
  private drawHitDebug (): void {
    const actor = this.actor
    const half = actor.hitSize / 2
    this.hitDebug.clear()
    actor.hitCircles.forEach(({ x, y, radius }) => {
      this.hitDebug.circle(x, y, radius - 1).stroke({ width: 2, color: 0xFF5555, alpha: 1 })
    })
    this.hitDebug.rect(-half, -half, actor.hitSize, actor.hitSize).stroke({ width: 2, color: 0x5555FF, alpha: 1 })
    this.hitDebug.circle(0, 0, 2).fill({ color: 0x55FF55, alpha: 1 })
  }
}
