// 描画・マップ読み込みを省き、衝突判定と割り込みはゲームと同じ順で進める
jest.doMock('@pixi/sound', () => ({
  sound: { context: { audioContext: { state: 'running' } }, exists: () => true, play: jest.fn() }
}))
jest.doMock('pixi.js', () => ({
  Container: class {
    x = 0
    y = 0
    position = {
      set: (x: number, y: number) => {
        this.x = x
        this.y = y
      },
      copyFrom: ({ x, y }: { x: number; y: number }) => {
        this.x = x
        this.y = y
      }
    }
    rotation = 0
    scale = { set: jest.fn() }
    children: unknown[] = []
    addChild = jest.fn((child: unknown) => {
      this.children.push(child)
      return child
    })
    removeFromParent = jest.fn()
    destroy = jest.fn()
  },
  RenderLayer: class {},
  Assets: { get: () => ({ textures: { idx_000: {} } }) },
  Text: jest.fn().mockImplementation(() => ({ anchor: { set: jest.fn() } })),
  Sprite: class {
    constructor (public texture?: unknown) {}
    static from () { return new this() }
    anchor = { set: jest.fn() }
    scale = { x: 1, y: 1, set: jest.fn() }
  },
  Rectangle: class {
    constructor (public x: number, public y: number, public width: number, public height: number) {}
  },
  Texture: class {
    width: number
    constructor ({ frame }: { frame: { width: number } }) {
      this.width = frame.width
    }
  },
  TilingSprite: class {
    tilePosition = { x: 0, y: 0 }
    width: number
    constructor ({ texture }: { texture: { width: number } }) {
      this.width = texture.width
    }
  },
  Graphics: class {}
}))
jest.doMock('@/game/04/appearance/Dir8Appearance', () => ({
  Dir8Appearance: jest.requireActual('@/game/04/appearance/EmptyAppearance').EmptyAppearance
}))
jest.doMock('@/game/04/stage/Field', () => ({
  Field: class {
    x = 0
    y = 0
    mapWidth = 320
    mapHeight = 240
    walls = []
    pits = []
    floors = []
    addActor = jest.fn()
    updateTileAnimation = jest.fn()
    isPit = () => false
    follow = jest.fn()
  }
}))
jest.doMock('@/game/04/stage/master/StageMasterEliminate', () => ({
  StageMasterEliminate: class extends jest.requireActual('@/game/04/stage/master/StageMasterBase').StageMasterBase {
    isClear = () => false
  }
}))
