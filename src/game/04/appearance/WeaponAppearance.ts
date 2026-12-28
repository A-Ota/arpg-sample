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
      this.actor.rotation = DIRECTION_DEGREES[direction] * Math.PI / 180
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

// 長剣の必殺技。各コマから剣を除いて切り出した斬撃波を、次のコマに進むたびに残す。
// 最後は剣先が右を向く idx_011 と、それまでの波を武器が消えるまで表示する
export class LongSwordSpecialAppearance extends AppearanceBase {
  static readonly URL = '/arpg-sample/images/game/04/attack/long-sword-sp.json'
  private blade!: PIXI.Sprite
  private trail!: PIXI.Sprite[]
  private textures!: PIXI.Spritesheet['textures']

  constructor (private dir8State: Dir8State) {
    super()
  }
  protected setup (): void {
    this.textures = PIXI.Assets.get<PIXI.Spritesheet>(LongSwordSpecialAppearance.URL).textures
    this.actor.rotation = DIRECTION_DEGREES[this.dir8State.direction] * Math.PI / 180
    const addSprite = (name: string): PIXI.Sprite => {
      const sprite = new PIXI.Sprite(this.textures[name])
      // 斬撃波の中央（素材の x = 50）を進行方向に合わせる
      sprite.anchor.set(50 / 96, 0.8)
      sprite.scale.set(1.06)
      this.actor.addChild(sprite)
      return sprite
    }
    this.blade = addSprite('idx_000')
    this.trail = ['wave-start', 'wave-left', 'wave-center', 'wave-right'].map(addSprite)
    this.trail.forEach(sprite => { sprite.visible = false })
  }
  protected *generateUpdate (): Generator {
    for (const name of ['idx_000', 'idx_002', 'idx_004']) {
      this.blade.texture = this.textures[name]
      yield* wait(FRAME_INTERVAL)
    }
    // 7・9・11・13 フレーム目に、直前のコマの波を左から順に足す
    for (const [i, name] of ['idx_006', 'idx_008', 'idx_010', 'idx_011'].entries()) {
      this.trail[i].visible = true
      this.blade.texture = this.textures[name]
      yield* wait(FRAME_INTERVAL)
    }
  }
}
