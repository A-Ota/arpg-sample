import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"

export class SimpleAppearance extends AppearanceBase {
  constructor (private imagePath: string) {
    super()
  }
  protected setup (): void {
    const sprite = PIXI.Sprite.from(this.imagePath)
    sprite.anchor.set(0.5, 0.5)
    this.actor.addChild(sprite)
  }
}
