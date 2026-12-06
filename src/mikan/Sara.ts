import * as PIXI from 'pixi.js'
import { OutlineFilter } from './filter/OutlineFilter'
import Mikan, { LAYER_Z_INDEX_SARA } from './Mikan'

export default class Sara extends PIXI.Sprite {
  public mikan: Mikan | null = null
  constructor (layer: PIXI.RenderLayer) {
    super(PIXI.Texture.from('/arpg-sample/images/mikan/sara.png'))
    this.anchor.set(0.5, 0.5)
    // 皿は直接の子として追加されるので、removeChild で RenderLayer からも自動的に外れる
    this.zIndex = LAYER_Z_INDEX_SARA
    layer.attach(this)
  }
  set showOutline(value: boolean) {
    if (value) {
      this.filters = [new OutlineFilter(4, 0xF15A22, 1)]
    } else {
      this.filters = []
    }
  }
  get showOutline() {
    return this.filters != null && this.filters.length > 0
  }
}

