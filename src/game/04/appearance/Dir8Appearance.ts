import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { AppearanceBase } from "./ApppearanceBase"
import { Dir8State } from "../Util"
import { MAP_TEXTURE_URL } from "../field/Field"

// 何フレームごとに歩行アニメのコマを進めるか
const ANIMATION_INTERVAL = 8
// 歩行アニメのコマの並び（スプライトシートのコマ番号）
const ANIMATION_STEPS = [0, 1, 2, 1]

// 8 方向のキャラクターの見た目。スプライトシートの character-{方向}-{コマ} を使う
export class Dir8Appearance extends AppearanceBase {
  private body!: PIXI.Sprite
  private sheet!: PIXI.Spritesheet
  private animationFrame = 0
  private animationIndex = 0
  constructor (private jsonPath: string, private state: Dir8State) {
    super()
  }
  // Actor のコンストラクタは setup の完了を待たないので、同期的に初期化する。
  // スプライトシートは Game.ts の RESOURCE_URLS で事前に PIXI.Assets.load しておくこと
  setup (actor: Actor): void {
    const sheet = PIXI.Assets.get<PIXI.Spritesheet>(this.jsonPath)
    if (sheet == null) {
      throw new Error(`Spritesheet not loaded: ${this.jsonPath} (RESOURCE_URLS に追加してください)`)
    }
    this.sheet = sheet

    // 影（足元＝Actor の位置に置く）。Actor や壁より奥に描くため、描画順だけ Game の影レイヤーに任せる
    const mapTexture = PIXI.Assets.get<PIXI.Texture>(MAP_TEXTURE_URL)
    const shadow = new PIXI.Sprite(new PIXI.Texture({ source: mapTexture.source, frame: new PIXI.Rectangle(0, 224, 32, 32) }))
    shadow.alpha = 0.5
    shadow.anchor.set(0.5, 0.5)
    actor.game.field.shadowLayer.attach(shadow)

    // 体
    this.body = new PIXI.Sprite(this.currentTexture())
    this.body.anchor.set(0.5, 1)
    this.body.y = 8

    // 当たり判定の表示（赤：他キャラとの判定に使う円、青：壁との判定に使う正方形、緑：中心点）
    const half = actor.hitSize / 2
    const debug = new PIXI.Graphics()
    if (actor.hitRadius != null) {
      debug.circle(0, 0, actor.hitRadius - 1).stroke({ width: 2, color: 0xFF5555, alpha: 1 })
    }
    debug.rect(-half, -half, actor.hitSize, actor.hitSize).stroke({ width: 2, color: 0x5555FF, alpha: 1 })
    debug.circle(0, 0, 2).fill({ color: 0x55FF55, alpha: 1 })
    debug.alpha = 0.7
    actor.addChild(shadow, this.body, debug)
  }
  *generateUpdate (): Generator {
    while (true) {
      if (++this.animationFrame >= ANIMATION_INTERVAL) {
        this.animationFrame = 0
        this.animationIndex = (this.animationIndex + 1) % ANIMATION_STEPS.length
      }
      this.body.texture = this.currentTexture()
      yield
    }
  }
  private currentTexture (): PIXI.Texture {
    return this.sheet.textures[`character-${this.state.direction}-${ANIMATION_STEPS[this.animationIndex]}`]
  }
}
