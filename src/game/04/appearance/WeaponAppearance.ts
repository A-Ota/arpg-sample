import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { AppearanceBase } from "./ApppearanceBase"
import { Dir8State } from "../Util"

// 1 コマを表示するフレーム数
const FRAME_INTERVAL = 1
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
    // 当たり判定の表示（赤：他キャラとの判定に使う円、青：壁との判定に使う正方形、緑：中心点）
    const half = actor.hitSize / 2
    const debug = new PIXI.Graphics()
    if (actor.hitRadius != null) {
      debug.circle(0, 0, actor.hitRadius - 1).stroke({ width: 2, color: 0xFF5555, alpha: 1 })
    }
    debug.rect(-half, -half, actor.hitSize, actor.hitSize).stroke({ width: 2, color: 0x5555FF, alpha: 1 })
    debug.circle(0, 0, 2).fill({ color: 0x55FF55, alpha: 1 })
    debug.alpha = 0.7
    actor.addChild(this.sprite, debug)
  }
  *generateUpdate (): Generator {
    for (const texture of this.textures) {
      this.sprite.texture = texture
      // 振っている途中で向きを変えても追従する
      const direction = this.dir8State.direction
      this.sprite.rotation = DIRECTION_DEGREES[direction] * Math.PI / 180
      for (let i = 0; i < FRAME_INTERVAL; ++i) {
        yield
      }
    }
    this.actor.game.removeActor(this.actor)
  }
}
