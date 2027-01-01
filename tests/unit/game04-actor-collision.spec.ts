import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { BodyAttackRoutine } from '@/game/04/routine/attack/BodyAttackRoutine'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { Field } from '@/game/04/stage/Field'
import { KEY_CODE_B, Stage } from '@/game/04/stage/Stage'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'

describe('Actor の無敵とすり抜け', () => {
  let stage: Stage
  let player: Actor
  let enemy: Actor

  function addCharacter (group: 'player' | 'enemy', x: number): Actor {
    const routine = group === 'player' ? new PlayerRoutine({ direction: 8 }) : new EmptyRoutine()
    const actor = new Actor(new EmptyAppearance(), routine, CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
    actor.position.set(x, 100)
    stage.addActor(actor, group)
    return actor
  }

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    player = addCharacter('player', 50)
    enemy = addCharacter('enemy', 100)
  })
  afterEach(() => stage.dispose())

  it.each([[false, false], [true, false], [false, true], [true, true]])(
    '無敵 %s、すり抜け %s で移動と体当たりの被弾を独立に判定する',
    (invincible, passThroughActors) => {
      player.invincible = invincible
      player.passThroughActors = passThroughActors
      stage.addActor(new Actor(new EmptyAppearance(), new BodyAttackRoutine(enemy)), 'enemyShot')
      expect(player.move(60, 0)).toBe(!passThroughActors)
      expect(player.x).toBe(passThroughActors ? 110 : 76)
      stage.update()
      expect(player.status?.hp).toBe(invincible ? 10 : 9)
      expect(stage.hitStopFrame).toBe(invincible ? 0 : 6)
      expect(player.hitCircles).toBe(CHARACTER_HIT_CIRCLES)
    }
  )

  it('無敵の敵には命中を記録せず、解除後に同じナイフが当たる', () => {
    player.invincible = true
    enemy.invincible = true
    enemy.position.set(50, 76)
    stage.input.isPressed = key => key === KEY_CODE_B
    stage.update()
    stage.input.isPressed = stage.input.isPressing = () => false
    const [knife] = stage.actorsMap.get('playerShot') ?? []
    const onHit = jest.spyOn(enemy, 'hit')
    for (let i = 1; i < 7; i++) stage.update()
    expect(knife.hitCircles).toHaveLength(1)
    expect(onHit).not.toHaveBeenCalled()
    expect(enemy.status?.hp).toBe(10)
    expect(stage.actorsMap.get('effect')).toHaveLength(0)
    enemy.invincible = false
    stage.update()
    expect(onHit).toHaveBeenCalledTimes(1)
    expect(enemy.status?.hp).toBe(9)
  })

  it('すり抜け中の相手を通過しても壁で止まり、解除すると再び相手に止められる', () => {
    stage.field.walls.push({ x: 160, y: 80, width: 16, height: 40 })
    enemy.passThroughActors = true
    expect(player.move(120, 0)).toBe(true)
    expect(player.x).toBe(148)
    enemy.passThroughActors = false
    expect(player.move(-100, 0)).toBe(true)
    expect(player.x).toBe(124)
  })
})
