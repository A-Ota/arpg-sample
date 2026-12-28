import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"

export class SimpleAppearance extends AppearanceBase {
  constructor (private imagePath: string, private anchorX = 0.5, private anchorY = 0.5) {
    super()
  }
  protected setup (): void {
    const sprite = PIXI.Sprite.from(this.imagePath)
    sprite.anchor.set(this.anchorX, this.anchorY)
    this.actor.addChild(sprite)
  }
}
