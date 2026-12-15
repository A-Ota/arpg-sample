import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"

export class RotateAppearance extends AppearanceBase {
  private sprite!: PIXI.Sprite
  constructor (private imagePath: string, private rotateSpeed: number) {
    super()
  }
  protected setup (): void {
    this.sprite = PIXI.Sprite.from(this.imagePath)
    this.sprite.anchor.set(0.5, 0.5)
    this.actor.addChild(this.sprite)
  }
  protected *generateUpdate (): Generator {
    while (true) {
      const rad = this.rotateSpeed * Math.PI / 180
      this.sprite.rotation += rad
      yield
    }
  }
}
