import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"
import { Dir8State } from "../Util"
import { wait } from "../routine/Util"

// 1 コマを表示するフレーム数
const FRAME_INTERVAL = 2
// 素材は上向き（8）に振る絵なので、向きごとに上向きからの回転角（度）を与える
const DIRECTION_DEGREES: { [direction: number]: number } = {
  8: 0, 9: 45, 6: 90, 3: 135, 2: 180, 1: 225, 4: 270, 7: 315
}

// スプライトシートのコマを先頭から 1 回だけ再生する。mirrored なら左右反転して逆向きに振る
export class WeaponAppearance extends AppearanceBase {
  private sprite!: PIXI.Sprite
  private textures: PIXI.Texture[] = []
  constructor (private jsonPath: string, private dir8State: Dir8State, private mirrored = false) {
    super()
  }
  // スプライトシートは stage/Stage.ts の RESOURCE_URLS で事前に PIXI.Assets.load しておくこと
  protected setup (): void {
    const sheet = PIXI.Assets.get<PIXI.Spritesheet>(this.jsonPath)
    if (sheet == null) {
      throw new Error(`Spritesheet not loaded: ${this.jsonPath} (RESOURCE_URLS に追加してください)`)
    }
    // コマ名（idx_000, idx_001, ...）の順に並べる
    this.textures = Object.keys(sheet.textures).sort().map(name => sheet.textures[name])
    this.sprite = new PIXI.Sprite(this.textures[0])
    this.sprite.anchor.set(0.5, 0.8)
    this.sprite.scale.x = this.mirrored ? -1 : 1
    this.actor.addChild(this.sprite)
  }
  protected *generateUpdate (): Generator {
    for (let i = 0; i < this.textures.length; i += 2) {
      if (i >= this.textures.length) {
        break
      }
      this.sprite.texture = this.textures[i]
      // 振っている途中で向きを変えても追従する。
      // Actor ごと回転させるので、hitCircles のオフセットと判定の表示も向きに合わせて回る
      const direction = this.dir8State.direction
      this.actor.rotation = DIRECTION_DEGREES[direction] * Math.PI / 180
      yield* wait(FRAME_INTERVAL)
    }
  }
}
