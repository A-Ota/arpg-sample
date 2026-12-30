import { Sprite } from 'pixi.js'
import { AppearanceBase } from './ApppearanceBase'

// 衝撃波の立ち上がりと消え際（フレーム）
const FADE_FRAMES = 3

export class DashAppearance extends AppearanceBase {
  static readonly URL = '/arpg-sample/images/game/04/attack/dash-sp.png'
  private wave!: Sprite

  constructor (private angle: number, private frames: number) {
    super()
  }

  protected setup (): void {
    this.wave = Sprite.from(DashAppearance.URL)
    // 右向きの絵の光輪を体の中心に合わせ、足元の攻撃判定とは別に回転させる
    this.wave.anchor.set(68 / 128, 0.5)
    this.wave.y = -8
    this.wave.rotation = this.angle
    this.actor.addChild(this.wave)
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    for (let frame = 1; frame <= this.frames; frame++) {
      const strength = Math.min(frame, this.frames - frame + 1, FADE_FRAMES) / FADE_FRAMES
      this.wave.scale.set(0.8 + 0.2 * strength)
      this.wave.alpha = 0.85 * strength
      yield
    }
  }
}
