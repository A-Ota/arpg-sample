import * as PIXI from "pixi.js"
import { CompositeTilemap } from '@pixi/tilemap'
import { Actor } from "../actor/Actor"
import { footOverlapsRect, RectLike } from "../Util"
import { MovingFloor } from './MovingFloor'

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
interface ObjectTile {
  texture: PIXI.Texture
  type?: string
  properties?: TiledProperty[]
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
    type?: string
    properties?: TiledProperty[]
    image: string
    x?: number
    y?: number
    width?: number
    height?: number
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

// トレーニングでは ../objects.json を参照する。画像の相対パスの基準はタイルセット側
function objectSet (mapUrl: string, map: TiledMap) {
  const ref = map.tilesets.find(set => 'source' in set && set.source.split('/').pop() === 'objects.json')
  if (!ref || !('source' in ref)) return
  const layers = map.layers.filter((layer): layer is TiledObjectLayer =>
    layer.type === 'objectgroup' && layer.name === 'object' && layer.visible !== false)
  const ids = new Set<number>()
  for (const layer of layers) {
    for (const obj of layer.objects) {
      if (obj.gid && obj.visible !== false) ids.add((obj.gid & 0x0fffffff) - ref.firstgid)
    }
  }
  if (!ids.size) return
  const url = new URL(ref.source, new URL(mapUrl, document.baseURI)).pathname
  return { url, directory: url.slice(0, url.lastIndexOf('/') + 1), layers, firstgid: ref.firstgid, ids }
}

// Tiled の配置から使う画像を決める。ステージごとの素材一覧に床の PNG を重ねて登録する必要はない
export async function loadTiledMapAssets (mapUrl: string): Promise<void> {
  const map = await PIXI.Assets.load<TiledMap>(mapUrl)
  const objects = objectSet(mapUrl, map)
  if (!objects) return
  const collection = await PIXI.Assets.load<ObjectTileset>(objects.url)
  const images = new Set(collection.tiles.filter(tile => objects.ids.has(tile.id)).map(tile => objects.directory + tile.image))
  await PIXI.Assets.load([...images])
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
  // 穴は Tiled のタイル単位で保持する。移動は妨げず、落下は Stage.dropIntoPits で判定する
  public pits: RectLike[] = []
  // object レイヤーの配置順。地面より手前、キャラの影より奥に描画する
  public readonly floors: MovingFloor[] = []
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
    const objects = objectSet(mapUrl, map)
    if (objects) {
      const collection = PIXI.Assets.get<ObjectTileset>(objects.url)
      // タイルを削除すると ID が欠番になるので、配列の添字は使わない
      const tiles = new Map<number, ObjectTile>()
      for (const tile of collection.tiles) {
        if (!objects.ids.has(tile.id)) continue
        // 装飾はマップチップの一部、床はタイルセットの単体画像を使う
        const image = PIXI.Assets.get<PIXI.Texture>(objects.directory + tile.image)
        if (!image) throw new Error('Object image not loaded: ' + tile.image)
        const frame = tile.width && tile.height
          ? new PIXI.Rectangle(tile.x ?? 0, tile.y ?? 0, tile.width, tile.height)
          : null
        tiles.set(objects.firstgid + tile.id, {
          texture: frame ? new PIXI.Texture({ source: image.source, frame }) : image,
          type: tile.type,
          properties: tile.properties
        })
      }
      for (const layer of objects.layers) this.addMapObjects(layer, tiles)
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
      // Tiled の配置ごとの指定（0 を含む）をタイルの既定値より優先する
      const property = (name: string): number => {
        const value = (obj.properties?.find(p => p.name === name) ?? tile.properties?.find(p => p.name === name))?.value
        return typeof value === 'number' && Number.isFinite(value) ? value : 0
      }
      const x = obj.x + (layer.offsetx ?? 0)
      const y = obj.y + (layer.offsety ?? 0)
      const alpha = (layer.opacity ?? 1) * (obj.opacity ?? 1)
      const flipX = !!(obj.gid & 0x80000000)
      const flipY = !!(obj.gid & 0x40000000)
      if (tile.type === 'conveyor' || tile.type === 'movingPlatform') {
        const speed = property('speed')
        const floor = new MovingFloor(tile.texture, {
          x, y, width: obj.width, height: obj.height, rotation: obj.rotation, flipX, flipY
        }, tile.type === 'conveyor'
          ? { type: tile.type, speed }
          : { type: tile.type, speed, distance: property('distance'), waitFrames: property('waitFrames') })
        floor.label = obj.name
        floor.alpha = alpha
        this.floors.push(floor)
        this.backgroundLayer.addChild(floor)
        continue
      }
      const sprite = new PIXI.Sprite(tile.texture)
      sprite.label = obj.name
      // Tiled の左下基準を維持し、足元の Y で Actor と一緒に並べる
      sprite.position.set(x, y)
      sprite.zIndex = sprite.y + property('zOffset')
      sprite.alpha = alpha
      sprite.angle = obj.rotation
      sprite.setSize(obj.width, obj.height)
      sprite.anchor.set(flipX ? 1 : 0, flipY ? 0 : 1)
      if (flipX) sprite.scale.x *= -1
      if (flipY) sprite.scale.y *= -1
      this.sortedLayer.addChild(sprite)
    }
  }
  // 復帰地点の記録は中心点、落下は足元の円全体で判定する
  public isPit ({ x, y }: PIXI.PointData, radius = 0): boolean {
    const center = this.pits.find(pit => footOverlapsRect(x - pit.x, y - pit.y, pit.width, pit.height, 0))
    if (!center || radius === 0) return !!center

    // 円が重なるタイルがすべて穴なら、継ぎ目や 4 枚の交点でも落ちる。斜めの岸は角までの距離で判定する
    const { width, height } = center
    const left = center.x + Math.floor((x - center.x - radius) / width) * width
    const top = center.y + Math.floor((y - center.y - radius) / height) * height
    for (let ty = top; ty < y + radius; ty += height) {
      for (let tx = left; tx < x + radius; tx += width) {
        if (tx === center.x && ty === center.y) continue
        if (!footOverlapsRect(x - tx, y - ty, width, height, radius)) continue
        if (!this.pits.some(pit => pit.x === tx && pit.y === ty)) return false
      }
    }
    return true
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
