import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"
import { directionRotation, Dir8State } from "../Util"
import { wait } from "../routine/Util"

// 1 コマを表示するフレーム数
const FRAME_INTERVAL = 2

// スプライトシートのコマを先頭から 1 回だけ再生する。mirrored なら左右反転して逆向きに振る
export class WeaponAppearance extends AppearanceBase {
  protected readonly anchorY: number = 0.8
  protected readonly frameInterval: number = FRAME_INTERVAL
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
    this.sprite.anchor.set(0.5, this.anchorY)
    this.sprite.scale.x = this.mirrored ? -1 : 1
    this.actor.addChild(this.sprite)
  }
  protected *generateUpdate (): Generator {
    for (let i = 0; i < this.textures.length; i += this.frameInterval) {
      this.sprite.texture = this.textures[i]
      // 振っている途中で向きを変えても追従する。
      // Actor ごと回転させるので、hitCircles のオフセットと判定の表示も向きに合わせて回る
      const direction = this.dir8State.direction
      this.actor.rotation = directionRotation(direction)
      yield* wait(this.frameInterval)
    }
  }
}

// 杖は 96×96 の絵の (48, 54) を手元に合わせ、16 コマを 1 フレームずつ再生する
export class RodAppearance extends WeaponAppearance {
  static readonly URL = '/arpg-sample/images/game/04/attack/rod.json'
  protected readonly anchorY = 54 / 96
  protected readonly frameInterval = 1
  protected readonly showHitDebug = false

  constructor (state: Dir8State) {
    super(RodAppearance.URL, state)
  }
}
