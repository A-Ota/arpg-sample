import * as PIXI from 'pixi.js'

// stages/016 の Overlay.ts をもとにした、シーン切り替え時の幕。
// 背景画像は 016 のものを使う
const BG_IMAGE_PATH = '/arpg-sample/images/stages/016/transition_bg.png'
// パタパタで 1 枚ずつ裏返すマスの大きさ
const CELL_WIDTH = 320
const CELL_HEIGHT = 240

// 読み込んだテクスチャは Assets のキャッシュに入り、Transition の Texture.from で取り出せる
export const preloadAsync = async (): Promise<void> => {
  await PIXI.Assets.load<PIXI.Texture>(BG_IMAGE_PATH)
}

// スクロールする背景
class ScrollingTilingSprite extends PIXI.TilingSprite {
  private offset = 0
  constructor (texture: PIXI.Texture, width: number, height: number) {
    super({ texture, width: width + texture.width, height: height + texture.height })
  }

  update (delta: number) {
    this.offset = (this.offset + 0.5 * delta) % this.texture.width
    this.x = -this.offset
    this.y = this.offset - this.texture.height
  }
}

// マスクの形を決めるもの。progress は 0（幕が開いている）〜 1（幕が閉じている）
interface MaskShape {
  // progress の幕を graphics に描く。白い部分に幕（背景画像）が見える
  draw (graphics: PIXI.Graphics, w: number, h: number, progress: number): void
}

// スポットライト：中央の円が縮んで閉じ、広がって開く
const spotlight: MaskShape = {
  draw (graphics, w, h, progress) {
    graphics.rect(0, 0, w, h).fill(0xFFFFFF)
    graphics.circle(w / 2, h / 2, w * 2 * (1 - progress)).fill(0x000000)
  }
}

// パタパタ：右上のマスから斜めに 1 枚ずつ裏返る
const pataPata: MaskShape = {
  draw (graphics, w, h, progress) {
    const columns = Math.ceil(w / CELL_WIDTH)
    const rows = Math.ceil(h / CELL_HEIGHT)
    // 右上を 0 として、斜めの列ごとに順番を振る
    const steps = columns + rows - 1
    const filled = progress * steps
    graphics.rect(0, 0, w, h).fill(0x000000)
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        if (row + (columns - 1 - column) < filled) {
          graphics.rect(column * CELL_WIDTH, row * CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT)
        }
      }
    }
    graphics.fill(0xFFFFFF)
  }
}

const SHAPES = [spotlight, pataPata]
// 1 フレーム（deltaTime 1）あたりに進める progress
const SPEED = 0.025

type TransitionState = 'opened' | 'closing' | 'closed' | 'opening'

// 幕。close() で閉じ、閉じ終わると Promise が解決する。open() で開く
export class Transition extends PIXI.Container {
  private state: TransitionState = 'opened'
  private progress = 0
  private shape: MaskShape = spotlight
  private onClosed: () => void = () => {}
  private background: ScrollingTilingSprite
  private graphics = new PIXI.Graphics()
  private maskSprite: PIXI.Sprite

  constructor (private renderer: PIXI.Renderer, private w: number, private h: number) {
    super()
    this.background = new ScrollingTilingSprite(PIXI.Texture.from(BG_IMAGE_PATH), w, h)
    this.addChild(this.background)
    this.maskSprite = new PIXI.Sprite(PIXI.RenderTexture.create({ width: w, height: h }))
    this.mask = this.maskSprite
    this.visible = false
  }

  close (): Promise<void> {
    this.shape = SHAPES[Math.floor(Math.random() * SHAPES.length)]
    this.state = 'closing'
    this.visible = true
    return new Promise(resolve => {
      this.onClosed = resolve
    })
  }

  open (): void {
    this.state = 'opening'
  }

  update (delta: number): void {
    if (this.state === 'closing') {
      this.progress = Math.min(1, this.progress + SPEED * delta)
      if (this.progress === 1) {
        this.state = 'closed'
        this.onClosed()
      }
    } else if (this.state === 'opening') {
      this.progress = Math.max(0, this.progress - SPEED * delta)
      if (this.progress === 0) {
        this.state = 'opened'
        this.visible = false
      }
    }
    if (!this.visible) {
      return
    }
    this.background.update(delta)
    this.graphics.clear()
    this.shape.draw(this.graphics, this.w, this.h, this.progress)
    this.renderer.render({ container: this.graphics, target: this.maskSprite.texture, clear: true })
  }

  destroy (options?: PIXI.DestroyOptions): void {
    this.graphics.destroy()
    this.maskSprite.destroy(true)
    super.destroy(options)
  }
}
