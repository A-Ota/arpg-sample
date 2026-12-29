import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"

// どのコマを表示するか。ルーチンと共有し、ルーチン側が書き換える
export type FrameState = { frame: string }

// スプライトシートのコマのうち、frameState.frame で指定されたコマを表示する見た目。
// コマ送りをルーチンの状態に合わせたいもの（トゲの出入りなど）に使う
export class FrameSelectAppearance extends AppearanceBase {
  private sprite!: PIXI.Sprite
  private sheet!: PIXI.Spritesheet
  constructor (private jsonPath: string, private frameState: FrameState, private anchorY = 0.5, private mirrored = false) {
    super()
  }
  // スプライトシートは StageMaster の resourceUrls() で事前に PIXI.Assets.load しておくこと
  protected setup (): void {
    this.sheet = PIXI.Assets.get<PIXI.Spritesheet>(this.jsonPath)
    this.sprite = new PIXI.Sprite(this.sheet.textures[this.frameState.frame])
    this.sprite.anchor.set(0.5, this.anchorY)
    // 判定のデバッグ表示まで反転しないよう、画像だけを反転する
    if (this.mirrored) this.sprite.scale.x = -1
    this.actor.addChild(this.sprite)
  }
  // Actor.update ではルーチンの後に呼ばれるので、同じフレームでルーチンが選んだコマが表示される
  protected *generateUpdate (): Generator {
    while (true) {
      this.sprite.texture = this.sheet.textures[this.frameState.frame]
      yield
    }
  }
}
