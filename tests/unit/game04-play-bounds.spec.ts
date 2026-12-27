import './game04-stage-mocks'
import { Application, Assets } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { KnockBackRoutine } from '@/game/04/routine/interrupt/KnockBackRoutine'
import { Stage } from '@/game/04/stage/Stage'

// 描画は省き、collision の読み込みとカメラには実際の Field を使う
jest.doMock('@pixi/tilemap', () => ({}))
const { Field } = jest.requireActual('@/game/04/stage/Field') as typeof import('@/game/04/stage/Field')

describe('紫の四隅で指定するプレイ範囲', () => {
  let stage: Stage
  let player: Actor

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    player = new Actor(new EmptyAppearance(), new EmptyRoutine())
    player.position.set(240, 200)
    stage.addActor(player, 'player')
  })
  afterEach(() => {
    stage.dispose()
    jest.restoreAllMocks()
  })

  function loadMap (corners = [[1, 0], [29, 0], [1, 27], [29, 27]]): void {
    const data = new Array(31 * 29).fill(0)
    const firstgid = 4097
    for (const [x, y] of corners) data[y * 31 + x] = firstgid + 1
    jest.spyOn(Assets, 'get').mockReturnValueOnce({
      width: 31, height: 29, tilewidth: 16, tileheight: 16,
      tilesets: [{ firstgid: 1, name: 'mapchip', tilecount: 0 }, { firstgid, source: '../collision.json' }],
      layers: [{ type: 'tilelayer', name: 'collision', data }]
    })
    stage.field.loadTiledMap('map.json', 'mapchip.png')
  }

  it('紫の行と列を除き、プレイヤーの当たり判定とカメラを四辺で止める', () => {
    loadMap()
    const field = stage.field
    expect(player.move(-500, -500)).toBe(true)
    field.follow(player)
    expect([player.x, player.y]).toEqual([44, 28])
    expect([field.x, field.y]).toEqual([-32, -16])
    expect(player.move(-5, 10)).toBe(true)
    expect([player.x, player.y]).toEqual([44, 38])
    expect(player.move(500, 500)).toBe(true)
    field.follow(player)
    expect([player.x, player.y]).toEqual([452, 420])
    expect([field.x, field.y]).toEqual([-144, -192])
  })

  it('敵は画面外から境界を通れる', () => {
    loadMap()
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine())
    enemy.position.set(16, 200)
    stage.addActor(enemy, 'enemy')
    expect(enemy.move(48, 0)).toBe(false)
    expect(enemy.x).toBe(64)
  })

  it('紫の位置を変えると、ノックバックでも新しい境界で止まる', () => {
    loadMap([[3, 1], [27, 1], [3, 26], [27, 26]])
    player.position.set(80, 200)
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine())
    enemy.position.set(104, 200)
    stage.addActor(enemy, 'enemy')
    player.interrupt(new KnockBackRoutine(enemy))
    for (let frame = 0; frame < 24; frame++) stage.update()
    expect(player.x).toBe(76)
    expect(stage.field.x).toBe(-64)
  })

  it('紫がないときはマップ全体を映し、移動制限を追加しない', () => {
    loadMap([])
    expect(player.move(-224, -184)).toBe(false)
    stage.field.follow(player)
    expect([stage.field.x, stage.field.y]).toEqual([0, 0])
    stage.field.follow({ x: 480, y: 448 })
    expect([stage.field.x, stage.field.y]).toEqual([-176, -224])
  })
})
