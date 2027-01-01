import './game04-stage-mocks'
import { Application, Assets } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { BatRoutine } from '@/game/04/routine/actor/BatRoutine'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { BodyAttackRoutine } from '@/game/04/routine/attack/BodyAttackRoutine'
import { PitFallRoutine } from '@/game/04/routine/interrupt/PitFallRoutine'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_LEFT, KEY_CODE_UP, KEY_CODE_X, Stage } from '@/game/04/stage/Stage'
import objects from '../../public/images/game/04/map/objects.json'
import sewers from '../../public/images/game/04/map/sewers.json'

// 背景描画は省き、実際のタイルセット・配置・穴を読み込む
jest.doMock('@pixi/tilemap', () => ({}))
const { Field } = jest.requireActual('@/game/04/stage/Field') as typeof import('@/game/04/stage/Field')

describe('下水道のベルトコンベアーと移動床', () => {
  let stage: Stage
  let player: Actor

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '5', jest.fn())
    stage.field = new Field()
    player = new Actor(new EmptyAppearance(), new PlayerRoutine({ direction: 2 }), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
    player.position.set(144, 104)
    stage.addActor(player, 'player')
  })
  afterEach(() => {
    stage.dispose()
    jest.restoreAllMocks()
  })

  const layer = sewers.layers.find(l => l.name === 'object')
  const placements = layer?.objects ?? []
  function load (placed = placements): void {
    const map = { ...sewers, layers: [{ ...layer, objects: placed }, sewers.layers.find(l => l.name === 'collision')] }
    jest.spyOn(Assets, 'get').mockImplementation(key => {
      const file = String(key).split('/').pop()
      if (file === 'sewers.json') return map
      if (file === 'mapchip.json') return { tilecount: 0 }
      if (file === 'objects.json') return objects
      const image = objects.tiles.find(t => t.image === file)
      if (!image) throw new Error('Unknown object image: ' + file)
      return { width: image.imagewidth, height: image.imageheight }
    })
    stage.field.loadTiledMap('map/sewers.json', 'map/mapchip.png')
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }

  it('ベルトの位置は固定で、歩行に流れを加え、足元が外れれば止まる', () => {
    load()
    expect(stage.field.floors).toHaveLength(2)
    const belt = stage.field.floors[0]
    player.position.set(180, 160)
    stage.input.isPressing = key => key === KEY_CODE_LEFT
    advance(8)
    expect(player.x).toBe(176)
    stage.input.isPressing = () => false
    advance(90)
    expect(player.x).toBe(256)
    expect(belt.x).toBe(160)
    expect(belt.covers(player)).toBe(false)
  })

  it('床は両岸で 90F 停止し、穴の上でも乗った位置を保って 112px 往復する', () => {
    load()
    const platform = stage.field.floors[1]
    const passenger = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES)
    passenger.position.set(120, 104)
    stage.addActor(passenger, 'enemy')
    const fall = jest.spyOn(passenger, 'fallIntoPit')
    advance(90)
    expect(player.x).toBe(144)
    for (let frame = 1; frame <= 112; frame++) {
      advance(1)
      expect(platform.x).toBe(112 + frame)
      expect(player.x - platform.x).toBe(32)
      expect(passenger.x - platform.x).toBe(8)
      if (frame === 56) expect(stage.field.isPit(player)).toBe(true)
      expect(player.isInterruptedBy(PitFallRoutine)).toBe(false)
    }
    advance(90)
    expect(player.x).toBe(256)
    advance(112)
    expect(player.x).toBe(144)
    expect(passenger.x).toBe(120)
    expect(fall).not.toHaveBeenCalled()
    expect(player.status?.hp).toBe(10)
  })

  it('床が重なっても手前の床だけが運び、非表示の配置は無視する', () => {
    const [belt, platform] = placements
    const under = { ...belt, x: 112, y: 128 }
    load([under, platform, { ...under, visible: false }])
    expect(stage.field.floors).toHaveLength(2)
    advance(90)
    expect(player.x).toBe(144)
    advance(4)
    expect(player.x).toBe(148)
  })

  it('岸を 5px 越えるまでは踏みとどまり、落下後は中心が岸にあった位置に復帰する', () => {
    load([])
    // 水路は x = 160〜240。タイルの継ぎ目に沿って歩く
    player.position.set(159, 96)
    advance(1)
    player.position.set(164.9, 96)
    advance(2)
    expect(stage.field.isPit(player)).toBe(true)
    expect(player.isInterruptedBy(PitFallRoutine)).toBe(false)
    player.position.set(165, 96)
    advance(1)
    expect(player.isInterruptedBy(PitFallRoutine)).toBe(true)
    advance(61)
    expect(player.x).toBe(159)
    expect(player.status?.hp).toBe(8)
  })

  it('穴の継ぎ目は足場にならず、斜めの岸は角までの距離で判定する', () => {
    load([])
    const falls = (x: number, y: number) => stage.field.isPit({ x, y }, 5)
    expect(falls(176, 96)).toBe(true) // 4 枚の交点
    expect(falls(235, 96)).toBe(true)
    expect(falls(235.1, 96)).toBe(false)
    // (272, 256) の右下だけが岸。中心から角まで 5px でちょうど接する
    expect(falls(269, 253)).toBe(false)
    expect(falls(269, 252)).toBe(true)
    expect(falls(268, 252)).toBe(true)
  })

  it('足元の円が移動床から完全に離れると落下し、最後の岸に復帰する', () => {
    load()
    advance(90 + 56)
    stage.input.isPressing = key => key === KEY_CODE_UP
    advance(19)
    expect(player.y).toBe(75.5) // 床の上端 y = 80 に 0.5px 残る
    expect(player.isInterruptedBy(PitFallRoutine)).toBe(false)
    advance(1)
    expect(player.y).toBe(74)
    expect(player.isInterruptedBy(PitFallRoutine)).toBe(true)
    stage.input.isPressing = () => false
    advance(61)
    expect(player.status?.hp).toBe(8)
    expect(player.x).toBe(159)
    expect(stage.field.isPit(player)).toBe(false)
    expect(player.isInterruptedBy(PitFallRoutine)).toBe(false)
  })

  it('接している敵とプレイヤーは一緒に運び、壁で止まり、体当たり判定が追従する', () => {
    load()
    player.invincible = true
    player.position.set(180, 160)
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES)
    enemy.position.set(204, 160)
    stage.addActor(enemy, 'enemy')
    const attack = new Actor(new EmptyAppearance(), new BodyAttackRoutine(enemy))
    stage.addActor(attack, 'enemyShot')
    stage.field.walls.push({ x: 219, y: 144, width: 16, height: 32 })
    advance(1)
    expect([player.x, enemy.x, attack.x]).toEqual([181, 205, 205])
    advance(10)
    expect([player.x, enemy.x, attack.x]).toEqual([183, 207, 207])
  })

  it('飛行中のコウモリとジャンプしたプレイヤーは流されず、着地から運ばれる', () => {
    load()
    player.position.set(248, 160)
    const bat = new Actor(new EmptyAppearance(), new BatRoutine({ direction: 6 }), CHARACTER_HIT_CIRCLES)
    bat.position.set(168, 160)
    stage.addActor(bat, 'enemy')
    stage.input.isPressed = key => key === KEY_CODE_X
    advance(1)
    stage.input.isPressed = () => false
    advance(9)
    expect(player.x).toBe(248)
    expect(bat.x).toBeCloseTo(174)
    for (let i = 0; i < 40 && player.holdsPitFall(); i++) advance(1)
    expect(player.x).toBe(249)
  })

  it('ヒットストップと一時停止中は床も乗員も進まない', () => {
    load()
    advance(91)
    stage.hitStop(6)
    advance(6)
    stage.paused = true
    advance(30)
    expect(stage.field.floors[1].x).toBe(113)
    expect(player.x).toBe(145)
    stage.paused = false
    advance(1)
    expect(player.x).toBe(146)
  })

  it('Tiled の反転・回転・配置ごとのプロパティを反映し、割り切れない距離も端で折り返す', () => {
    const [belt, platform] = placements
    const properties = [
      { name: 'speed', value: 1.5 }, { name: 'distance', value: 5 }, { name: 'waitFrames', value: 0 }
    ]
    const reverse = { ...belt, gid: belt.gid + 0x80000000 }
    const vertical = { ...platform, x: 48, y: 160, rotation: 90, properties }
    load([reverse, vertical])
    player.position.set(200, 160)
    advance(8)
    expect(player.x).toBe(192)
    player.position.set(72, 176)
    advance(4)
    expect(player.y).toBe(181)
    expect(player.zIndex).toBe(181)
    advance(4)
    expect(player.y).toBe(176)
  })
})
