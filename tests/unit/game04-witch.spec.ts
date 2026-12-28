import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { WitchRoutine } from '@/game/04/routine/actor/WitchRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { DamagedRoutine } from '@/game/04/routine/interrupt/DamagedRoutine'
import { KnockBackRoutine } from '@/game/04/routine/interrupt/KnockBackRoutine'
import { PitFallRoutine } from '@/game/04/routine/interrupt/PitFallRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { Stage } from '@/game/04/stage/Stage'
import type { Dir8State } from '@/game/04/Util'

describe('ウィッチ', () => {
  let stage: Stage
  let player: Actor
  let witch: Actor
  let state: Dir8State
  const shots = () => stage.actorsMap.get('enemyShot') ?? []
  const effects = () => stage.actorsMap.get('effect') ?? []

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    player = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
    player.position.set(260, 120)
    stage.addActor(player, 'player')
    state = { direction: 2 }
    witch = new Actor(new EmptyAppearance(), new WitchRoutine(state), CHARACTER_HIT_CIRCLES)
    witch.position.set(80, 120)
    stage.addActor(witch, 'enemy')
  })
  afterEach(() => stage.dispose())

  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }

  it('遠ければ追跡し、間合いに入ると杖を16フレーム振り、硬直と待ち時間の後に再度撃つ', () => {
    player.invincible = true
    player.x += 16
    advance(20)
    expect(witch.x).toBeCloseTo(96)
    expect(effects()).toHaveLength(0)
    advance(1)
    expect(state).toMatchObject({ direction: 6, attacking: true })
    expect(effects()[0]).toMatchObject({ hitCircles: [] })
    expect(effects()[0].x).toBeCloseTo(witch.x + 4)
    advance(15)
    expect(effects()).toHaveLength(1)
    advance(1)
    expect(effects()).toHaveLength(0)
    expect(state.attacking).toBe(false)
    advance(73)
    expect(effects()).toHaveLength(0)
    advance(1)
    expect(effects()).toHaveLength(1)
  })

  it('8フレーム目の位置を8方向に丸めずに狙い、発射後は曲がらない', () => {
    advance(7)
    expect(shots()).toHaveLength(0)
    player.position.set(176, 160)
    advance(1)
    expect(shots()).toHaveLength(1)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    const shot = shots()[0]
    const speed = 4 * 2 / 3
    expect(shot.x).toBeCloseTo(witch.x + (10 + speed) * 12 / 13)
    expect(shot.y).toBeCloseTo(witch.y + (10 + speed) * 5 / 13)
    player.y = 60
    advance(5)
    expect(shot.x).toBeCloseTo(witch.x + (10 + speed * 6) * 12 / 13)
    expect(shot.y).toBeCloseTo(witch.y + (10 + speed * 6) * 5 / 13)
  })

  it('味方を通り抜けて180px先のプレイヤーに命中し、コンボに加算しない', () => {
    const recordHit = jest.spyOn(stage.comboSystem, 'recordHit')
    const ally = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    ally.position.set(132, 120)
    stage.addActor(ally, 'enemy')
    // 杖先の10pxと判定の半径8px・12pxを除いた150pxを、57フレーム目に超える
    advance(7 + 56)
    expect(player.status?.hp).toBe(10)
    advance(1)
    expect(ally.status?.hp).toBe(5)
    expect(player.status?.hp).toBe(8)
    expect(shots()).toHaveLength(0)
    expect(recordHit).not.toHaveBeenCalled()
    expect(stage.hitStopFrame).toBe(6)
    advance(6 + 5 + 1)
    expect(player.x).toBeCloseTo(264)
  })

  it('振り始めの被弾で杖と攻撃を中断し、のけぞり後も中断した弾は出さない', () => {
    advance(6)
    witch.interrupt(new DamagedRoutine(1))
    witch.hit(player)
    advance(30)
    expect(state.attacking).toBe(false)
    expect(effects()).toHaveLength(0)
    expect(shots()).toHaveLength(0)
  })

  it('プレイヤーに背を向けて離れ、進路にある穴にはそのまま落ちる', () => {
    player.position.set(120, 150)
    stage.field.isPit = point => point.x < 79
    advance(1)
    expect(state.direction).toBe(7)
    expect(witch.x).toBeCloseTo(80 - 0.8 * 4 / 5)
    expect(witch.y).toBeCloseTo(120 - 0.8 * 3 / 5)
    advance(1)
    expect(witch.isInterruptedBy(PitFallRoutine)).toBe(true)
    advance(41)
    expect(witch.exists).toBe(false)
  })

  it('180pxまで離れたらプレイヤーに向き直り、プレイヤーが消えたら発射しない', () => {
    player.x -= 32
    advance(40)
    expect(state.direction).toBe(4)
    expect(witch.x).toBeCloseTo(player.x - 180)
    advance(1)
    expect(state).toMatchObject({ direction: 6, attacking: true })
    player.kill()
    advance(10)
    expect(shots()).toHaveLength(0)
  })

  it('プレイヤーが近くても通路から入り、後退もノックバックも境界で止まる', () => {
    stage.field.playBounds = { left: 32, right: 288, top: 16, bottom: 224 }
    witch.position.set(12, 120)
    player.position.set(98, 120)
    advance(35)
    expect(witch.x).toBeGreaterThan(32)
    expect(witch.x).toBeLessThan(44)
    expect(effects()).toHaveLength(0)
    advance(18)
    expect(witch.x).toBeCloseTo(44)
    expect(shots()).toHaveLength(1)
    witch.interrupt(new KnockBackRoutine(player))
    advance(30)
    expect(witch.x).toBeCloseTo(44)
  })

  it('入口の正面にプレイヤーが立っていても横を通って入場する', () => {
    stage.field.playBounds = { left: 32, right: 288, top: 16, bottom: 224 }
    witch.position.set(12, 120)
    player.position.set(44, 120)
    advance(120)
    expect(witch.x).toBeGreaterThanOrEqual(44)
    expect(Math.hypot(witch.x - player.x, witch.y - player.y)).toBeGreaterThanOrEqual(24)
  })
})
