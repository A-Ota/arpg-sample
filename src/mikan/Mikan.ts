import * as PIXI from 'pixi.js'
import { ease } from 'pixi-ease'
import { sound } from '@pixi/sound'

const SHOW_HIT_AREA = false
// RenderLayer 内の描画順（zIndex）。皿 → 影 → みかん本体（y 座標順）の順に重ねる
export const LAYER_Z_INDEX_SARA = -2
const LAYER_Z_INDEX_SHADOW = -1
const LAYER_Z_INDEX_DRAGGING = 10000
export default class Mikan extends PIXI.Container {
  private sprite!: PIXI.Sprite
  private shadow!: PIXI.Graphics
  private dragStartCursorPoint: PIXI.Point | null = null
  private dragStartPoint: PIXI.Point | null = null
  private touched = false
  constructor (
    private layer: PIXI.RenderLayer,
    public index: number,
    h: number,
    s: number,
    b: number,
    private movedCallback: (mikan: Mikan) => void,
    private droppedCallback: (mikan: Mikan) => void
  ) {
    super()
    this.sprite = PIXI.Sprite.from('/arpg-sample/images/mikan/mikan.png')
    this.sprite.anchor.set(0.5, 0.65)
    this.addChild(this.sprite)

    // 影
    this.shadow = new PIXI.Graphics()
    this.shadow.alpha = 0.5
    this.shadow.ellipse(0, 8, 74, 40).fill(0x000000)
    this.shadow.zIndex = LAYER_Z_INDEX_SHADOW
    this.addChild(this.shadow)

    // 本体と影は RenderLayer で描画順を決める（皿や他のみかんと並べ替える）
    this.layer.attach(this.sprite, this.shadow)

    // HSB設定
    const hFilter = new PIXI.ColorMatrixFilter()
    hFilter.hue(h, false)
    const sFilter = new PIXI.ColorMatrixFilter()
    sFilter.saturate(s, false)
    const bFilter = new PIXI.ColorMatrixFilter()
    bFilter.brightness(b, false)
    this.sprite.filters = [hFilter, sFilter, bFilter]
    this.updateZOrder()

    // タッチ判定
    this.setHitArea(false)

    this.eventMode = 'static'
    this
      .on('touchstart', this.onTouchStart)
      .on('mousedown', this.onTouchStart)
      .on('touchend', this.onTouchEnd)
      .on('mouseup', this.onTouchEnd)
      .on('touchcancel', this.onTouchEnd)
      .on('touchendoutside', this.onTouchEnd)
      .on('mouseout', this.onTouchEnd)

    // 落下
    this.startDropMotion()
  }

  // RenderLayer から本体と影を外す。みかんを画面から取り除くときに呼ぶ
  // （removeChild で自動的に外れるのは直接の子だけなので、孫の sprite / shadow は明示的に外す）
  detachFromLayer () {
    this.layer.detach(this.sprite, this.shadow)
  }

  startDropMotion () {
    this.sprite.y = -800
    const animation = ease.add(this.sprite, { y: 0 }, { wait: Math.random() * 100, duration: 400 })
    animation.once('complete', () => {
      console.log('dropped')
      sound.play('drop')
    })
  }

  setHitArea (isLarge: boolean) {
    const left = isLarge ? -80 * 3 : -80
    const top = isLarge ? -85 * 3 : -85
    const width = isLarge ? 160 * 3 : 160
    const height = isLarge ? 120 * 4 : 120
    this.hitArea = new PIXI.Rectangle(left, top, width, height)
    if (SHOW_HIT_AREA) {
      const hitArea = new PIXI.Graphics()
      hitArea.alpha = 0.5
      hitArea.rect(left, top, width, height).fill(0xFF0000)
      this.addChild(hitArea)
    }
  }

  onTouchStart (event: PIXI.FederatedPointerEvent) {
    // console.log('onTouchStart')
    this.touched = true
    this.setHitArea(true)
    ease.removeEase(this.sprite)
    this.dragStartPoint = new PIXI.Point(this.x, this.y)
    this.dragStartCursorPoint = new PIXI.Point(event.global.x, event.global.y)
    ease.add(this.sprite, { scale: 1.1, alpha: 0.8 }, { duration: 80, ease: 'easeOutQuad' })
    // v5 の touchmove / mousemove は対象の外でも届いたので、v8 では global 版を使う
    this
      .on('globaltouchmove', this.onTouchMove)
      .on('globalmousemove', this.onTouchMove)
    this.sprite.zIndex = this.zIndex = LAYER_Z_INDEX_DRAGGING
  }

  onTouchEnd () {
    if (!this.touched) {
      return
    }
    this.touched = false
    this.setHitArea(false)
    // console.log('onTouchEnd')
    this.dragStartCursorPoint = this.dragStartPoint = null
    const endAnimation = ease.add(this.sprite, { scale: 1, alpha: 1 }, { duration: 80, ease: 'easeOutQuad' })
    endAnimation.once('complete', () => this.droppedCallback(this))
    this.off('globaltouchmove', this.onTouchMove, this)
    this.off('globalmousemove', this.onTouchMove, this)
    this.zIndex = 0
    this.updateZOrder()
  }

  onTouchMove (event: PIXI.FederatedPointerEvent) {
    // console.log('onTouchMove')
    if (this.dragStartCursorPoint != null && this.dragStartPoint != null) {
      const diff = new PIXI.Point(
        event.global.x - this.dragStartCursorPoint.x,
        event.global.y - this.dragStartCursorPoint.y
      )
      this.x = this.dragStartPoint.x + diff.x
      this.y = this.dragStartPoint.y + diff.y
      this.movedCallback(this)
    }
  }

  updateZOrder () {
    this.sprite.zIndex = this.zIndex = this.y
  }
}
