import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { actionResources, assignAction, buyAction, equipActions, initialLoadout } from '@/game/04/action/Loadout'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_SPECIAL, KEY_CODE_X, Stage } from '@/game/04/stage/Stage'
import { calcMoveXY, Dir8State } from '@/game/04/Util'

it('装備時に杖と雷を読み込み、2 回目の購入で必殺技を解放する', () => {
  const loadout = initialLoadout()
  const run = { gold: 200, loadout }
  const urls = () => actionResources(equipActions(loadout)).map(r => typeof r === 'string' ? r : r.src)
  const dir = '/arpg-sample/images/game/04/attack/'
  expect(buyAction(run, 'thunderbolt')).toBe(true)
  expect(urls()).not.toContain(dir + 'thunder.json')
  assignAction(loadout, 'X', 'thunderbolt')
  expect(urls()).toEqual(expect.arrayContaining([dir + 'rod.json', dir + 'thunder.json']))
  expect(equipActions(loadout).X?.special).toBeUndefined()
  expect(buyAction(run, 'thunderbolt')).toBe(true)
  expect(equipActions(loadout).X?.special).toBeDefined()
})

describe('サンダーボルト', () => {
  let stage: Stage
  let player: Actor
  let state: Dir8State
  let pressed: boolean
  let special: boolean
  const bolts = () => stage.actorsMap.get('playerShot') ?? []

  beforeEach(() => {
    const loadout = initialLoadout()
    loadout.levels.thunderbolt = 2
    assignAction(loadout, 'X', 'thunderbolt')
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: key => key === KEY_CODE_X && pressed, isPressing: key => key === KEY_CODE_SPECIAL && special,
      isReleased: () => false, enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn(), equipActions(loadout))
    stage.field = new Field()
    state = { direction: 8 }
    player = new Actor(new EmptyAppearance(), new PlayerRoutine(state), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 140)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function target (x: number, y: number): Actor {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    enemy.position.set(x, y)
    stage.addActor(enemy, 'enemy')
    return enemy
  }
  function cast (sp = false): void {
    pressed = true
    special = sp
    stage.update()
    pressed = special = false
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }

  it.each([1, 2, 3, 4, 6, 7, 8, 9])('向き %i の正面約 80px に垂直に落ち、発射後は術者に追従しない', direction => {
    state.direction = direction
    cast()
    advance(6)
    expect(stage.actorsMap.get('effect')?.[0].hitCircles).toEqual([])
    expect(bolts()).toHaveLength(0)
    advance(1)
    const [dx, dy] = calcMoveXY(direction, 80)
    expect(bolts()).toHaveLength(1)
    expect(bolts()[0]).toMatchObject({ x: 160 + dx, y: 140 + dy, rotation: 0, hitCircles: [] })
    player.position.set(100, 100)
    advance(12)
    expect(bolts()[0]).toMatchObject({ x: 160 + dx, y: 140 + dy, hitCircles: [{ x: 0, y: 0, radius: 16 }] })
    advance(6)
    expect(bolts()[0].hitCircles).toEqual([])
    advance(14)
    expect(bolts()).toHaveLength(0)
  })

  it('壁と手前の敵を飛び越え、20 フレーム目に着弾点の敵だけを 1 回ずつ攻撃する', () => {
    stage.field.walls.push({ x: 128, y: 80, width: 64, height: 16 })
    const near = target(160, 110)
    const left = target(148, 60)
    const right = target(172, 60)
    cast()
    advance(18)
    expect(left.status?.hp).toBe(5)
    advance(1)
    expect(stage.hitStopFrame).toBe(6)
    expect(left.status?.hp).toBe(3)
    advance(6 + 6)
    expect([near.status?.hp, left.status?.hp, right.status?.hp]).toEqual([5, 3, 3])
    expect(left.x).toBeLessThan(148)
    expect(right.x).toBeGreaterThan(172)
  })

  it('命中時の先行入力で必殺技へ繋がる', () => {
    target(160, 60)
    cast()
    advance(19)
    cast(true)
    advance(6)
    expect(state.specialChargeFrames).toBe(20)
  })

  it('必殺技は中央を固定し、外側の 2 本が向かい合ったまま回転して広がる', () => {
    cast(true)
    advance(20 + 19)
    expect(bolts()).toHaveLength(3)
    const [center, left, right] = bolts()
    let radius = 0
    for (let i = 0; i < 36; i++) {
      expect([center.x, center.y]).toEqual([160, 60])
      expect(left.x + right.x).toBeCloseTo(320)
      expect(left.y + right.y).toBeCloseTo(120)
      const distance = Math.hypot(right.x - center.x, right.y - center.y)
      expect(distance).toBeGreaterThan(radius)
      radius = distance
      if (i === 9) expect(right.y).toBeLessThan(center.y)
      if (i === 26) expect(right.y).toBeGreaterThan(center.y)
      advance(1)
    }
    expect(radius).toBeCloseTo(56)
    expect(right.hitCircles).toEqual([])
    advance(14)
    expect(bolts()).toHaveLength(0)
  })

  it('必殺技の 3 本で命中を共有し、壁の先の外周にも攻撃が届く', () => {
    stage.field.walls.push({ x: 128, y: 96, width: 64, height: 16 })
    const center = target(160, 60)
    const outer = target(220, 60)
    cast(true)
    advance(20 + 19)
    expect([center.status?.hp, outer.status?.hp]).toEqual([3, 5])
    const positions = bolts().map(bolt => [bolt.x, bolt.y])
    advance(6)
    expect(bolts().map(bolt => [bolt.x, bolt.y])).toEqual(positions)
    advance(48)
    expect([center.status?.hp, outer.status?.hp]).toEqual([3, 3])
  })

  it('外側の雷が出現通路に出た間は表示と攻撃判定を止め、戻ったら再開する', () => {
    stage.field.playBounds = { left: 0, top: 0, right: 176, bottom: 240 }
    const outside = target(202, 60)
    cast(true)
    advance(20 + 19)
    const right = bolts()[2]
    expect(right.visible).toBe(false)
    expect(right.hitCircles).toEqual([])
    advance(9)
    expect(right.visible).toBe(true)
    expect(right.hitCircles).toHaveLength(1)
    expect(outside.status?.hp).toBe(5)
  })
})
