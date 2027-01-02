import * as PIXI from 'pixi.js'
import type { Actor } from '../actor/Actor'
import { EPSILON, footOverlapsRect, RectLike } from '../Util'

// 画像の上下のレールは固定し、この間のベルトだけを流す（ピクセル）
const RAIL_HEIGHT = 7

// Tiled のタイルオブジェクトは左下が回転の中心。移動方向は画像の右向きに合わせる
type Placement = RectLike & { rotation: number; flipX: boolean; flipY: boolean }
type Motion =
  | { type: 'conveyor'; speed: number }
  | { type: 'movingPlatform'; speed: number; distance: number; waitFrames: number }

// ベルトと往復床は、動かす部分だけが異なる。乗っているキャラにはどちらも同じ移動量を渡す
export class MovingFloor extends PIXI.Container {
  private readonly axis: PIXI.PointData
  private readonly belt?: PIXI.TilingSprite
  private travel = 0
  private travelDirection = 1
  private waiting = 0

  constructor (texture: PIXI.Texture, private readonly placement: Placement, private readonly motion: Motion) {
    super()
    const { x, y, width, height, rotation, flipX, flipY } = placement
    this.position.set(x, y)
    this.rotation = rotation * Math.PI / 180
    // 90 度回転時に境界上の足元が浮動小数点誤差で外れないようにする
    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)
    this.axis = { x: Math.abs(cos) < EPSILON ? 0 : cos, y: Math.abs(sin) < EPSILON ? 0 : sin }
    const surface = this.addChild(new PIXI.Container())
    surface.position.set(flipX ? width : 0, flipY ? 0 : -height)
    surface.scale.set((flipX ? -width : width) / texture.width, (flipY ? -height : height) / texture.height)
    surface.addChild(new PIXI.Sprite(texture))
    if (motion.speed <= 0) throw new Error('Floor speed must be positive')
    if (motion.type === 'conveyor') {
      const frame = new PIXI.Rectangle(0, RAIL_HEIGHT, texture.width, texture.height - 2 * RAIL_HEIGHT)
      this.belt = surface.addChild(new PIXI.TilingSprite({ texture: new PIXI.Texture({ source: texture.source, frame }) }))
      this.belt.y = RAIL_HEIGHT
    } else {
      if (motion.distance <= 0 || !Number.isInteger(motion.waitFrames) || motion.waitFrames < 0) {
        throw new Error('Invalid moving platform distance or waitFrames')
      }
      this.waiting = motion.waitFrames
    }
  }

  // 床に乗って運ばれるかは中心点、落下を防ぐかは足元の円との重なりで決める
  covers (point: PIXI.PointData, radius = 0): boolean {
    const dx = point.x - this.x
    const dy = point.y - this.y
    const x = dx * this.axis.x + dy * this.axis.y
    const y = dy * this.axis.x - dx * this.axis.y
    const { width, height } = this.placement
    return footOverlapsRect(x, y + height, width, height, radius)
  }

  // 1F 分だけ進める。端までの残りが速度に満たないときは、乗員もその分だけ動かす
  private advance (): number {
    const motion = this.motion
    if (motion.type === 'conveyor') return motion.speed
    if (this.waiting > 0) {
      this.waiting--
      return 0
    }
    const target = this.travelDirection > 0 ? motion.distance : 0
    const remaining = target - this.travel
    const reached = Math.abs(remaining) <= motion.speed + EPSILON
    const step = reached ? remaining : this.travelDirection * motion.speed
    this.travel = reached ? target : this.travel + step
    if (reached) {
      this.travelDirection *= -1
      this.waiting = motion.waitFrames
    }
    return step
  }

  update (grounded: Set<Actor>): void {
    // 床が移る前に乗員を確定する。床が重なる場所でも同じキャラを 2 回運ばない
    const riders: Actor[] = []
    for (const actor of grounded) {
      if (!this.covers(actor)) continue
      riders.push(actor)
      grounded.delete(actor)
    }
    const step = this.advance()
    if (step === 0) return
    const sign = this.placement.flipX ? -1 : 1
    if (this.belt) {
      // Tiled で拡縮しても、矢印が乗員と同じ速度で流れるよう画像内の距離に変換する
      const pixels = step * this.belt.width / this.placement.width
      this.belt.tilePosition.x = (this.belt.tilePosition.x + pixels) % this.belt.width
    } else {
      // 往復を繰り返しても端点がずれないよう、配置位置からの距離で決める
      const offset = sign * this.travel
      this.position.set(this.placement.x + this.axis.x * offset, this.placement.y + this.axis.y * offset)
    }
    // 接している乗員は進行方向の先頭から動かす。壁や床の外のキャラには通常どおり止められる
    const dx = this.axis.x * sign * step
    const dy = this.axis.y * sign * step
    riders.sort((a, b) => (b.x - a.x) * dx + (b.y - a.y) * dy)
    for (const actor of riders) {
      actor.move(dx, dy)
      actor.updateZIndex()
    }
  }
}
