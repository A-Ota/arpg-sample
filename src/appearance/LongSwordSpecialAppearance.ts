import * as PIXI from 'pixi.js'
import { AppearanceBase } from './ApppearanceBase'
import type { FrameState } from './FrameSelectAppearance'

// 技が選んだ剣のコマと、左から残す斬撃波の枚数を同時に描く
export class LongSwordSpecialAppearance extends AppearanceBase {
  private blade!: PIXI.Sprite
  private trail!: PIXI.Sprite[]
  private textures!: PIXI.Spritesheet['textures']

  constructor (private sheet: string, private pose: FrameState & { waves: number }) {
    super()
  }

  protected setup (): void {
    this.textures = PIXI.Assets.get<PIXI.Spritesheet>(this.sheet).textures
    const addSprite = (name: string): PIXI.Sprite => {
      const sprite = new PIXI.Sprite(this.textures[name])
      // 斬撃波の中央（素材の x = 50）を進行方向に合わせる
      sprite.anchor.set(50 / 96, 0.8)
      sprite.scale.set(1.06)
      this.actor.addChild(sprite)
      return sprite
    }
    this.blade = addSprite(this.pose.frame)
    this.trail = ['wave-start', 'wave-left', 'wave-center', 'wave-right'].map(addSprite)
    this.trail.forEach(sprite => { sprite.visible = false })
  }

  protected *generateUpdate (): Generator {
    while (true) {
      this.blade.texture = this.textures[this.pose.frame]
      this.trail.forEach((sprite, i) => { sprite.visible = i < this.pose.waves })
      yield
    }
  }
}
