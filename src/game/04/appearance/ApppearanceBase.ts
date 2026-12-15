import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor";

export abstract class AppearanceBase {
  private hitDebug!: PIXI.Graphics
  abstract setup (actor: Actor): void
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  *generateUpdate (): Generator {
    while (true) {
      yield
    }
  }
  // 当たり判定の表示を描き直す（赤：他キャラとの判定に使う円、青：壁との判定に使う正方形、緑：中心点）。
  // hitCircles や hitSize は生成後に変わることがあるので、setupHitDebug を呼んだ派生クラスは generateUpdate で毎フレーム呼ぶ
  protected drawHitDebug (actor: Actor): void {
    if (this.hitDebug == null) {
      this.hitDebug = new PIXI.Graphics()
      this.hitDebug.alpha = 0.7
      actor.addChild(this.hitDebug)
    }
    const half = actor.hitSize / 2
    this.hitDebug.clear()
    actor.hitCircles.forEach(({ x, y, radius }) => {
      this.hitDebug.circle(x, y, radius - 1).stroke({ width: 2, color: 0xFF5555, alpha: 1 })
    })
    this.hitDebug.rect(-half, -half, actor.hitSize, actor.hitSize).stroke({ width: 2, color: 0x5555FF, alpha: 1 })
    this.hitDebug.circle(0, 0, 2).fill({ color: 0x55FF55, alpha: 1 })
  }
}
