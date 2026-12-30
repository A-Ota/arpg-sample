import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"
import { Dir8State } from "../Util"
import { getStage } from "../stage/Stage"
import { CharacterEffect } from "./CharacterEffect"

// スプライトシートのコマ番号と、次のコマに進むまでのフレーム数
const ANIMATIONS = {
  walk: { steps: [0, 1, 2, 1], interval: 16 },
  hop: { steps: [0, 1], interval: 16 },
  flap: { steps: [0, 1, 2, 1], interval: 6 }
}
const DASH_INTERVAL = 4 // 走行中は歩行と同じコマを 4 フレームごとに進める
// 影の画像（この画像の一部を切り出して使う）。stage/Stage.ts の RESOURCE_URLS で事前に読み込む
export const SHADOW_TEXTURE_URL = '/arpg-sample/images/stages/007/all.png'

// 8 方向のキャラクターの見た目。スプライトシートの character-{方向}-{コマ} を使う
export class Dir8Appearance extends AppearanceBase {
  private body!: PIXI.Sprite
  private effect?: CharacterEffect
  private sheet!: PIXI.Spritesheet
  private animationFrame = 0
  private animationIndex = 0
  private readonly animation: { steps: number[]; interval: number }
  constructor (private jsonPath: string, private state: Dir8State, animation: keyof typeof ANIMATIONS = 'walk') {
    super()
    this.animation = ANIMATIONS[animation]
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
  // 移動アニメはヒットストップで止め、発動演出だけ残りフレーム数に合わせて進める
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
      const ready = this.state.dash === 'ready'
      if (!this.actor.pauseAnimation && !ready) {
        const interval = this.state.dash === 'run' ? DASH_INTERVAL : this.animation.interval
        if (++this.animationFrame >= interval) {
          this.animationFrame = 0
          this.animationIndex = (this.animationIndex + 1) % this.animation.steps.length
        }
      }
      this.body.texture = this.currentTexture()
      // ダッシュの予備動作では足を止め、少し腰を落とす
      this.body.y = 8 + (ready ? 2 : 0) - (this.state.jumpHeight ?? 0)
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
    return this.sheet.textures[`character-${this.state.direction}-${this.animation.steps[this.animationIndex]}`]
  }
}
