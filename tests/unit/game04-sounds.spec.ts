import './game04-stage-mocks'
import { sound } from '@pixi/sound'
import type { Application } from 'pixi.js'
import { equipActions, initialLoadout } from '@/game/04/action/Loadout'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { SlimeRoutine } from '@/game/04/routine/actor/SlimeRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { KEY_CODE_A, KEY_CODE_B, Stage } from '@/game/04/stage/Stage'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'

describe('ステージの効果音', () => {
  let stage: Stage
  let pressed: number | undefined

  beforeEach(() => {
    jest.clearAllMocks()
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    const loadout = initialLoadout()
    loadout.levels.largeSword = 1
    loadout.slots.B = 'largeSword'
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn(), equipActions(loadout))
    stage.field = new Field()
    const player = new Actor(new EmptyAppearance(), new PlayerRoutine({ direction: 8 }), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 160)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function advance (frames: number, key?: number): void {
    pressed = key
    for (let i = 0; i < frames; i++) {
      stage.update()
      pressed = undefined
    }
  }

  it('スライムの体当たりはヒットストップ中に鳴り続けない', () => {
    const slime = new Actor(new EmptyAppearance(), new SlimeRoutine({ direction: 2 }), CHARACTER_HIT_CIRCLES)
    slime.position.set(160, 136)
    stage.addActor(slime, 'enemy')
    advance(7)
    expect(sound.play).toHaveBeenCalledTimes(1)
    expect(sound.play).toHaveBeenCalledWith('game04-impact', expect.anything())
  })

  it.each([[KEY_CODE_A, 9], [KEY_CODE_B, 15]])('剣で同時に 2 体斬っても斬撃音は 1 回（キー %i、%i フレーム目）', (key, hitFrame) => {
    const enemies = [128, 129].map(y => {
      const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
      enemy.position.set(160, y)
      stage.addActor(enemy, 'enemy')
      return enemy
    })
    advance(hitFrame - 1, key)
    expect(sound.play).not.toHaveBeenCalled()
    advance(1)
    expect(sound.play).toHaveBeenCalledTimes(1)
    advance(30)
    for (const enemy of enemies) expect(enemy.status?.hp).toBeLessThan(5)
    expect(sound.play).toHaveBeenCalledTimes(1)
    expect(sound.play).toHaveBeenCalledWith('game04-slash', expect.anything())
  })

  it('空振りと壁への接触では鳴らさない', () => {
    advance(40, KEY_CODE_A)
    stage.field.walls.push({ x: 180, y: 118, width: 16, height: 16 })
    advance(10, KEY_CODE_A)
    expect(stage.actorsMap.get('effect')).toHaveLength(1)
    expect(sound.play).not.toHaveBeenCalled()
  })

  it('クリア表示開始時だけ鳴らし、手動クリアが重なっても繰り返さない', () => {
    stage.master.isClear = () => true
    advance(1)
    expect(sound.play).toHaveBeenCalledWith('game04-stage-clear', expect.anything())
    stage.markCleared()
    advance(110)
    expect(stage.onClear).toHaveBeenCalledTimes(1)
    expect(sound.play).toHaveBeenCalledTimes(1)
  })
})
