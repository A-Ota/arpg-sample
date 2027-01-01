import * as PIXI from "pixi.js"

// 必殺技の発動中に白と通常色を切り替える間隔（フレーム）
const CHARGE_BLINK_INTERVAL = 5
// 輪の初期半径と、足元から体の中心までの高さ（ピクセル）
const RADIUS = 54
const CENTER_HEIGHT = 8
const GOLD = 0xFFB624

// 被弾・必殺技・バーンアウトの演出。影と当たり判定の表示に影響しないように、体の絵だけを光らせる
export class CharacterEffect extends PIXI.Graphics {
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

  drawFlash (color: number): void {
    this.flash.frame.copyFrom(this.body.texture.frame)
    this.flash.updateUvs()
    this.texture(this.flash, color, -this.flash.width / 2, this.body.y - this.y - this.flash.height)
  }

  // 頭上で空の電池が上下し、両肩から小さな煙が上がる
  drawBurnout (frame: number): void {
    for (let i = 0; i < 4; i++) {
      const age = (frame + i * 12) % 48
      const side = i % 2 ? 1 : -1
      const x = side * Math.round(10 + age / 12 + 2 * Math.sin(age / 6))
      const y = 2 - Math.floor(age / 2)
      const alpha = 1 - age / 48
      this.rect(x - 2, y - 1, 5, 4).fill({ color: 0x473553, alpha })
      this.rect(x - 1, y - 2, 3, 3).fill({ color: 0xC2B0C6, alpha })
    }
    const y = -27 + Math.round(Math.sin(frame * Math.PI / 30))
    this.rect(-8, y, 15, 9).rect(7, y + 2, 2, 5).fill(0x211531)
    this.rect(-7, y + 1, 13, 7).rect(6, y + 3, 2, 3).fill(0xFFB461)
    this.rect(-6, y + 2, 11, 5).fill(0x491C34)
    this.rect(-5, y + 3, 2, 3).fill(frame % 60 < 30 ? 0xFF523E : 0xFFBA63)
  }

  drawCharge (frame: number, duration: number): void {
    if (Math.floor(frame / CHARGE_BLINK_INTERVAL) % 2 === 0) {
      this.drawFlash(0xFFFFFF)
    }
    // 先の輪が収束したところから中心を光らせ、最後のフレームで後の輪も収束させる
    const travel = duration - 1
    this.drawRing(frame / travel)
    if (frame >= travel) {
      const size = 4 + 10 * (frame - travel)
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
