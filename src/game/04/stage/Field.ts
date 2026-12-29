import * as PIXI from "pixi.js"
import { CompositeTilemap } from '@pixi/tilemap'
import { Actor } from "../actor/Actor"
import { RectLike } from "../Util"

// キャンバスの表示サイズと、カメラが映すマップ上の範囲
export const FIELD_WIDTH = 760
export const FIELD_HEIGHT = 680
export const FIELD_SCALE = 2
export const SCREEN_WIDTH = FIELD_WIDTH / FIELD_SCALE
export const SCREEN_HEIGHT = FIELD_HEIGHT / FIELD_SCALE
// プレイヤーが画面の端からこの距離以内に入ったらスクロールする
const CAMERA_MARGIN_X = SCREEN_WIDTH * 0.4
const CAMERA_MARGIN_Y = SCREEN_HEIGHT * 0.4
// 上空（Actor より手前に描く）と当たり判定のレイヤー名。それ以外のタイルレイヤーは地面として Actor より奥に描く
const AIR_LAYER_PREFIX = 'air'
const GROUND_LAYER_PREFIX = 'ground'
const COLLISION_LAYER_NAME = 'collision'

// Tiled のマップ JSON のうち、使う項目だけ
interface ChipTileset {
  name: string
  columns: number
  tilecount: number
  tilewidth: number
  tileheight: number
  tiles?: { id: number; animation?: { tileid: number; duration: number }[] }[]
}
type TiledTileset = { firstgid: number } & (ChipTileset | { source: string })
interface TileAnimation {
  frames: { texture: PIXI.Texture; duration: number }[]
  sprites: PIXI.Sprite[]
  index: number
  elapsed: number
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
  private backgroundLayer = new PIXI.Container()
  // キャラの影の描画順を決めるレイヤー。地面より手前、Actor や壁より奥に描く。
  // 影自体は Actor の子に置いたまま attach するので、位置は Actor に追従し、Actor と一緒に破棄される
  public shadowLayer = new PIXI.RenderLayer()
  // Actor と前後関係を zIndex で並べ替えるもの
  private sortedLayer = new PIXI.Container()
  // 上空。常に Actor より手前に描く
  private airLayer = new PIXI.Container()
  private readonly animations = new Map<number, TileAnimation>()
  public mapWidth = 0
  public mapHeight = 0
  // 紫の四隅の内側。敵の移動・経路探索には引き続きマップ全体を使う
  public playBounds?: { left: number; top: number; right: number; bottom: number }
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
    const directory = mapUrl.slice(0, mapUrl.lastIndexOf('/') + 1)
    const chipRef = map.tilesets.find(set =>
      'source' in set ? set.source === 'mapchip.json' : set.name === 'mapchip')
    if (!chipRef) throw new Error('mapchip tileset not found')
    // firstgid は外部タイルセットを使う場合もマップ側で決まる
    const mapChipset = 'source' in chipRef
      ? PIXI.Assets.get<ChipTileset>(directory + chipRef.source)
      : chipRef
    const collisionChipset = map.tilesets.find(set => 'source' in set && set.source.endsWith('collision.json'))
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

    // animation の tileid はタイルセット内のローカル ID。配置先が違っても同じ時計を共有する
    for (const tile of mapChipset.tiles ?? []) {
      if (!tile.animation?.length) continue
      const frames = tile.animation.map(({ tileid, duration }) => {
        if (!chipTextures[tileid] || !Number.isInteger(duration) || duration <= 0) {
          throw new Error(`Invalid animation frame on tile ${tile.id}: ${tileid}, ${duration} ms`)
        }
        return { texture: chipTextures[tileid], duration }
      })
      this.animations.set(tile.id, { frames, sprites: [], index: 0, elapsed: 0 })
    }

    const corners: PIXI.PointData[] = []
    map.layers.forEach(layer => {
      if (layer.type !== 'tilelayer') return
      // 静止タイルとアニメーションタイルをレイヤー単位でまとめ、上のレイヤーが必ず手前に来るようにする
      let parent: PIXI.Container | undefined
      if (layer.name.startsWith(GROUND_LAYER_PREFIX)) parent = this.backgroundLayer
      if (layer.name.startsWith(AIR_LAYER_PREFIX)) parent = this.airLayer
      const tilemap = parent?.addChild(new CompositeTilemap([texture.source]))
      layer.data.forEach((gid, index) => {
        if (gid === 0) {
          return
        }
        const x = (index % map.width) * map.tilewidth
        const y = Math.floor(index / map.width) * map.tileheight
        if (layer.name === COLLISION_LAYER_NAME) {
          const collisionType = (gid & 0x0fffffff) - collisionChipset.firstgid
          if (collisionType === 1) {
            corners.push({ x, y })
          } else if (collisionType === 2) {
            this.walls.push({ x, y, width: map.tilewidth, height: map.tileheight })
          } else if (collisionType === 3) {
            this.pits.push({ x, y, width: map.tilewidth, height: map.tileheight })
          }
        } else if (parent && tilemap) {
          const id = gid - chipRef.firstgid
          const animation = this.animations.get(id)
          if (animation) {
            const sprite = new PIXI.Sprite(animation.frames[0].texture)
            sprite.position.set(x, y)
            parent.addChild(sprite)
            animation.sprites.push(sprite)
          } else {
            tilemap.tile(chipTextures[id], x, y)
          }
        }
      })
    })
    const objects = map.tilesets.find(set => 'source' in set && set.source === 'objects.json')
    if (objects && 'source' in objects) {
      const url = directory + objects.source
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
    // Tiled のデータは行ごとに左から並ぶ。紫のタイルがある行・列も画面外に残す
    if (corners.length === 4) {
      const [tl, tr, bl, br] = corners
      if (tl.x === bl.x && tr.x === br.x && tl.y === tr.y && bl.y === br.y) {
        const left = tl.x + map.tilewidth
        const top = tl.y + map.tileheight
        this.playBounds = { left, top, right: br.x, bottom: br.y }
        this.position.set(-left, -top)
      }
    }
  }
  // 1/60 ms 単位の整数で余りを次のコマへ持ち越す。1 回の更新は 1000/60 ms。
  public updateTileAnimation (): void {
    for (const animation of this.animations.values()) {
      const { frames, sprites } = animation
      if (!sprites.length) continue
      animation.elapsed += 1000
      const previous = animation.index
      while (animation.elapsed >= frames[animation.index].duration * 60) {
        animation.elapsed -= frames[animation.index].duration * 60
        animation.index = (animation.index + 1) % frames.length
      }
      if (animation.index !== previous) {
        for (const sprite of sprites) sprite.texture = frames[animation.index].texture
      }
    }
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
  // カメラ：対象が画面の端から CAMERA_MARGIN 以内に入ったらスクロールする
  public follow (target: PIXI.PointData, center = false) {
    let offsetX = center ? SCREEN_WIDTH / 2 - target.x : this.x
    const screenX = target.x + offsetX
    if (screenX > SCREEN_WIDTH - CAMERA_MARGIN_X) {
      offsetX = -(target.x - (SCREEN_WIDTH - CAMERA_MARGIN_X))
    } else if (screenX < CAMERA_MARGIN_X) {
      offsetX = -(target.x - CAMERA_MARGIN_X)
    }
    let offsetY = center ? SCREEN_HEIGHT / 2 - target.y : this.y
    const screenY = target.y + offsetY
    if (screenY > SCREEN_HEIGHT - CAMERA_MARGIN_Y) {
      offsetY = -(target.y - (SCREEN_HEIGHT - CAMERA_MARGIN_Y))
    } else if (screenY < CAMERA_MARGIN_Y) {
      offsetY = -(target.y - CAMERA_MARGIN_Y)
    }
    // 紫の四隅がないマップでは従来どおりマップ端まで映す
    const minX = SCREEN_WIDTH - (this.playBounds?.right ?? this.mapWidth)
    const minY = SCREEN_HEIGHT - (this.playBounds?.bottom ?? this.mapHeight)
    const maxX = this.playBounds ? -this.playBounds.left : 0
    const maxY = this.playBounds ? -this.playBounds.top : 0
    this.position.set(
      Math.floor(Math.min(maxX, Math.max(minX, offsetX))),
      Math.floor(Math.min(maxY, Math.max(minY, offsetY)))
    )
  }
}
