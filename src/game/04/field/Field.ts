import * as PIXI from "pixi.js"
import { Actor } from "../actor/Actor"
import { RectLike } from "../Util"

const SCREEN_WIDTH = 320
const SCREEN_HEIGHT = 240
// プレイヤーが画面の端からこの距離以内に入ったらスクロールする
const CAMERA_MARGIN = 96
export const MAP_TEXTURE_URL = '/arpg-sample/images/stages/007/all.png'

// マップと Actor をまとめたもの。カメラに合わせて位置をずらす
export class Field extends PIXI.Container {
  // 地面など、常に Actor より奥に描くもの
  private backgroundLayer = new PIXI.Container()
  // キャラの影の描画順を決めるレイヤー。地面より手前、Actor や壁より奥に描く。
  // 影自体は Actor の子に置いたまま attach するので、位置は Actor に追従し、Actor と一緒に破棄される
  public shadowLayer = new PIXI.RenderLayer()
  // Actor と前後関係を zIndex で並べ替えるもの
  private sortedLayer = new PIXI.Container()
  private mapWidth: number
  private mapHeight: number
  // 当たり判定の壁
  public walls: RectLike[]
  constructor () {
    super()
    this.sortedLayer.sortableChildren = true
    this.addChild(this.backgroundLayer, this.shadowLayer, this.sortedLayer)

    const TILE = 16
    const COLUMNS = 26
    const ROWS = 22
    // 手前に描く壁の zIndex（Actor より常に手前）
    const FRONT = Number.MAX_VALUE
    const texture = PIXI.Assets.get<PIXI.Texture>(MAP_TEXTURE_URL)
    // 画像から指定範囲を切り出す（v8 では Texture.frame が読み取り専用）
    const cut = (x: number, y: number, width: number, height: number) =>
      new PIXI.Texture({ source: texture.source, frame: new PIXI.Rectangle(x, y, width, height) })
    const placeBack = (tex: PIXI.Texture, x: number, y: number, alpha = 1) => {
      const sprite = new PIXI.Sprite(tex)
      sprite.position.set(x, y)
      sprite.alpha = alpha
      this.backgroundLayer.addChild(sprite)
    }
    const placeSorted = (tex: PIXI.Texture, x: number, y: number, zIndex: number) => {
      const sprite = new PIXI.Sprite(tex)
      sprite.position.set(x, y)
      sprite.zIndex = zIndex
      this.sortedLayer.addChild(sprite)
    }
    const width = COLUMNS * TILE
    const height = ROWS * TILE
    const right = width - TILE

    // 地面
    const ground = cut(176, 0, 16, 16)
    for (let y = 0; y < ROWS; ++y) {
      for (let x = 0; x < COLUMNS; ++x) {
        placeBack(ground, x * TILE, y * TILE)
      }
    }

    // 上下の壁
    const upperWall = cut(176, 48, 16, 48)
    const bottomWall = cut(176, 16, 16, 32)
    for (let x = 1; x < COLUMNS - 1; ++x) {
      placeBack(upperWall, x * TILE, 0)
      placeSorted(bottomWall, x * TILE, height - 32, FRONT)
    }
    // 左右の壁
    const leftWall = cut(192, 32, 16, 16)
    const rightWall = cut(160, 32, 16, 32)
    for (let y = 1; y < ROWS - 2; ++y) {
      placeSorted(leftWall, 0, y * TILE, FRONT)
      placeSorted(rightWall, right, y * TILE, FRONT)
    }
    // 四隅
    const black = cut(176, 32, 16, 16)
    placeSorted(cut(192, 64, 16, 16), 0, 0, FRONT)
    placeSorted(cut(208, 64, 16, 16), right, 0, FRONT)
    placeSorted(cut(192, 80, 16, 16), 0, height - 32, FRONT)
    placeSorted(black, 0, height - TILE, FRONT)
    placeSorted(cut(208, 80, 16, 16), right, height - 32, FRONT)
    placeSorted(black, right, height - TILE, FRONT)

    // 木箱（Actor と前後関係を持つ）
    const box = cut(128, 32, 32, 32)
    for (let x = 0; x < 3; ++x) {
      const boxY = TILE * 12
      placeSorted(box, TILE + x * 32, boxY, boxY)
    }

    // 影
    const SHADOW_ALPHA = 0.3
    const shadow = cut(0, 208, 16, 16)
    for (let x = 1; x < COLUMNS - 1; ++x) {
      placeBack(shadow, TILE * x, 48, SHADOW_ALPHA)
    }
    for (let y = 4; y < ROWS - 1; ++y) {
      placeBack(shadow, TILE, TILE * y, SHADOW_ALPHA)
    }
    // 木箱の影
    const shadowSmallBottom = cut(16, 192, 16, 16)
    for (let x = 2; x < 7; ++x) {
      placeBack(shadowSmallBottom, TILE * x, 224, SHADOW_ALPHA)
    }
    placeBack(cut(16, 208, 16, 16), TILE * 7, 224, SHADOW_ALPHA)
    placeBack(cut(32, 192, 16, 16), TILE * 7, 208, SHADOW_ALPHA)
    placeBack(cut(0, 192, 16, 16), TILE * 7, 192, SHADOW_ALPHA)

    // 当たり判定
    this.walls = [
      { x: 0, y: 0, width: TILE, height },
      { x: right, y: 0, width: TILE, height },
      { x: TILE, y: 0, width: width - TILE * 2, height: 48 },
      { x: TILE, y: height, width: width - TILE * 2, height: TILE },
      { x: TILE, y: TILE * 12, width: 96, height: 32 }
    ]
    this.mapWidth = width
    this.mapHeight = height
  }
  // Actor を壁などと zIndex で前後関係を持つレイヤーに置く
  public addActor (actor: Actor) {
    this.sortedLayer.addChild(actor)
  }
  public removeActor (actor: Actor) {
    this.sortedLayer.removeChild(actor)
  }
  // カメラ：対象が画面の端から CAMERA_MARGIN 以内に入ったらスクロールし、マップの外は映さない
  public follow (target: PIXI.PointData) {
    let offsetX = this.x
    const screenX = target.x + offsetX
    if (screenX > SCREEN_WIDTH - CAMERA_MARGIN) {
      offsetX = -(target.x - (SCREEN_WIDTH - CAMERA_MARGIN))
    } else if (screenX < CAMERA_MARGIN) {
      offsetX = -(target.x - CAMERA_MARGIN)
    }
    let offsetY = this.y
    const screenY = target.y + offsetY
    if (screenY > SCREEN_HEIGHT - CAMERA_MARGIN) {
      offsetY = -(target.y - (SCREEN_HEIGHT - CAMERA_MARGIN))
    } else if (screenY < CAMERA_MARGIN) {
      offsetY = -(target.y - CAMERA_MARGIN)
    }
    this.position.set(
      Math.floor(Math.min(0, Math.max(-(this.mapWidth - SCREEN_WIDTH), offsetX))),
      Math.floor(Math.min(0, Math.max(-(this.mapHeight - SCREEN_HEIGHT), offsetY)))
    )
  }
}
