import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { AppearanceBase } from "./ApppearanceBase"
import { calcMoveXY, Dir8State } from "../Util"

// 1 コマを表示するフレーム数
const FRAME_INTERVAL = 1
// 武器をプレイヤーの中心から向いている方向へずらす距離（ピクセル）
const FORWARD_OFFSET = 8
// 素材は上向き（8）に振る絵なので、向きごとに上向きからの回転角（度）を与える
const DIRECTION_DEGREES: { [direction: number]: number } = {
  8: 0, 9: 45, 6: 90, 3: 135, 2: 180, 1: 225, 4: 270, 7: 315
}

// スプライトシートのコマを先頭から 1 回だけ再生し、終わったら Actor を消す
export class WeaponAppearance extends AppearanceBase {
  private actor!: Actor
  private sprite!: PIXI.Sprite
  private textures: PIXI.Texture[] = []
  constructor (private jsonPath: string, private dir8State: Dir8State) {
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
    this.sprite.anchor.set(0.5, 0.8)
    actor.addChild(this.sprite)
  }
  *generateUpdate (): Generator {
    for (const texture of this.textures) {
      this.sprite.texture = texture
      // 振っている途中で向きを変えても追従する
      const direction = this.dir8State.direction
      const [x, y] = calcMoveXY(direction, FORWARD_OFFSET)
      this.sprite.position.set(x, y)
      this.sprite.rotation = DIRECTION_DEGREES[direction] * Math.PI / 180
      for (let i = 0; i < FRAME_INTERVAL; ++i) {
        yield
      }
    }
    this.actor.game.removeActor(this.actor)
  }
}
