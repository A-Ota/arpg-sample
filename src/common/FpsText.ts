import * as PIXI from 'pixi.js'

const DEFAULT_STYLE: Partial<PIXI.TextStyleOptions> = {
  fontSize: 16,
  fill: '#FFF'
}

/**
 * FPS を表示するテキスト（pixi-fps の代替）。
 * 渡した ticker の FPS を一定間隔で表示する。
 *
 * ticker には登録せず、描画ごとに呼ばれる onRender で更新する。
 * Application.destroy() は ticker を破棄してから stage を破棄するため、
 * destroy 時に ticker.remove() を呼ぶと破棄済みの ticker に触れて例外になる。
 */
export class FpsText extends PIXI.Text {
  private elapsedMS = 0

  constructor(
    private readonly ticker: PIXI.Ticker = PIXI.Ticker.shared,
    style: Partial<PIXI.TextStyleOptions> = DEFAULT_STYLE,
    private readonly intervalMS = 500
  ) {
    super({ text: '', style })
    this.refresh()
    this.onRender = () => this.onRendered()
  }

  private onRendered() {
    this.elapsedMS += this.ticker.elapsedMS
    if (this.elapsedMS >= this.intervalMS) {
      this.elapsedMS = 0
      this.refresh()
    }
  }

  private refresh() {
    this.text = `${Math.round(this.ticker.FPS)} fps`
  }
}
