import * as PIXI from "pixi.js"
import { Actor } from "./actor/Actor"
import { RectLike } from "./Util"

type ActorGroup = 'player' | 'playerShot' | 'enemy' | 'enemyShot' | 'effect'

export const KEY_CODE_LEFT = 37
export const KEY_CODE_UP = 38
export const KEY_CODE_RIGHT = 39
export const KEY_CODE_DOWN = 40
export const KEY_CODE_L_SHOT = 90
export const KEY_CODE_R_SHOT = 88
export const KEY_CODE_DASH = 16 // Shift
export const GAME_PAD_L_SHOT = 0
export const GAME_PAD_R_SHOT = 1
export const GAME_PAD_UP = 12
export const GAME_PAD_RIGHT = 15
export const GAME_PAD_DOWN = 13
export const GAME_PAD_LEFT = 14

const SCREEN_WIDTH = 320
const SCREEN_HEIGHT = 240
// プレイヤーが画面の端からこの距離以内に入ったらスクロールする
const CAMERA_MARGIN = 96
export const MAP_TEXTURE_URL = '/arpg-sample/images/stages/007/all.png'

// ゲーム内で PIXI.Sprite.from(url) に渡す画像。
// v8 の Sprite.from(文字列) は Assets のキャッシュを引くだけなので、ゲーム開始前に PIXI.Assets.load() で読み込んでおく
export const RESOURCE_URLS = [
  '/arpg-sample/images/game/02/fighter_a.png',
  '/arpg-sample/images/game/02/shot_red.png',
  '/arpg-sample/images/game/02/shot_blue.png',
  '/arpg-sample/images/game/02/laser_red_1.png',
  '/arpg-sample/images/game/02/laser_red_2.png',
  'https://pixijs.io/examples/examples/assets/bunny.png',
  '/arpg-sample/images/game/04/actor/witch.json',
  '/arpg-sample/images/game/04/actor/alre.json',
  '/arpg-sample/images/game/04/attack/long-sword.json',
  MAP_TEXTURE_URL,
]

export class Game {
  // マップと Actor をまとめたもの。カメラに合わせて位置をずらす
  private field = new PIXI.Container()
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
  public actorsMap: Map<ActorGroup, Actor[]> = new Map([
    ['player', []],
    ['playerShot', []],
    ['enemy', []],
    ['enemyShot', []],
    ['effect', []]
  ])
  constructor (stage: PIXI.Container) {
    this.sortedLayer.sortableChildren = true
    this.field.addChild(this.backgroundLayer, this.shadowLayer, this.sortedLayer)
    stage.addChild(this.field)

    // ---- マップ ----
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
  public addActor (actor: Actor, actorGroup: ActorGroup) {
    const actors = this.actorsMap.get(actorGroup)
    if (actors != null) {
      actors.push(actor)
      this.sortedLayer.addChild(actor)
    }
  }
  // 存在しない状態にするだけ。配列やステージから外して破棄するのは update の最後（sweep）
  public removeActor (actor: Actor) {
    actor.kill()
  }
  update (delta: number) {
    this.actorsMap.forEach(actors => actors.forEach(actor => actor.update(delta)))
    // 衝突判定。このフレームで消えた Actor は判定しない
    this.actorsMap.get('playerShot')!.forEach(playerShot => {
      this.actorsMap.get('enemy')!.forEach(enemy => {
        if (!playerShot.exists || !enemy.exists) {
          return
        }
        if (playerShot.getBounds().containsPoint(enemy.x, enemy.y)) {
          this.removeActor(playerShot)
          this.removeActor(enemy)
        }
      })
    })
    this.sweep()

    // カメラ：プレイヤーが画面の端から CAMERA_MARGIN 以内に入ったらスクロールし、マップの外は映さない
    const player = this.actorsMap.get('player')![0]
    let offsetX = this.field.x
    const screenX = player.x + offsetX
    if (screenX > SCREEN_WIDTH - CAMERA_MARGIN) {
      offsetX = -(player.x - (SCREEN_WIDTH - CAMERA_MARGIN))
    } else if (screenX < CAMERA_MARGIN) {
      offsetX = -(player.x - CAMERA_MARGIN)
    }
    let offsetY = this.field.y
    const screenY = player.y + offsetY
    if (screenY > SCREEN_HEIGHT - CAMERA_MARGIN) {
      offsetY = -(player.y - (SCREEN_HEIGHT - CAMERA_MARGIN))
    } else if (screenY < CAMERA_MARGIN) {
      offsetY = -(player.y - CAMERA_MARGIN)
    }
    this.field.position.set(
      Math.floor(Math.min(0, Math.max(-(this.mapWidth - SCREEN_WIDTH), offsetX))),
      Math.floor(Math.min(0, Math.max(-(this.mapHeight - SCREEN_HEIGHT), offsetY)))
    )
  }
  // 存在しなくなった Actor を配列とステージから外し、後始末する。
  // finalize でルーチンの finally が走り、別の Actor が消されることがある（プレイヤー → レーザーなど）ので、なくなるまで繰り返す
  private sweep () {
    let deadActors: Actor[]
    do {
      deadActors = []
      this.actorsMap.forEach((actors, group) => {
        deadActors.push(...actors.filter(actor => !actor.exists))
        this.actorsMap.set(group, actors.filter(actor => actor.exists))
      })
      deadActors.forEach(actor => {
        this.sortedLayer.removeChild(actor)
        actor.finalize()
      })
    } while (deadActors.length > 0)
  }
}
