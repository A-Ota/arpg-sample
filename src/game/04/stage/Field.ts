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
  type: string
  data: number[]
}
interface TiledMap {
  width: number
  height: number
  tilewidth: number
  tileheight: number
  tilesets: TiledTileset[]
  layers: TiledLayer[]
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
  private mapWidth = 0
  private mapHeight = 0
  // 当たり判定の壁
  public walls: RectLike[] = []
  // 穴。壁と違って移動は妨げず、中心点が入ったキャラを落とす（Stage.dropIntoPits）
  public pits: RectLike[] = []
  constructor () {
    super()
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

    map.layers.filter(layer => layer.type === 'tilelayer').forEach(layer => {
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
          tilemap?.tile(chipTextures[gid - mapChipset.firstgid], x, y)
        }
      })
    })
    this.mapWidth = map.width * map.tilewidth
    this.mapHeight = map.height * map.tileheight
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
