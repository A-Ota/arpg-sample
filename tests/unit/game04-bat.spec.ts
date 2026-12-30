import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { BatRoutine } from '@/game/04/routine/actor/BatRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { KnockBackRoutine } from '@/game/04/routine/interrupt/KnockBackRoutine'
import { Field } from '@/game/04/stage/Field'
import { Stage } from '@/game/04/stage/Stage'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'

describe('コウモリの飛行と体当たり', () => {
  let stage: Stage
  let player: Actor
  let bat: Actor

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    // 上下の端まで穴が続き、地上の敵は対岸に渡れない
    stage.field.pits.push({ x: 112, y: 0, width: 64, height: stage.field.mapHeight })
    stage.field.isPit = ({ x }) => x >= 112 && x < 176
    player = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
    player.position.set(240, 120)
    stage.addActor(player, 'player')
    bat = new Actor(new EmptyAppearance(), new BatRoutine({ direction: 2 }), CHARACTER_HIT_CIRCLES)
    bat.position.set(64, 120)
    stage.addActor(bat, 'enemy')
  })
  afterEach(() => stage.dispose())

  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }

  it('穴を直進し、対岸のプレイヤーに触れると 1 ダメージを与える', () => {
    advance(120)
    expect(bat.x).toBeCloseTo(136)
    expect(bat.y).toBe(120)
    expect(stage.field.isPit(bat)).toBe(true)
    // 距離 176px から毎フレーム 0.6px 進み、252 フレーム目に体当たりの間合い 25px に入る
    advance(131)
    expect(player.status?.hp).toBe(10)
    advance(1)
    expect(player.status?.hp).toBe(9)
    expect(stage.hitStopFrame).toBe(6)
    advance(6)
    expect(player.status?.hp).toBe(9)
    bat.kill()
    advance(1)
    expect(stage.actorsMap.get('enemyShot')).toHaveLength(0)
  })

  it('ノックバックが穴の上で終わっても落ちずに追跡を再開する', () => {
    bat.position.set(192, 120)
    bat.interrupt(new KnockBackRoutine(player))
    advance(22)
    expect(stage.field.isPit(bat)).toBe(true)
    expect(bat.isInterruptedBy(KnockBackRoutine)).toBe(false)
    expect(bat.holdsPitFall()).toBe(true)
    advance(90)
    expect(player.status?.hp).toBe(9)
  })

  it('飛行中も壁は迂回して追跡する', () => {
    stage.field.walls.push({ x: 96, y: 0, width: 16, height: 160 })
    advance(100)
    expect(bat.y).toBeGreaterThan(160)
    for (let i = 0; i < 400 && player.status?.hp === 10; i++) stage.update()
    expect(player.status?.hp).toBe(9)
  })
})
