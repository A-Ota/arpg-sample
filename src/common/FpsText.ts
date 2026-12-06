import * as PIXI from 'pixi.js'

const DEFAULT_STYLE: Partial<PIXI.TextStyleOptions> = {
  fontSize: 16,
  fill: '#FFF'
}

/**
 * FPS を表示するテキスト（pixi-fps の代替）。
 * 渡した ticker の FPS を一定間隔で表示する。destroy 時に ticker から外れる。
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
    this.ticker.add(this.onTick, this)
  }

  private onTick(ticker: PIXI.Ticker) {
    this.elapsedMS += ticker.elapsedMS
    if (this.elapsedMS >= this.intervalMS) {
      this.elapsedMS = 0
      this.refresh()
    }
  }

  private refresh() {
    this.text = `${Math.round(this.ticker.FPS)} fps`
  }

  public destroy(options?: PIXI.DestroyOptions) {
    this.ticker.remove(this.onTick, this)
    super.destroy(options)
  }
}
