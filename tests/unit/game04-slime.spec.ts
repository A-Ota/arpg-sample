import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { SlimeRoutine } from '@/game/04/routine/actor/SlimeRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { Stage } from '@/game/04/stage/Stage'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'

describe('スライムの追跡', () => {
  let stage: Stage
  let player: Actor
  let slime: Actor
  const state = { direction: 2 }

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    player = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
    player.position.set(240, 120)
    stage.addActor(player, 'player')
    slime = new Actor(new EmptyAppearance(), new SlimeRoutine(state), CHARACTER_HIT_CIRCLES)
    slime.position.set(64, 120)
    stage.addActor(slime, 'enemy')
  })
  afterEach(() => stage.dispose())

  function chaseUntilHit (frames: number): void {
    for (let i = 0; i < frames && player.status?.hp === 10; i++) stage.update()
    expect(player.status?.hp).toBe(9)
    expect(stage.hitStopFrame).toBe(6)
  }

  it('初回から追い続け、プレイヤーが移動すると向きを変え、消えたら止まる', () => {
    for (let i = 0; i < 100; i++) stage.update()
    expect(slime.x).toBeCloseTo(124)
    expect(state.direction).toBe(6)
    player.position.set(124, 40)
    stage.update()
    expect(slime.y).toBeCloseTo(119.4)
    expect(state.direction).toBe(8)
    player.kill()
    stage.update()
    stage.update()
    expect(slime.y).toBeCloseTo(119.4)
    slime.kill()
    stage.update()
    expect(stage.actorsMap.get('enemyShot')).toHaveLength(0)
  })

  it('袋小路では一度プレイヤーから遠ざかって壁を回り込む', () => {
    slime.position.set(120, 120)
    stage.field.walls.push(
      { x: 96, y: 64, width: 64, height: 16 },
      { x: 144, y: 80, width: 16, height: 80 },
      { x: 96, y: 160, width: 64, height: 16 }
    )
    for (let i = 0; i < 100; i++) stage.update()
    expect(slime.x).toBeLessThanOrEqual(84)
    chaseUntilHit(550)
  })

  it('体が通らない幅16pxの隙間を避けて、幅32pxの通路を使う', () => {
    stage.field.walls.push(
      { x: 144, y: 0, width: 16, height: 112 },
      { x: 144, y: 128, width: 16, height: 80 }
    )
    chaseUntilHit(550)
  })

  it('穴に中心を入れずに迂回して体当たりする', () => {
    stage.field.pits.push({ x: 112, y: 64, width: 64, height: 112 })
    stage.field.isPit = ({ x, y }) => x >= 112 && x < 176 && y >= 64 && y < 176
    chaseUntilHit(500)
  })

  it('ほかの敵の当たり判定がマスの端にかかっていても横を通り抜ける', () => {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES)
    enemy.position.set(144, 121)
    stage.addActor(enemy, 'enemy')
    chaseUntilHit(350)
  })

  it('すり抜け中の敵を迂回せず、まっすぐ追跡する', () => {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES)
    enemy.position.set(100, 120)
    enemy.passThroughActors = true
    stage.addActor(enemy, 'enemy')
    for (let i = 0; i < 120; i++) stage.update()
    expect(slime.x).toBeCloseTo(136)
    expect(slime.y).toBe(120)
  })

  it('先着した敵でプレイヤーの足元が塞がっても後続は近づく', () => {
    for (const y of [96, 144]) {
      const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES)
      enemy.position.set(player.x, y)
      stage.addActor(enemy, 'enemy')
    }
    for (let i = 0; i < 120; i++) stage.update()
    expect(slime.x).toBeCloseTo(136)
  })

  it('壁の角に密着したプレイヤーにも届く', () => {
    stage.field.walls.push(
      { x: 224, y: 0, width: 16, height: 240 },
      { x: 0, y: 176, width: 224, height: 16 }
    )
    player.position.set(212, 164)
    chaseUntilHit(300)
  })

  it('通れる道がなくても、プレイヤーが戻れば追跡を再開する', () => {
    stage.field.walls.push({ x: 144, y: 0, width: 16, height: 240 })
    for (let i = 0; i < 30; i++) stage.update()
    expect(slime.x).toBe(64)
    player.position.set(64, 32)
    chaseUntilHit(130)
  })
})
