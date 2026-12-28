import './game04-stage-mocks'
import { equipActions, initialLoadout } from '@/game/04/action/Loadout'
import type { Application } from 'pixi.js'
import { circleTouchesRect, Dir8State, findWallContact } from '@/game/04/Util'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_A, KEY_CODE_B, KEY_CODE_LEFT, KEY_CODE_SPECIAL, Stage } from '@/game/04/stage/Stage'

describe('近接武器と壁の接触', () => {
  let stage: Stage
  let player: Actor
  let state: Dir8State
  let pressed: number | undefined
  let held: number | undefined

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    held = undefined
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: key => key === held, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    state = { direction: 8 }
    const loadout = initialLoadout()
    loadout.levels.longSword = loadout.levels.knife = 3
    player = new Actor(new EmptyAppearance(), new PlayerRoutine(state, equipActions(loadout)), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 160)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function target (x: number, y: number): Actor {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    enemy.position.set(x, y)
    stage.addActor(enemy, 'enemy')
    return enemy
  }
  function frame (key?: number): void {
    pressed = key
    stage.update()
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) frame()
  }
  function marks (): number[][] {
    return (stage.actorsMap.get('effect') ?? []).map(mark => [mark.x, mark.y])
  }

  it('壁の辺と角への接触を含み、円を囲む四角だけが重なる場合は弾かない', () => {
    const wall = { x: 16, y: 16, width: 16, height: 16 }
    expect(circleTouchesRect({ x: 37, y: 24, radius: 5 }, wall)).toBe(true)
    expect(circleTouchesRect({ x: 13, y: 12, radius: 5 }, wall)).toBe(true)
    expect(circleTouchesRect({ x: 12, y: 12, radius: 5 }, wall)).toBe(false)
  })

  it('壁の角にかすったら角に、円の中心が壁の中に入ったら手前の面にマークを置く', () => {
    const wall = { x: 16, y: 16, width: 16, height: 16 }
    const origin = { x: 8, y: 8 }
    expect(findWallContact(origin, [{ x: 13, y: 12, radius: 5 }], [wall])).toEqual({ x: 16, y: 16 })
    expect(findWallContact(origin, [{ x: 26, y: 20, radius: 5 }], [wall])).toEqual({ x: 20, y: 16 })
  })

  it('長剣の右端が壁に触れたら、同フレームに中央の円と重なる敵にも当たらない', () => {
    const enemy = target(160, 128)
    const hit = jest.spyOn(enemy, 'hit')
    // 右端の円が壁 2 枚の継ぎ目に触れても、ヒットマークは 1 つだけ
    stage.field.walls.push({ x: 180, y: 118, width: 16, height: 16 }, { x: 180, y: 134, width: 16, height: 16 })
    frame(KEY_CODE_A)
    advance(7)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(1)
    expect(marks()).toEqual([])
    frame()
    expect(marks()).toEqual([[180, 136]])
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    expect(hit).not.toHaveBeenCalled()
    expect(enemy.status?.hp).toBe(5)
    expect(stage.hitStopFrame).toBe(0)
    expect(state.attacking).toBe(false)
  })

  it('右向きのナイフも壁を優先し、次の 16 フレームだけ操作を止めて攻撃予約を残さない', () => {
    state.direction = 6
    const enemy = target(185, 144)
    stage.field.walls.push({ x: 184, y: 157, width: 16, height: 16 })
    frame(KEY_CODE_B)
    advance(5)
    frame(KEY_CODE_B)
    expect(enemy.status?.hp).toBe(5)
    expect(marks()).toEqual([[184, 160]])
    expect(stage.hitStopFrame).toBe(0)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    const update = jest.spyOn(enemy, 'update')
    held = KEY_CODE_LEFT
    advance(15)
    frame(KEY_CODE_A)
    expect(update).toHaveBeenCalledTimes(16)
    expect(player.x).toBe(160)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    frame()
    expect(player.x).toBe(158.5)
  })

  it('長剣が先に敵に当たっていても、振り途中で壁に触れたら必殺技の予約を破棄する', () => {
    const enemy = target(142, 132)
    stage.field.walls.push({ x: 180, y: 128, width: 16, height: 16 })
    frame(KEY_CODE_A)
    advance(5)
    expect(enemy.status?.hp).toBe(3)
    held = KEY_CODE_SPECIAL
    frame(KEY_CODE_B)
    advance(8)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    held = KEY_CODE_LEFT
    advance(17)
    expect(player.x).toBe(158.5)
    expect(state.specialChargeFrames).toBeFalsy()
  })

  it('敵がいなくても長剣の必殺技が壁に弾かれた瞬間に無敵が解ける', () => {
    stage.field.walls.push({ x: 136, y: 96, width: 16, height: 16 })
    held = KEY_CODE_SPECIAL
    frame(KEY_CODE_A)
    advance(24)
    expect(player.invincible).toBe(true)
    frame()
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    expect(player.invincible).toBe(false)
    expect(state.attacking).toBe(false)
  })

  it('突進中に振り始め側の波が壁に当たったら、無敵が解け、その場で止まる', () => {
    stage.field.walls.push({ x: 120, y: 48, width: 16, height: 16 })
    held = KEY_CODE_SPECIAL
    frame(KEY_CODE_A)
    advance(27)
    expect(player.invincible).toBe(true)
    expect(player.y).toBe(96)
    frame()
    expect(player.y).toBe(88)
    expect(player.passThroughActors).toBe(false)
    expect(player.invincible).toBe(false)
    expect(state.attacking).toBe(false)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    advance(16)
    expect(player.y).toBe(88)
  })

  it('投げナイフは 1 本目が壁に消えても 2 本目を投げ、通常の硬直時間を保つ', () => {
    stage.field.walls.push({ x: 144, y: 112, width: 32, height: 16 })
    held = KEY_CODE_SPECIAL
    frame(KEY_CODE_B)
    advance(25)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    expect(marks()).toEqual([[156, 128]])
    expect(stage.hitStopFrame).toBe(0)
    frame()
    expect(stage.actorsMap.get('playerShot')).toHaveLength(1)
    held = KEY_CODE_LEFT
    advance(4)
    expect(marks()).toEqual([[156, 128], [164, 128]])
    expect(stage.hitStopFrame).toBe(0)
    advance(17)
    expect(marks()).toEqual([])
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    expect(player.x).toBe(160)
    frame()
    expect(player.x).toBe(158.5)
  })
})
