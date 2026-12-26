import * as PIXI from "pixi.js"
import { AppearanceBase } from "./ApppearanceBase"

const DEFAULT_STYLE: Partial<PIXI.TextStyleOptions> = {
  fontSize: 24,
  fontWeight: 'bold',
  fill: 0xFFFFFF,
  stroke: { color: 0x000000, width: 4 }
}

// 文字を中央揃えで表示するだけの見た目
export class TextAppearance extends AppearanceBase {
  // 文字には当たり判定がないので、デバッグ中も文字の上に枠や中心点を描かない
  protected readonly showHitDebug = false

  constructor (private text: string, private style: Partial<PIXI.TextStyleOptions> = DEFAULT_STYLE) {
    super()
  }
  protected setup (): void {
    const text = new PIXI.Text({
      text: this.text,
      style: this.style,
      // 画面全体を 2 倍に拡大して表示するので、その分だけ解像度を上げてぼやけないようにする
      resolution: window.devicePixelRatio * 2
    })
    text.anchor.set(0.5, 0.5)
    this.actor.addChild(text)
  }
}
