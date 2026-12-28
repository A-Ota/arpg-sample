import './game04-stage-mocks'
import { Application, Text } from 'pixi.js'
import { calcMoveXY, Dir8State } from '@/game/04/Util'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_A, KEY_CODE_B, KEY_CODE_SPECIAL, Stage } from '@/game/04/stage/Stage'

describe('ナイフの連撃と投げナイフ', () => {
  let stage: Stage
  let state: Dir8State
  let player: Actor
  let pressed: number | undefined
  let special: boolean

  beforeEach(() => {
    jest.clearAllMocks()
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: key => key === KEY_CODE_SPECIAL && special,
      isReleased: () => false, enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    state = { direction: 8 }
    player = new Actor(new EmptyAppearance(), new PlayerRoutine(state), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 160)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function target (distance: number): Actor {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    enemy.position.set(player.x, player.y - distance)
    stage.addActor(enemy, 'enemy')
    return enemy
  }
  function frame (key?: number, holdSpecial = false): void {
    pressed = key
    special = holdSpecial
    stage.update()
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) frame()
  }
  function shots (): Actor[] {
    return stage.actorsMap.get('playerShot') ?? []
  }

  it('ヒットストップ中の先行入力で 2 撃目に踏み込み、必殺技の 2 本まで同じ敵に 4HIT する', () => {
    const enemy = target(32)
    frame(KEY_CODE_B)
    advance(6)
    expect(enemy.status?.hp).toBe(4)
    expect(stage.hitStopFrame).toBe(6)
    frame(KEY_CODE_B)
    advance(7)
    expect(player.y).toBe(160)
    frame()
    expect(player.y).toBe(157)
    advance(6)
    expect(enemy.status?.hp).toBe(3)
    frame(KEY_CODE_B, true)
    advance(8)
    expect(state.specialChargeFrames).toBe(20)
    advance(42)
    expect(enemy.status?.hp).toBe(1)
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '4HIT' }))
    expect(shots()).toHaveLength(0)
  })

  it('1 撃目の命中から直接必殺技に繋がる', () => {
    target(32)
    frame(KEY_CODE_B)
    advance(6)
    frame(KEY_CODE_B, true)
    advance(8)
    expect(state.specialChargeFrames).toBe(20)
    expect(shots()).toHaveLength(0)
  })

  it('空振りでは先行入力した 2 撃目が出ない', () => {
    frame(KEY_CODE_B)
    advance(6)
    frame(KEY_CODE_B)
    advance(10)
    expect(player.y).toBe(160)
    expect(shots()).toHaveLength(0)
  })

  it('通常の 3 撃目にはキャンセルできない', () => {
    const enemy = target(32)
    frame(KEY_CODE_B)
    advance(6)
    frame(KEY_CODE_B)
    advance(14)
    expect(enemy.status?.hp).toBe(3)
    frame(KEY_CODE_B)
    advance(15)
    expect(enemy.status?.hp).toBe(3)
    expect(shots()).toHaveLength(0)
  })

  it.each([1, 2, 3, 4, 6, 7, 8, 9])('向き %i で 20 フレーム停止後、左右にずらした 2 本を 6 フレーム差で投げる', direction => {
    // どの方向でも射程内にマップ端が来ないようにする
    stage.field.mapWidth = stage.field.mapHeight = 640
    player.position.set(320, 320)
    state.direction = direction
    const [dx, dy] = calcMoveXY(direction, 1)
    frame(KEY_CODE_B, true)
    advance(19)
    expect(shots()).toHaveLength(0)
    frame()
    expect(shots()).toHaveLength(1)
    expect(player.invincible).toBe(true)
    advance(5)
    expect(shots()).toHaveLength(1)
    frame()
    expect(shots()).toHaveLength(2)
    shots().forEach((shot, i) => {
      const distance = i === 0 ? 42 : 6
      const offset = i === 0 ? -4 : 4
      expect(shot.x).toBeCloseTo(player.x + dx * distance - dy * offset)
      expect(shot.y).toBeCloseTo(player.y + dy * distance + dx * offset)
      expect(shot.rotation).toBeCloseTo(Math.atan2(dx, -dy))
    })
    advance(14)
    expect(player.invincible).toBe(false)
    expect(state.attacking).toBe(false)
    expect(shots()).toHaveLength(2)
    advance(26)
    expect(shots()).toHaveLength(0)
  })

  it('それぞれ最初に当たった敵で消え、奥の敵には当たらない', () => {
    const first = target(78)
    const second = target(115)
    frame(KEY_CODE_B, true)
    advance(60)
    expect(first.status?.hp).toBe(3)
    expect(second.status?.hp).toBe(5)
    expect(shots()).toHaveLength(0)
  })

  it('壁に当たったら消え、壁越しに命中しない', () => {
    stage.field.walls.push({ x: 144, y: 112, width: 32, height: 16 })
    const enemy = target(72)
    frame(KEY_CODE_B, true)
    advance(36)
    expect(shots()).toHaveLength(0)
    expect(enemy.status?.hp).toBe(5)
  })

  it('プレイ範囲の端で消え、画面外の増援まで飛んでいかない', () => {
    stage.field.playBounds = { left: 0, top: 120, right: 320, bottom: 240 }
    const enemy = target(72)
    frame(KEY_CODE_B, true)
    advance(36)
    expect(shots()).toHaveLength(0)
    expect(enemy.status?.hp).toBe(5)
  })

  it('長剣の必殺技も発動停止後に踏み込み、終了時に元の無敵状態へ戻る', () => {
    player.invincible = true
    frame(KEY_CODE_A, true)
    advance(19)
    expect(shots()).toHaveLength(0)
    frame()
    expect(shots()).toHaveLength(1)
    expect(player.y).toBe(152)
    advance(30)
    expect(player.invincible).toBe(true)
    expect(shots()).toHaveLength(0)
  })
})
