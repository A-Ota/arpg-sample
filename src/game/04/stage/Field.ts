import * as PIXI from "pixi.js"
import { CompositeTilemap } from '@pixi/tilemap'
import { Actor } from "../actor/Actor"
import { RectLike } from "../Util"

export const SCREEN_WIDTH = 320
export const SCREEN_HEIGHT = 240
// プレイヤーが画面の端からこの距離以内に入ったらスクロールする
const CAMERA_MARGIN_X = 128
const CAMERA_MARGIN_Y = 96
// 上空（Actor より手前に描く）と当たり判定のレイヤー名。それ以外のタイルレイヤーは地面として Actor より奥に描く
const AIR_LAYER_PREFIX = 'air'
const GROUND_LAYER_PREFIX = 'ground'
const COLLISION_LAYER_NAME = 'collision'

// 元タイルの X を維持し、Y=608 から縦にコマを並べる。右端は含まない。
const TILE_ANIMATIONS = [
  { left: 32, right: 128, top: 272, frames: 12, ticksPerFrame: 8 }, // 水際
  { left: 160, right: 176, top: 208, frames: 3, ticksPerFrame: 20 }, // 白い花
  { left: 208, right: 224, top: 256, frames: 3, ticksPerFrame: 20 }, // 黄色い花
  { left: 192, right: 208, top: 272, frames: 3, ticksPerFrame: 20 } // 同じ花の右寄せ版
]
// 水際は 96 tick で 1 周、花は 48 tick で 1 周
const TILE_LOOP_TICKS = 96

// Tiled のマップ JSON のうち、使う項目だけ
interface TiledTileset {
  firstgid: number
  // 外部タイルセットの場合はファイル名だけが入り、以下の項目はない
  source?: string
  columns: number
  tilecount: number
  tilewidth: number
  tileheight: number
}
interface TiledLayer {
  name: string
  type: 'tilelayer'
  data: number[]
}
interface TiledProperty {
  name: string
  value: unknown
}
function readZOffset (properties?: TiledProperty[]): number | undefined {
  const value = properties?.find(property => property.name === 'zOffset')?.value
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}
interface ObjectTile {
  texture: PIXI.Texture
  zOffset: number
}
interface TiledObjectLayer {
  name: string
  type: 'objectgroup'
  visible?: boolean
  opacity?: number
  offsetx?: number
  offsety?: number
  objects: {
    properties?: TiledProperty[]
    gid?: number
    name: string
    x: number
    y: number
    width: number
    height: number
    rotation: number
    visible?: boolean
    opacity?: number
  }[]
}
interface ObjectTileset {
  tiles: {
    id: number
    properties?: TiledProperty[]
    image: string
    x?: number
    y?: number
    width: number
    height: number
  }[]
}
interface TiledMap {
  width: number
  height: number
  tilewidth: number
  tileheight: number
  tilesets: TiledTileset[]
  layers: (TiledLayer | TiledObjectLayer)[]
}

// マップと Actor をまとめたもの。カメラに合わせて位置をずらす
export class Field extends PIXI.Container {
  // 地面など、常に Actor より奥に描くもの
  private backgroundLayer = new CompositeTilemap()
  // キャラの影の描画順を決めるレイヤー。地面より手前、Actor や壁より奥に描く。
  // 影自体は Actor の子に置いたまま attach するので、位置は Actor に追従し、Actor と一緒に破棄される
  public shadowLayer = new PIXI.RenderLayer()
  // Actor と前後関係を zIndex で並べ替えるもの
  private sortedLayer = new PIXI.Container()
  // 上空。常に Actor より手前に描く
  private airLayer = new CompositeTilemap()
  private readonly tileClock: [number, number] = [0, 0]
  private mapWidth = 0
  private mapHeight = 0
  // 当たり判定の壁
  public walls: RectLike[] = []
  // 穴。壁と違って移動は妨げず、中心点が入ったキャラを落とす（Stage.dropIntoPits）
  public pits: RectLike[] = []
  constructor () {
    super()
    this.backgroundLayer.tileAnim = this.tileClock
    this.airLayer.tileAnim = this.tileClock
    this.sortedLayer.sortableChildren = true
    this.addChild(this.backgroundLayer, this.shadowLayer, this.sortedLayer, this.airLayer)
  }
  // Tiled のマップを配置し、当たり判定の壁を作る。マップとチップ画像は Assets.load 済みであること
  public loadTiledMap (mapUrl: string, chipUrl: string): void {
    const map = PIXI.Assets.get<TiledMap>(mapUrl)
    const texture = PIXI.Assets.get<PIXI.Texture>(chipUrl)
    this.backgroundLayer.tileset([texture.source])
    this.airLayer.tileset([texture.source])

    // マップチップ画像を gid 順に切り出す（gid は firstgid から始まる）
    const mapChipset = map.tilesets.find(tileset => (tileset as any).name === 'mapchip')
    if (!mapChipset) {
      throw new Error('mapchip tileset not found')
    }
    const collisionChipset = map.tilesets.find(tileset => tileset.source === 'collision.json')
    if (!collisionChipset) {
      throw new Error('collision tileset not found')
    }
    const chipTextures: PIXI.Texture[] = []
    for (let i = 0; i < mapChipset.tilecount; ++i) {
      const frame = new PIXI.Rectangle(
        (i % mapChipset.columns) * mapChipset.tilewidth,
        Math.floor(i / mapChipset.columns) * mapChipset.tileheight,
        mapChipset.tilewidth,
        mapChipset.tileheight)
      // v8 では Texture.frame が読み取り専用なので、範囲を指定して作る
      chipTextures.push(new PIXI.Texture({ source: texture.source, frame }))
    }

    map.layers.forEach(layer => {
      if (layer.type !== 'tilelayer') return
      layer.data.forEach((gid, index) => {
        if (gid === 0) {
          return
        }
        const x = (index % map.width) * map.tilewidth
        const y = Math.floor(index / map.width) * map.tileheight
        if (layer.name === COLLISION_LAYER_NAME) {
          const collisionType = gid -collisionChipset.firstgid
          // 当たり判定の種類は今は区別せず、タイル全体を壁にする
          if (collisionType === 2) {
            this.walls.push({ x, y, width: map.tilewidth, height: map.tileheight })
          } else if (collisionType === 3) {
            this.pits.push({ x, y, width: map.tilewidth, height: map.tileheight })
          }
        } else {
          let tilemap: CompositeTilemap | null = null
          if (layer.name.startsWith(GROUND_LAYER_PREFIX)) {
            tilemap = this.backgroundLayer
          } else if (layer.name.startsWith(AIR_LAYER_PREFIX)) {
            tilemap = this.airLayer
          }
          if (!tilemap) return
          const chip = chipTextures[gid - mapChipset.firstgid]
          const frame = chip.frame
          const animation = TILE_ANIMATIONS.find(a => frame.y === a.top && frame.x >= a.left && frame.x < a.right)
          if (animation) {
            tilemap.tile(chip, x, y, {
              v: 608,
              animY: mapChipset.tileheight,
              animCountY: animation.frames,
              animDivisor: animation.ticksPerFrame
            })
          } else {
            tilemap.tile(chip, x, y)
          }
        }
      })
    })
    const objects = map.tilesets.find(set => set.source === 'objects.json')
    if (objects) {
      const url = mapUrl.slice(0, mapUrl.lastIndexOf('/') + 1) + objects.source
      const collection = PIXI.Assets.get<ObjectTileset>(url)
      // タイルを削除すると ID が欠番になるので、配列の添字は使わない
      const tiles = new Map<number, ObjectTile>()
      for (const tile of collection.tiles) {
        if (tile.image !== 'mapchip.png') throw new Error('Unsupported object image: ' + tile.image)
        const frame = new PIXI.Rectangle(tile.x ?? 0, tile.y ?? 0, tile.width, tile.height)
        tiles.set(objects.firstgid + tile.id, {
          texture: new PIXI.Texture({ source: texture.source, frame }),
          zOffset: readZOffset(tile.properties) ?? 0
        })
      }
      for (const layer of map.layers) {
        if (layer.type === 'objectgroup' && layer.name === 'object' && layer.visible !== false) {
          this.addMapObjects(layer, tiles)
        }
      }
    }
    this.mapWidth = map.width * map.tilewidth
    this.mapHeight = map.height * map.tileheight
  }
  // 60Hz のゲーム更新に同期。タイルの再配置はせず、シェーダーの参照位置だけを進める
  public updateTileAnimation (): void {
    this.tileClock[1] = (this.tileClock[1] + 1) % TILE_LOOP_TICKS
  }
  private addMapObjects (layer: TiledObjectLayer, tiles: Map<number, ObjectTile>): void {
    for (const obj of layer.objects) {
      if (!obj.gid || obj.visible === false) continue
      // GID の上位 4 ビットは反転・回転フラグ
      const tile = tiles.get(obj.gid & 0x0fffffff)
      if (!tile) continue
      const sprite = new PIXI.Sprite(tile.texture)
      sprite.label = obj.name
      // Tiled の左下基準を維持し、足元の Y で Actor と一緒に並べる
      sprite.position.set(obj.x + (layer.offsetx ?? 0), obj.y + (layer.offsety ?? 0))
      // 配置ごとの指定（0 を含む）を優先し、表示位置は変えずに描画順だけ補正する
      sprite.zIndex = sprite.y + (readZOffset(obj.properties) ?? tile.zOffset)
      sprite.alpha = (layer.opacity ?? 1) * (obj.opacity ?? 1)
      sprite.angle = obj.rotation
      sprite.setSize(obj.width, obj.height)
      const flipX = !!(obj.gid & 0x80000000)
      const flipY = !!(obj.gid & 0x40000000)
      sprite.anchor.set(flipX ? 1 : 0, flipY ? 0 : 1)
      if (flipX) sprite.scale.x *= -1
      if (flipY) sprite.scale.y *= -1
      this.sortedLayer.addChild(sprite)
    }
  }
  // 点が穴のタイルの中にあるか。タイルの境目ちょうどは右・下のタイルに属する
  public isPit (point: PIXI.PointData): boolean {
    return this.pits.some(pit => pit.x <= point.x && point.x < pit.x + pit.width && pit.y <= point.y && point.y < pit.y + pit.height)
  }
  // Actor を壁などと zIndex で前後関係を持つレイヤーに置く
  public addActor (actor: Actor) {
    this.sortedLayer.addChild(actor)
  }
  // カメラ：対象が画面の端から CAMERA_MARGIN 以内に入ったらスクロールし、マップの外は映さない
  public follow (target: PIXI.PointData) {
    let offsetX = this.x
    const screenX = target.x + offsetX
    if (screenX > SCREEN_WIDTH - CAMERA_MARGIN_X) {
      offsetX = -(target.x - (SCREEN_WIDTH - CAMERA_MARGIN_X))
    } else if (screenX < CAMERA_MARGIN_X) {
      offsetX = -(target.x - CAMERA_MARGIN_X)
    }
    let offsetY = this.y
    const screenY = target.y + offsetY
    if (screenY > SCREEN_HEIGHT - CAMERA_MARGIN_Y) {
      offsetY = -(target.y - (SCREEN_HEIGHT - CAMERA_MARGIN_Y))
    } else if (screenY < CAMERA_MARGIN_Y) {
      offsetY = -(target.y - CAMERA_MARGIN_Y)
    }
    this.position.set(
      Math.floor(Math.min(0, Math.max(-(this.mapWidth - SCREEN_WIDTH), offsetX))),
      Math.floor(Math.min(0, Math.max(-(this.mapHeight - SCREEN_HEIGHT), offsetY)))
    )
  }
}
