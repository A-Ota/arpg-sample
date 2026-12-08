import * as PIXI from 'pixi.js'
import { RectLike } from '@/game/03/collision'

const TILE = 16
const COLUMNS = 26
const ROWS = 22
// 手前に描く壁の zIndex（キャラより常に手前）
const FRONT = Number.MAX_VALUE

export interface StageLayers {
  // 地面など、常にキャラより奥に描くもの
  background: PIXI.Container
  // キャラと前後関係を zIndex で並べ替えるもの
  sorted: PIXI.Container
}

export interface Stage {
  width: number
  height: number
  walls: RectLike[]
}

// ステージの見た目をレイヤーに配置し、大きさと当たり判定の壁を返す
export function buildStage(texture: PIXI.Texture, layers: StageLayers): Stage {
  // 画像から指定範囲を切り出す（v8 では Texture.frame が読み取り専用）
  const cut = (x: number, y: number, width: number, height: number) =>
    new PIXI.Texture({ source: texture.source, frame: new PIXI.Rectangle(x, y, width, height) })
  const placeBack = (tex: PIXI.Texture, x: number, y: number, alpha = 1) => {
    const sprite = new PIXI.Sprite(tex)
    sprite.position.set(x, y)
    sprite.alpha = alpha
    layers.background.addChild(sprite)
  }
  const placeSorted = (tex: PIXI.Texture, x: number, y: number, zIndex: number) => {
    const sprite = new PIXI.Sprite(tex)
    sprite.position.set(x, y)
    sprite.zIndex = zIndex
    layers.sorted.addChild(sprite)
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

  // 木箱（キャラと前後関係を持つ）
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
  const walls: RectLike[] = [
    { x: 0, y: 0, width: TILE, height },
    { x: right, y: 0, width: TILE, height },
    { x: TILE, y: 0, width: width - TILE * 2, height: 48 },
    { x: TILE, y: height, width: width - TILE * 2, height: TILE },
    { x: TILE, y: TILE * 12, width: 96, height: 32 }
  ]
  return { width, height, walls }
}
