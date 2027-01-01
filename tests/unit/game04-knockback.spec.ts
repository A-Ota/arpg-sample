import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { KnockBackRoutine } from '@/game/04/routine/interrupt/KnockBackRoutine'
import { KEY_CODE_B, Stage } from '@/game/04/stage/Stage'
import { Field } from '@/game/04/stage/Field'
import type { InputManager } from '@/game/04/useInputManager'

describe('壁際のノックバック', () => {
  let stage: Stage
  let player: Actor
  function add (group: 'player' | 'enemy', x: number, y = 50): Actor {
    const routine = group === 'player' ? new PlayerRoutine({ direction: 6 }) : new EmptyRoutine()
    const actor = new Actor(new EmptyAppearance(), routine, [{ x: 0, y: 0, radius: 12 }])
    actor.x = x
    actor.y = y
    stage.addActor(actor, group)
    return actor
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }
  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    const input: InputManager = {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }
    stage = new Stage(app, input, '4', jest.fn())
    stage.field = new Field()
    stage.field.walls.push({ x: 100, y: 0, width: 16, height: 200 })
    player = add('player', 50)
  })
  afterEach(() => stage.dispose())

  it('壁に密着していると、ヒットストップと準備が明けてから全量がプレイヤーに返る', () => {
    const enemy = add('enemy', 88)
    enemy.interrupt(new KnockBackRoutine(player))
    stage.hitStop(6)
    advance(6 + 5)
    expect(player.x).toBe(50)
    advance(1)
    expect(player.x).toBe(46)
    advance(16)
    expect(player.x).toBeCloseTo(50 - 4 * (1 - 0.85 ** 16) / 0.15)
    expect(enemy.x).toBe(88)
  })

  it('壁まであと5pxなら、2フレーム目の3.4pxのうち1pxだけ敵が動き、残りを返す', () => {
    const enemy = add('enemy', 83)
    enemy.interrupt(new KnockBackRoutine(player))
    advance(5 + 1)
    expect([enemy.x, player.x]).toEqual([87, 50])
    advance(1)
    expect(enemy.x).toBe(88)
    expect(player.x).toBeCloseTo(47.6)
    advance(1)
    expect(player.x).toBeCloseTo(47.6 - 4 * 0.85 ** 2)
  })

  it('同時に2体が壁に当たると、壁に沿って動けた分を除いたベクトルの平均が返る', () => {
    const a = add('enemy', 88, 32)
    const b = add('enemy', 87, 68)
    a.interrupt(new KnockBackRoutine(player))
    b.interrupt(new KnockBackRoutine(player))
    advance(5 + 1)
    const ax = 4 * 38 / Math.hypot(38, 18)
    const bx = 4 * 37 / Math.hypot(37, 18)
    expect(player.x).toBeCloseTo(50 - (ax + bx - 1) / 2)
    expect(player.y).toBe(50)
    expect(a.y).toBeLessThan(32)
    expect(b.y).toBeGreaterThan(68)
  })

  it('壁に当たらず進めた敵は平均に含めない', () => {
    const blocked = add('enemy', 88)
    const free = add('enemy', 50, 80)
    blocked.interrupt(new KnockBackRoutine(player))
    free.interrupt(new KnockBackRoutine(player))
    advance(5 + 1)
    expect([player.x, player.y]).toEqual([46, 50])
    expect(free.y).toBe(84)
  })

  it('反動でプレイヤーが動いたフレームに武器も追従する', () => {
    const enemy = add('enemy', 88)
    enemy.interrupt(new KnockBackRoutine(player))
    stage.input.isPressed = key => key === KEY_CODE_B
    stage.update()
    stage.input.isPressed = stage.input.isPressing = () => false
    const [knife] = stage.actorsMap.get('playerShot') ?? []
    advance(4)
    const offset = knife.x - player.x
    advance(1)
    expect(player.x).toBe(46)
    expect(knife.x - player.x).toBeCloseTo(offset)
  })

  it('反動を適用できなかったフレームの値を次に持ち越さない', () => {
    const enemy = add('enemy', 88)
    enemy.interrupt(new KnockBackRoutine(player))
    const circles = player.hitCircles
    player.hitCircles = []
    advance(5 + 1)
    expect(player.x).toBe(50)
    player.hitCircles = circles
    advance(1)
    expect(player.x).toBeCloseTo(50 - 4 * 0.85)
  })

  it('被弾したプレイヤーが壁に当たっても反動は発生しない', () => {
    player.x = 88
    const enemy = add('enemy', 50)
    player.interrupt(new KnockBackRoutine(enemy))
    advance(5 + 16)
    expect([player.x, enemy.x]).toEqual([88, 50])
  })

  it('他の敵に止められた分は返さない', () => {
    stage.field.walls = []
    const enemy = add('enemy', 80)
    add('enemy', 105)
    enemy.interrupt(new KnockBackRoutine(player))
    advance(5 + 16)
    expect(enemy.x).toBe(81)
    expect(player.x).toBe(50)
  })

  it('プレイヤーも壁を越えず、反動を敵に跳ね返さない', () => {
    stage.field.walls.push({ x: 20, y: 0, width: 16, height: 200 })
    const enemy = add('enemy', 88)
    enemy.interrupt(new KnockBackRoutine(player, 'weak'))
    advance(5 + 12)
    expect([player.x, enemy.x]).toEqual([48, 88])
  })
})
