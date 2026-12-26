import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import type { Dir8State } from '@/game/04/Util'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { BodyAttackRoutine } from '@/game/04/routine/attack/BodyAttackRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { KEY_CODE_A, KEY_CODE_B, Stage } from '@/game/04/stage/Stage'

describe('プレイヤーの攻撃中の被弾', () => {
  let stage: Stage
  let state: Dir8State
  let enemy: Actor
  let pressed: number | undefined

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    state = { direction: 2 }
    const circles = [{ x: 0, y: 0, radius: 12 }]
    stage.addActor(new Actor(new EmptyAppearance(), new PlayerRoutine(state), circles), 'player')
    enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), circles)
    enemy.y = -100
    stage.addActor(enemy, 'enemy')
    stage.addActor(new Actor(new EmptyAppearance(), new BodyAttackRoutine(enemy)), 'enemyShot')
  })
  afterEach(() => stage.dispose())

  function frame (key?: number): void {
    pressed = key
    stage.update()
  }

  it('長剣の振り始めに被弾しても、のけぞり後に攻撃ポーズが出ない', () => {
    frame(KEY_CODE_A)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(1)
    enemy.y = -24
    frame()
    expect(stage.hitStopFrame).toBe(6)
    // ヒットストップ、のけぞり、通常行動に戻った後まで毎フレーム確認する
    for (let i = 0; i < 48; i++) {
      frame()
      expect(state.attacking).toBeFalsy()
      expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    }
    frame(KEY_CODE_B)
    expect(state.attacking).toBe(true)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(1)
  })

  it('攻撃ポーズ中に被弾したら、武器と先行入力も一緒に破棄する', () => {
    frame(KEY_CODE_A)
    for (let i = 0; i < 4; i++) frame()
    expect(state.attacking).toBe(true)
    enemy.y = -24
    frame(KEY_CODE_B)
    expect(state.attacking).toBe(false)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    for (let i = 0; i < 32; i++) frame()
    expect(state.attacking).toBe(false)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
  })
})
