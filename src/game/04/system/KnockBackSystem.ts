import type { PointData } from "pixi.js"
import type { Actor } from "../actor/Actor"
import { EPSILON } from "../Util"

// 各キャラのノックバックで壁に遮られた分を集め、1 フレームに 1 回だけ攻撃者を押し戻す
export class KnockBackSystem {
  private recoilX = 0
  private recoilY = 0
  private count = 0

  constructor (private readonly getPlayer: () => Actor | undefined) {}

  // プレイヤーの攻撃で壁に当たった敵だけを平均に含める。体当たりやトゲの反動は返さない
  recordWallBlock (attacker: Actor, blocked: Readonly<PointData>): void {
    if (attacker !== this.getPlayer() || Math.hypot(blocked.x, blocked.y) < EPSILON) {
      return
    }
    this.recoilX -= blocked.x
    this.recoilY -= blocked.y
    this.count++
  }

  // 全員の移動が確定してから、武器が追従する前に呼ぶ
  resolve (): void {
    if (this.count === 0) {
      return
    }
    const dx = this.recoilX / this.count
    const dy = this.recoilY / this.count
    this.recoilX = this.recoilY = this.count = 0

    const player = this.getPlayer()
    if (player?.exists && player.hitCircles.length > 0) {
      // 反動中も攻撃や連撃を続けられるよう、割り込みを追加せずに移動する
      player.move(dx, dy)
      player.updateZIndex()
    }
  }
}
