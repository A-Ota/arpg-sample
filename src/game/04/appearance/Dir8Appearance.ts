import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { AppearanceBase } from "./ApppearanceBase"

export class Dir8Appearance extends AppearanceBase {
  constructor (private jsonPath: string) {
    super()
  }
  async setup (actor: Actor): Promise<void> {
    const sheet = await PIXI.Assets.load<PIXI.Spritesheet>('/arpg-sample/images/game/03/actor/alre.json')
    const sprite = PIXI.Sprite.from(sheet.textures['character-2-1'])
    sprite.anchor.set(0.5, 0.5)
    actor.addChild(sprite)
  }
}

/*
import * as PIXI from 'pixi.js'
import { Character } from '@/game/03/Character'

// 何フレームごとに歩行アニメのコマを進めるか
const ANIMATION_INTERVAL = 30
// 歩行アニメのコマの並び（スプライトシートのコマ番号）
const ANIMATION_STEPS = [0, 1, 2, 1]

// キャラクターの見た目。毎フレーム update() で Character の状態を描画に反映する
export class CharacterAppearance {
  // 体（スプライトシートの character-{方向}-{コマ} を使う）
  public readonly body: PIXI.Sprite
  public readonly shadow: PIXI.Sprite
  // 当たり判定の表示
  public readonly debug: PIXI.Container
  private animationFrame = 0
  private animationIndex = 0

  constructor(private readonly character: Character, private readonly sheet: PIXI.Spritesheet, shadowTexture: PIXI.Texture) {
    this.body = new PIXI.Sprite(this.currentTexture())
    this.body.anchor.set(0.5, 1)

    this.shadow = new PIXI.Sprite(shadowTexture)
    this.shadow.alpha = 0.5
    this.shadow.anchor.set(0.5, 0.5)
    // 影は常にキャラや壁より奥に描く
    this.shadow.zIndex = 1

    const half = character.hitSize / 2
    const circle = new PIXI.Graphics()
      .circle(0, 0, character.hitRadius - 1)
      .stroke({ width: 2, color: 0xFF5555, alpha: 1 })
    const rect = new PIXI.Graphics()
      .rect(-half, -half, character.hitSize, character.hitSize)
      .stroke({ width: 2, color: 0x5555FF, alpha: 1 })
    this.debug = new PIXI.Container()
    this.debug.alpha = 0.7
    this.debug.addChild(circle, rect)

    this.update()
  }

  public update() {
    const { x, y } = this.character
    this.body.position.set(x, y + 8)
    // 足元が下にあるものほど手前に描く
    this.body.zIndex = this.body.y
    this.shadow.position.set(x, y)
    this.debug.position.set(x, y)

    if (++this.animationFrame > ANIMATION_INTERVAL) {
      this.animationFrame = 0
      this.animationIndex = (this.animationIndex + 1) % ANIMATION_STEPS.length
    }
    this.body.texture = this.currentTexture()
  }

  private currentTexture(): PIXI.Texture {
    return this.sheet.textures[`character-${this.character.currentDirection}-${ANIMATION_STEPS[this.animationIndex]}`]
  }
}
*/