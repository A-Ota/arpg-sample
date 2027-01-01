import './game04-stage-mocks'
import * as vue from '@vue/composition-api'
import type { Application } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_A, KEY_CODE_PAUSE, KEY_CODE_SPECIAL, KEY_CODE_STEP, Stage } from '@/game/04/stage/Stage'
import useInputManager from '@/game/04/useInputManager'
import { ACTION_CATALOG } from '@/game/04/action/Loadout'

describe('F3 の一時停止と F4 のコマ送り', () => {
  let stage: Stage
  let unmount: () => void

  beforeEach(() => {
    jest.spyOn(vue, 'onMounted').mockImplementation(mount => mount())
    jest.spyOn(vue, 'onUnmounted').mockImplementation(dispose => {
      unmount = () => dispose()
      return dispose
    })
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, useInputManager(jest.fn()), '4', jest.fn())
    stage.field = new Field()
    const player = new Actor(new EmptyAppearance(), new PlayerRoutine({ direction: 8 }), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 160)
    stage.addActor(player, 'player')
  })

  afterEach(() => {
    unmount()
    stage.dispose()
    jest.restoreAllMocks()
  })

  function key (code: number, type = 'keydown', repeat = false): void {
    const event = new KeyboardEvent(type, { repeat })
    Object.defineProperty(event, 'keyCode', { value: code })
    window.dispatchEvent(event)
  }

  function tick (press?: number): void {
    if (press) {
      key(press)
      key(press, 'keyup')
    }
    stage.input.enterUpdate()
    const advanced = stage.update()
    stage.input.leaveUpdate(advanced)
  }

  it('停止中に押した攻撃を最初の 1F だけ受け付け、長押しやキーリピートで進まない', () => {
    stage.slow = true
    tick(KEY_CODE_PAUSE)
    key(KEY_CODE_A)
    tick()
    expect(stage.battle.frameInfo).toMatchObject({ frame: 0, paused: true, slow: true })
    tick(KEY_CODE_STEP)
    key(KEY_CODE_STEP, 'keydown', true)
    tick()
    tick()
    expect(stage.battle.frameInfo).toMatchObject({
      frame: 1, paused: true, action: { motion: 1, total: 25, sprite: 'idx_000', circles: 0 }
    })
    for (let i = 0; i < 5; i++) tick(KEY_CODE_STEP)
    expect(stage.battle.frameInfo?.action).toMatchObject({ motion: 6, sprite: 'idx_004', circles: 1 })
    key(KEY_CODE_A, 'keyup')
    tick(KEY_CODE_PAUSE)
    expect(stage.paused).toBe(false)
    expect(stage.slow).toBe(true)
    expect(stage.battle.frameInfo).toBeNull()
    expect(stage.actionLog?.snapshot().motion).toBe(6)
  })

  it('命中直後から停止残りだけを 1F ずつ減らし、停止中の先行入力で 2 段目に移る', () => {
    stage.actions.A = ACTION_CATALOG.longSword.build(2)
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    enemy.position.set(160, 128)
    stage.addActor(enemy, 'enemy')
    tick(KEY_CODE_PAUSE)
    key(KEY_CODE_A)
    tick(KEY_CODE_STEP)
    key(KEY_CODE_A, 'keyup')
    for (let i = 0; i < 8; i++) tick(KEY_CODE_STEP)
    expect(enemy.status?.hp).toBe(3)
    expect(stage.battle.frameInfo).toMatchObject({
      frame: 9, hitStop: 6, action: { motion: 9, circles: 3, hit: true, cancelable: false }
    })
    key(KEY_CODE_A)
    for (let i = 1; i <= 6; i++) {
      tick(KEY_CODE_STEP)
      tick()
      expect(stage.battle.frameInfo).toMatchObject({ frame: 9 + i, hitStop: 6 - i, action: { motion: 9, sprite: 'idx_008' } })
    }
    for (let i = 0; i < 6; i++) tick(KEY_CODE_STEP)
    expect(stage.battle.frameInfo?.action).toMatchObject({ motion: 15, cancelable: true })
    tick(KEY_CODE_STEP)
    expect(stage.battle.frameInfo?.action).toMatchObject({ motion: 1, total: 30, hit: false })
  })

  it('スタミナを使い切った攻撃では受付時間になってもキャンセル不可と表示する', () => {
    stage.battle.stamina.points = 1
    tick(KEY_CODE_PAUSE)
    key(KEY_CODE_A)
    for (let i = 0; i < 15; i++) tick(KEY_CODE_STEP)
    expect(stage.battle.stamina).toEqual({ points: 14, burnout: true })
    expect(stage.battle.frameInfo?.action).toMatchObject({ motion: 15, cancelable: false })
  })

  it('必殺技の発動停止とスタミナ回復は F4 の回数分だけ進み、槍はモーション 7F 目に現れる', () => {
    stage.actions.A = ACTION_CATALOG.spear.build(3)
    tick(KEY_CODE_PAUSE)
    key(KEY_CODE_SPECIAL)
    key(KEY_CODE_A)
    tick(KEY_CODE_STEP)
    const points = stage.battle.stamina.points
    for (let i = 0; i < 19; i++) {
      tick()
      tick(KEY_CODE_STEP)
    }
    expect(stage.battle.stamina.points).toBe(points + 19)
    expect(stage.battle.frameInfo?.action).toMatchObject({ charging: true, motion: 0 })
    for (let i = 0; i < 6; i++) tick(KEY_CODE_STEP)
    expect(stage.battle.frameInfo?.action?.sprite).toBeUndefined()
    tick(KEY_CODE_STEP)
    expect(stage.battle.frameInfo?.action).toMatchObject({ motion: 7, total: 54, sprite: 'idx_000' })
  })
})
