import * as PIXI from "pixi.js"

// 白と通常色を切り替える間隔、2 本目の輪を出すまでの遅れ（フレーム）
const BLINK_INTERVAL = 3
const RING_DELAY = 4
// 輪の初期半径と、足元から体の中心までの高さ（ピクセル）
const RADIUS = 54
const CENTER_HEIGHT = 8
const GOLD = 0xFFB624

// 必殺技の発動演出。影と当たり判定の表示に影響しないように、体の絵だけを白くする
export class SpecialCharge extends PIXI.Graphics {
  private readonly flash: PIXI.Texture

  constructor (private body: PIXI.Sprite) {
    super()
    this.y = -CENTER_HEIGHT
    // フィルターを挟むと手前のタイルマップが消えるため、白いシルエットのシートを一度だけ作って重ねる
    const { source, frame } = body.texture
    const white = new PIXI.CanvasSource({ width: source.width, height: source.height })
    const ctx = white.context2D
    ctx.drawImage(source.resource, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, source.width, source.height)
    this.flash = new PIXI.Texture({ source: white, frame })
  }

  showFrame (frame: number, duration: number): void {
    this.visible = true
    this.clear()
    if (Math.floor(frame / BLINK_INTERVAL) % 2 === 0) {
      this.flash.frame.copyFrom(this.body.texture.frame)
      this.flash.updateUvs()
      this.texture(this.flash, 0xFFFFFF, -this.flash.width / 2, this.body.y - this.y - this.flash.height)
    }
    // 先の輪が収束したところから中心を光らせ、最後のフレームで後の輪も収束させる
    const travel = duration - 1 - RING_DELAY
    this.drawRing(frame / travel)
    this.drawRing((frame - RING_DELAY) / travel)
    if (frame >= travel) {
      const size = 4 + 10 * (frame - travel) / RING_DELAY
      this.star(0, 0, 4, size + 3, 4).fill({ color: GOLD, alpha: 0.8 })
      this.star(0, 0, 4, size, 3).fill(0xFFFFFF)
    }
  }

  private drawRing (progress: number): void {
    if (progress < 0 || progress >= 1) return
    const radius = RADIUS * (1 - progress * progress)
    this.circle(0, 0, radius).stroke({ color: GOLD, width: 7, alpha: 0.22 })
    this.circle(0, 0, radius).stroke({ color: GOLD, width: 3, alpha: 0.85 })
    this.circle(0, 0, radius).stroke({ color: 0xFFFFEC, width: 1.5 })
    // 輪に沿って回りながら吸い込まれる光
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3 + progress * Math.PI / 2
      const x = Math.cos(angle) * radius
      const y = Math.sin(angle) * radius
      this.star(x, y, 4, i % 2 === 0 ? 5 : 3, 1.3).fill(0xFFFFFF)
    }
  }

  destroy (options?: PIXI.DestroyOptions): void {
    this.flash.destroy(true)
    super.destroy(options)
  }
}
