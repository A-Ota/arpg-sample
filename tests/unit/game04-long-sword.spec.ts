import './game04-stage-mocks'
import { Application, Assets, Sprite } from 'pixi.js'
import { ACTION_CATALOG } from '@/game/04/action/Loadout'
import type { ActionContext } from '@/game/04/action/PlayerAction'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { Stage } from '@/game/04/stage/Stage'
import normal from '../../public/images/game/04/attack/long-sword.json'
import special from '../../public/images/game/04/attack/long-sword-sp.json'

describe('長剣のモーションと判定', () => {
  const sword = ACTION_CATALOG.longSword.build(3)
  let stage: Stage
  let ctx: ActionContext
  let weapon: Actor

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    ctx = {
      actor: new Actor(new EmptyAppearance(), new EmptyRoutine()),
      state: { direction: 8 }, readDirection: () => null,
      addMeleeWeapon: actor => { weapon = actor },
      hit: false, cancelable: false, slideSpeed: 0
    }
  })
  afterEach(() => {
    stage.dispose()
    jest.restoreAllMocks()
  })

  // 実素材のコマ名をテクスチャの代わりに使い、実際に Sprite に渡った値を調べる
  function loadSheet (frames: Record<string, unknown>): void {
    const textures = Object.fromEntries(Object.keys(frames).map(name => [name, { label: name }]))
    jest.spyOn(Assets, 'get').mockReturnValueOnce({ textures })
  }

  it.each([false, true])('初撃と返し斬りは絵と判定を一緒に反転する（返し斬り %s）', second => {
    loadSheet(normal.frames)
    const move = second ? sword.followUps?.[0] : sword.run
    if (!move) throw new Error('Lv.3 で返し斬りが使えません')
    const action = move(ctx)
    const sign = second ? -1 : 1
    for (let f = 1; f <= (second ? 30 : 25); f++) {
      expect(action.next().done).toBe(false)
      weapon.update()
      expect(ctx.actor.y).toBe(second ? -5 * Math.min(f, 4) : 0)
      expect(!!ctx.state.attacking).toBe(f >= 5 && f <= 14)
      expect(ctx.cancelable).toBe(f >= 15)
      expect(weapon.exists).toBe(f <= 16)
      if (!weapon.exists) continue
      const blade = weapon.children[0] as Sprite
      expect(blade.texture.label).toBe('idx_' + String(2 * Math.floor((f - 1) / 2)).padStart(3, '0'))
      expect(blade.scale.x).toBe(sign)
      expect(weapon.y).toBe(ctx.actor.y - 6)
      let xs: number[] = []
      if (f >= 6 && f <= 8) xs = [-18]
      if (f >= 9 && f <= 10) xs = [16, 0, -16]
      if (f >= 11 && f <= 13) xs = [18]
      expect(weapon.hitCircles.map(c => c.x)).toEqual(xs.map(x => x * sign))
    }
    expect(action.next().done).toBe(true)
  })

  it('必殺技は踏み込み中に波を広げ、停止してから同じ絵で判定だけを出し直す', () => {
    loadSheet(special.frames)
    ctx.slideSpeed = 3
    if (!sword.special) throw new Error('Lv.3 で突進斬りが使えません')
    const action = sword.special(ctx)
    const counts = [0, 0, 0, 0, 0, 1, 2, 2, 4, 4, 5, 5, 5, 0, 0]
    for (let f = 1; f <= 42; f++) {
      expect(action.next().done).toBe(false)
      weapon.update()
      expect(ctx.slideSpeed).toBe(0)
      expect(ctx.actor.y).toBe(-8 * Math.min(f, 10))
      expect(ctx.state.attacking).toBe(f <= 10)
      expect(ctx.cancelable).toBe(f >= 15)
      expect(weapon.exists).toBe(f <= 25)
      if (!weapon.exists) continue
      const [blade, ...waves] = weapon.children.filter(child => child instanceof Sprite) as Sprite[]
      const index = Math.min(11, 2 * Math.floor((f - 1) / 2))
      expect(blade.texture.label).toBe('idx_' + String(index).padStart(3, '0'))
      const visible = ['wave-start', 'wave-left', 'wave-center', 'wave-right'].filter((_, i) => f >= 7 + i * 2)
      expect(waves.filter(s => s.visible).map(s => s.texture.label)).toEqual(visible)
      expect(weapon.hitCircles).toHaveLength(counts[f - 1] ?? 5)
    }
    expect(action.next().done).toBe(true)
  })
})
