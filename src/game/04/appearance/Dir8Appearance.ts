import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"
import { Dir8State } from "../Util"
import { getStage } from "../stage/Stage"
import { CharacterEffect } from "./CharacterEffect"

// 何フレームごとに歩行アニメのコマを進めるか
const ANIMATION_INTERVAL = 16
// 歩行アニメのコマ数ごとのコマの並び（スプライトシートのコマ番号）
const ANIMATION_STEPS = {
  2: [0, 1],
  3: [0, 1, 2, 1]
}
export type AnimeStepCount = keyof typeof ANIMATION_STEPS
// 影の画像（この画像の一部を切り出して使う）。stage/Stage.ts の RESOURCE_URLS で事前に読み込む
export const SHADOW_TEXTURE_URL = '/arpg-sample/images/stages/007/all.png'

// 8 方向のキャラクターの見た目。スプライトシートの character-{方向}-{コマ} を使う
export class Dir8Appearance extends AppearanceBase {
  private body!: PIXI.Sprite
  private effect?: CharacterEffect
  private sheet!: PIXI.Spritesheet
  private animationFrame = 0
  private animationIndex = 0
  private steps: number[]
  // frameCount: スプライトシートの歩行アニメのコマ数（character-{方向}-0 〜 frameCount - 1）
  constructor (private jsonPath: string, private state: Dir8State, stepCount: AnimeStepCount = 3) {
    super()
    this.steps = ANIMATION_STEPS[stepCount]
  }
  // スプライトシートは stage/Stage.ts の RESOURCE_URLS で事前に PIXI.Assets.load しておくこと
  protected setup (): void {
    const sheet = PIXI.Assets.get<PIXI.Spritesheet>(this.jsonPath)
    if (sheet == null) {
      throw new Error(`Spritesheet not loaded: ${this.jsonPath} (RESOURCE_URLS に追加してください)`)
    }
    this.sheet = sheet

    // 影（足元＝Actor の位置に置く）。Actor や壁より奥に描くため、描画順だけ Stage の影レイヤーに任せる
    const shadowTexture = PIXI.Assets.get<PIXI.Texture>(SHADOW_TEXTURE_URL)
    const shadow = new PIXI.Sprite(new PIXI.Texture({ source: shadowTexture.source, frame: new PIXI.Rectangle(0, 224, 32, 32) }))
    shadow.alpha = 0.5
    shadow.anchor.set(0.5, 0.5)
    shadow.scale.set(0.7)
    shadow.position.set(0, 2)
    getStage().field.shadowLayer.attach(shadow)

    // 体
    this.body = new PIXI.Sprite(this.currentTexture())
    this.body.anchor.set(0.5, 1)
    this.body.y = 8
    this.actor.addChild(shadow, this.body)
  }
  // 歩行アニメは通常のヒットストップと同じく止め、発動演出だけ残りフレーム数に合わせて進める
  update (): void {
    super.update()
    const duration = this.state.specialChargeFrames
    if (duration) {
      // 歩行アニメが停止中でも、キャンセルで変えた向きを発動演出の最初から反映する
      this.body.texture = this.currentTexture()
      this.prepareEffect().drawCharge(duration - getStage().hitStopFrame, duration)
    } else if (this.actor.flashColor != null) {
      this.prepareEffect().drawFlash(this.actor.flashColor)
    } else if (this.effect) {
      this.effect.visible = false
    }
  }
  // 体のすぐ手前に重ね、デバッグ用の当たり判定は隠さない
  private prepareEffect (): CharacterEffect {
    this.effect ??= this.actor.addChildAt(new CharacterEffect(this.body), this.actor.getChildIndex(this.body) + 1)
    this.effect.visible = true
    this.effect.clear()
    return this.effect
  }
  protected *generateUpdate (): Generator {
    while (true) {
      if (!this.actor.pauseAnimation) {
        if (++this.animationFrame >= ANIMATION_INTERVAL) {
          this.animationFrame = 0
          this.animationIndex = (this.animationIndex + 1) % this.steps.length
        }
      }
      this.body.texture = this.currentTexture()
      this.body.y = 8 - (this.state.jumpHeight ?? 0)
      yield
    }
  }
  private currentTexture (): PIXI.Texture {
    // 攻撃時はあれば攻撃用のテクスチャを使う
    if (this.state.attacking) {
      if (this.sheet.textures[`character-${this.state.direction}-atk`]) {
        return this.sheet.textures[`character-${this.state.direction}-atk`]
      }
    }
    return this.sheet.textures[`character-${this.state.direction}-${this.steps[this.animationIndex]}`]
  }
}
