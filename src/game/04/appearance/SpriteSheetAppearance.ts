import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"

// スプライトシートの全コマを JSON の並び順にループ再生するだけの見た目
export class SpriteSheetAppearance extends AppearanceBase {
  // ヒットマークはヒットストップ中に再生する
  public readonly updateDuringHitstop = true
  private sprite!: PIXI.Sprite
  private textures!: PIXI.Texture[]
  // animationInterval: 何フレームごとにコマを進めるか
  constructor (private jsonPath: string, private animationInterval: number = 1) {
    super()
  }
  // スプライトシートは stage/Stage.ts の RESOURCE_URLS で事前に PIXI.Assets.load しておくこと
  protected setup (): void {
    const sheet = PIXI.Assets.get<PIXI.Spritesheet>(this.jsonPath)
    if (sheet == null) {
      throw new Error(`Spritesheet not loaded: ${this.jsonPath} (RESOURCE_URLS に追加してください)`)
    }
    this.textures = Object.values(sheet.textures)
    this.sprite = new PIXI.Sprite(this.textures[0])
    this.sprite.anchor.set(0.5, 0.5)
    this.actor.addChild(this.sprite)
  }
  protected *generateUpdate (): Generator {
    let frame = 0
    let index = 0
    while (true) {
      if (++frame >= this.animationInterval) {
        frame = 0
        index = (index + 1) % this.textures.length
        this.sprite.texture = this.textures[index]
      }
      yield
    }
  }
}
