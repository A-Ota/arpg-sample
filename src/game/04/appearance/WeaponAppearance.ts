import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { AppearanceBase } from "./ApppearanceBase"

// 1 コマを表示するフレーム数
const FRAME_INTERVAL = 1

// スプライトシートのコマを先頭から 1 回だけ再生し、終わったら Actor を消す
export class WeaponAppearance extends AppearanceBase {
  private actor!: Actor
  private sprite!: PIXI.Sprite
  private textures: PIXI.Texture[] = []
  constructor (private jsonPath: string) {
    super()
  }
  // スプライトシートは Game.ts の RESOURCE_URLS で事前に PIXI.Assets.load しておくこと
  setup (actor: Actor): void {
    const sheet = PIXI.Assets.get<PIXI.Spritesheet>(this.jsonPath)
    if (sheet == null) {
      throw new Error(`Spritesheet not loaded: ${this.jsonPath} (RESOURCE_URLS に追加してください)`)
    }
    this.actor = actor
    // コマ名（idx_000, idx_001, ...）の順に並べる
    this.textures = Object.keys(sheet.textures).sort().map(name => sheet.textures[name])
    this.sprite = new PIXI.Sprite(this.textures[0])
    this.sprite.anchor.set(0.5, 0.5)
    actor.addChild(this.sprite)
  }
  *generateUpdate (): Generator {
    for (const texture of this.textures) {
      this.sprite.texture = texture
      for (let i = 0; i < FRAME_INTERVAL; ++i) {
        yield
      }
    }
    this.actor.game.removeActor(this.actor)
  }
}
