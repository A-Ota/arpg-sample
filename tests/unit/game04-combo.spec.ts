import './game04-stage-mocks'
import { Application, Text } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { ACTION_CATALOG } from '@/game/04/action/Loadout'
import { Field } from '@/game/04/stage/Field'
import { Stage } from '@/game/04/stage/Stage'

describe('敵の頭上の連続ヒット数', () => {
  let stage: Stage
  let player: Actor
  let enemy: Actor

  function addEnemy (x: number): Actor {
    const target = new Actor(new EmptyAppearance(), new EmptyRoutine(), [{ x: 0, y: 0, radius: 12 }])
    target.position.set(x, 100)
    stage.addActor(target, 'enemy')
    return target
  }

  beforeEach(() => {
    jest.clearAllMocks()
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    player = new Actor(new EmptyAppearance(), new EmptyRoutine())
    stage.addActor(player, 'player')
    enemy = addEnemy(100)
  })
  afterEach(() => stage.dispose())

  function hit (target: Actor, weapon: 'longSword' | 'knife' = 'longSword'): void {
    let shot!: Actor
    const action = ACTION_CATALOG[weapon].build(1).run({
      actor: player, state: { direction: 6 }, readDirection: () => null,
      addMeleeWeapon: actor => { shot = actor },
      hit: false, cancelable: false, slideSpeed: 0
    })
    action.next()
    shot.hitCircles = [{ x: 0, y: 0, radius: 6 }]
    shot.position.set(target.x - 12, target.y)
    // 同じ一振りの判定が残っていても、1 回だけ数える
    shot.hit(target)
    shot.hit(target)
    action.return()
  }

  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }

  it('初撃には出さず、敵ごとに武器をまたいで 2HIT、3HIT と数える', () => {
    const other = addEnemy(180)
    hit(enemy)
    hit(other)
    expect(Text).not.toHaveBeenCalled()
    hit(enemy, 'knife')
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '2HIT' }))
    hit(enemy)
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '3HIT' }))
    hit(other)
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '2HIT' }))
    advance(1)
    expect(stage.actorsMap.get('ui')).toHaveLength(2)
  })

  it('ヒットストップ中も浮かんで消え、のけぞりが続く間は次のヒットに引き継ぐ', () => {
    stage.field.x = -20
    hit(enemy)
    hit(enemy)
    const [label] = stage.actorsMap.get('ui') ?? []
    expect(label.x).toBe(80)
    const startY = label.y
    expect(startY).toBeLessThan(enemy.y)
    stage.hitStop(24)
    advance(20)
    expect(label.y).toBeLessThan(startY)
    expect(label.alpha).toBeCloseTo(0.5)
    advance(4)
    expect(stage.actorsMap.get('ui')).toHaveLength(0)
    hit(enemy)
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '3HIT' }))
  })

  it('ナイフののけぞりが切れた後は初撃から数え直す', () => {
    hit(enemy, 'knife')
    advance(6 + 18 + 1)
    hit(enemy)
    expect(Text).not.toHaveBeenCalled()
  })

  it('複数の敵を攻撃すると最後の敵ののけぞりが解けるまでスタミナ回復を止める', () => {
    const { stamina, combo } = stage.battle
    stamina.points = 100
    hit(enemy, 'knife')
    hit(addEnemy(200))
    advance(6 + 18 + 1)
    expect(combo.active).toBe(true)
    expect(stamina.points).toBe(100)
    advance(6)
    expect(combo.active).toBe(false)
    expect(stamina.points).toBe(100)
    advance(1)
    expect(stamina.points).toBe(101)
  })
})
