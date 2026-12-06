import * as PIXI from 'pixi.js'

export interface CreatePixiAppOptions extends Partial<PIXI.ApplicationOptions> {
  /** テクスチャ既定の拡大縮小方式。ドット絵向けに既定は 'nearest' */
  scaleMode?: PIXI.SCALE_MODE;
}

/**
 * PixiJS v8 の Application を作成・初期化し、canvas を parent に追加する。
 *
 * - resolution は devicePixelRatio、autoDensity は true
 * - レンダラーは WebGL を優先する
 * - TextureSource の既定 scaleMode を設定する（テクスチャ読み込み前に呼ぶこと）
 *
 * options で上記の既定値を上書きできる。
 */
export async function createPixiApp(parent: HTMLElement, options: CreatePixiAppOptions = {}): Promise<PIXI.Application> {
  const { scaleMode = 'nearest', ...appOptions } = options
  PIXI.TextureSource.defaultOptions.scaleMode = scaleMode

  const app = new PIXI.Application()
  await app.init({
    resolution: window.devicePixelRatio,
    autoDensity: true,
    preference: 'webgl',
    ...appOptions
  })
  parent.appendChild(app.canvas)
  return app
}
