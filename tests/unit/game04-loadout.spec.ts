import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { loadDebugLoadout, saveDebugLoadout } from '@/game/04/action/DebugLoadout'
import { ACTION_CATALOG, ACTION_IDS, actionResources, assignAction, buyAction, equipActions, initialLoadout, maxOutActions } from '@/game/04/action/Loadout'
import type { EquippedActions } from '@/game/04/action/PlayerAction'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { DamagedRoutine } from '@/game/04/routine/interrupt/DamagedRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_A, KEY_CODE_B, KEY_CODE_SPECIAL, KEY_CODE_X, KEY_CODE_Y, Stage } from '@/game/04/stage/Stage'
import type { Dir8State } from '@/game/04/Util'

describe('武装の所持と割り当て', () => {
  it('全行動を最大レベルで取得しても配置と空き枠を保ち、次のプレイには持ち越さない', () => {
    const loadout = initialLoadout()
    assignAction(loadout, 'B', 'longSword')
    assignAction(loadout, 'X', null)
    maxOutActions(loadout)
    expect(loadout.slots).toEqual({ A: 'knife', B: 'longSword', X: null, Y: 'dash' })
    for (const id of ACTION_IDS) expect(loadout.levels[id]).toBe(ACTION_CATALOG[id].levels.length)
    assignAction(loadout, 'X', 'fireball')
    expect(equipActions(loadout).X?.special).toBeDefined()
    expect(initialLoadout().levels.fireball).toBeUndefined()
  })

  it('未入手の武装は選べず、購入後は交換・取り外し・空き枠への装備ができる', () => {
    const loadout = initialLoadout()
    const run = { gold: 100, loadout }
    assignAction(loadout, 'A', 'backStep')
    expect(loadout.slots.A).toBe('longSword')
    expect(buyAction(run, 'backStep')).toBe(true)
    expect(run.gold).toBe(0)
    assignAction(loadout, 'A', 'backStep')
    assignAction(loadout, 'X', 'backStep')
    expect(loadout.slots).toEqual({ A: 'jump', B: 'knife', X: 'backStep', Y: 'dash' })
    assignAction(loadout, 'X', null)
    expect(equipActions(loadout).X).toBeNull()
    assignAction(loadout, 'X', 'longSword')
    expect(loadout.slots.X).toBe('longSword')
    expect(initialLoadout().levels.backStep).toBeUndefined()
  })

  it('残金不足と最大レベルでは購入できず、未装備・未解放の素材は読み込まない', () => {
    const run = { gold: 99, loadout: initialLoadout() }
    const urls = () => actionResources(equipActions(run.loadout)).map(r => typeof r === 'string' ? r : r.src)
    expect(buyAction(run, 'knife')).toBe(false)
    expect(run.gold).toBe(99)
    expect(urls()).toHaveLength(2)
    run.gold = 300
    expect(buyAction(run, 'knife')).toBe(true)
    expect(urls()).toHaveLength(2)
    expect(buyAction(run, 'knife')).toBe(true)
    expect(urls()).toContain('/arpg-sample/images/game/04/attack/knife-throw.png')
    expect(buyAction(run, 'knife')).toBe(false)
    expect(run.gold).toBe(100)
    assignAction(run.loadout, 'B', null)
    expect(urls()).toEqual(['/arpg-sample/images/game/04/attack/long-sword.json'])
  })
})

describe('デバッグ時の装備の保存', () => {
  afterEach(() => localStorage.removeItem('game/04/debugLoadout'))

  it('武装の入れ替え・空き枠・所持レベルを復元し、再スタート時の初期装備で上書きできる', () => {
    const loadout = initialLoadout()
    maxOutActions(loadout)
    assignAction(loadout, 'X', 'longSword')
    assignAction(loadout, 'A', 'fireball')
    assignAction(loadout, 'B', null)
    saveDebugLoadout(loadout)
    const restored = loadDebugLoadout() ?? initialLoadout()
    expect(restored).toEqual(loadout)
    expect(equipActions(restored).A?.special).toBeDefined()

    saveDebugLoadout(initialLoadout())
    expect(loadDebugLoadout()).toEqual(initialLoadout())
  })

  it('壊れたデータや廃止した武装・範囲外のレベルを使わない', () => {
    localStorage.setItem('game/04/debugLoadout', '{')
    expect(loadDebugLoadout()).toBeNull()
    localStorage.setItem('game/04/debugLoadout', JSON.stringify({
      slots: { A: 'oldSword', B: 'fireball', X: null, Y: 'dash' },
      levels: { oldSword: 1, fireball: 99, dash: 2 }
    }))
    const restored = loadDebugLoadout()
    expect(restored?.slots).toEqual({ A: 'longSword', B: 'knife', X: null, Y: 'dash' })
    expect(restored?.levels).toEqual({ ...initialLoadout().levels, dash: 2 })
  })
})

describe('装備した行動の実行', () => {
  let stage: Stage
  let pressed: number | undefined
  let special: boolean
  let actor: Actor
  let state: Dir8State

  function start (actions: EquippedActions): void {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: key => key === KEY_CODE_SPECIAL && special,
      isReleased: () => false, enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn(), actions)
    stage.field = new Field()
    state = { direction: 8 }
    actor = new Actor(new EmptyAppearance(), new PlayerRoutine(state), CHARACTER_HIT_CIRCLES)
    actor.position.set(160, 160)
    stage.addActor(actor, 'player')
  }
  afterEach(() => stage.dispose())
  function frame (key?: number, sp = false): void {
    pressed = key
    special = sp
    stage.update()
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) frame()
  }

  describe('開発時の行動ログ', () => {
    const env = process.env.NODE_ENV
    let log: jest.SpyInstance
    beforeEach(() => {
      process.env.NODE_ENV = 'development'
      log = jest.spyOn(console, 'log').mockImplementation(() => {})
      const loadout = initialLoadout()
      loadout.levels.longSword = 3
      assignAction(loadout, 'X', 'longSword')
      start(equipActions(loadout))
    })
    afterEach(() => {
      process.env.NODE_ENV = env
      log.mockRestore()
    })

    it('装備を入れ替えても武器名で表示し、空振りの総フレームと判定区間を一度だけ出す', () => {
      frame(KEY_CODE_X)
      advance(24)
      expect(log).not.toHaveBeenCalled()
      advance(2)
      expect(log).toHaveBeenCalledTimes(1)
      expect(log).toHaveBeenCalledWith('[行動] ロングソード 1段目（完了） ｜ モーション 25F ｜ 経過 25F（発動停止 0F・ヒットストップ 0F） ｜ 近接判定 6〜13F')
    })

    it('SP の発動停止を分け、判定が途切れる区間を含めない', () => {
      frame(KEY_CODE_X, true)
      advance(62)
      expect(log).toHaveBeenCalledWith('[行動] ロングソード SP（完了） ｜ モーション 42F ｜ 経過 62F（発動停止 20F・ヒットストップ 0F） ｜ 近接判定 6〜13F、16〜25F')
    })

    it('ヒットストップと連撃の切り替えを二重に数えず、段ごとに出す', () => {
      const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
      enemy.position.set(160, 128)
      stage.addActor(enemy, 'enemy')
      frame(KEY_CODE_X)
      advance(8)
      frame(KEY_CODE_X)
      advance(12)
      expect(log).toHaveBeenCalledWith('[行動] ロングソード 1段目（キャンセル） ｜ モーション 15F ｜ 経過 21F（発動停止 0F・ヒットストップ 6F） ｜ 近接判定 6〜13F')
      advance(36)
      expect(log).toHaveBeenCalledTimes(2)
      expect(log).toHaveBeenLastCalledWith(expect.stringContaining('ロングソード 2段目（完了） ｜ モーション 30F'))
    })

    it('判定が出たフレームで壁に弾かれても、そのフレームを含める', () => {
      stage.field.walls.push({ x: 136, y: 130, width: 16, height: 16 })
      frame(KEY_CODE_X)
      advance(5)
      expect(log).toHaveBeenCalledWith('[行動] ロングソード 1段目（壁反動） ｜ モーション 6F ｜ 経過 6F（発動停止 0F・ヒットストップ 0F） ｜ 近接判定 6F')
    })
  })

  it.each(['longSword', 'knife'] as const)('%s は X に移してもレベルに応じて連撃と必殺技が解放される', id => {
    const run = { gold: 200, loadout: initialLoadout() }
    assignAction(run.loadout, 'X', id)
    for (let level = 1; level <= 3; level++) {
      if (level > 1) {
        stage.dispose()
        buyAction(run, id)
      }
      start(equipActions(run.loadout))
      const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
      enemy.position.set(160, 128)
      stage.addActor(enemy, 'enemy')
      frame(KEY_CODE_X, true)
      if (level === 3) {
        expect(state.specialChargeFrames).toBe(20)
        advance(20)
        expect(actor.invincible).toBe(true)
      } else {
        expect(state.specialChargeFrames).toBeFalsy()
        advance(id === 'knife' ? 6 : 8)
        expect(stage.hitStopFrame).toBe(6)
        frame(KEY_CODE_X)
        advance(id === 'knife' ? 14 : 20)
        expect(enemy.status?.hp).toBe(10 - level * (id === 'knife' ? 1 : 2))
        if (level === 1) {
          // 解放前の連撃入力が硬直後に新しい初撃として出ないこと
          for (let i = 0; i < 20; i++) {
            frame()
            expect(stage.actorsMap.get('playerShot')?.length).toBe(0)
          }
        }
      }
    }
  })

  it('交換後もダッシュの慣性がジャンプに乗り、空中の入力を破棄し、被弾時は落下する', () => {
    const loadout = initialLoadout()
    assignAction(loadout, 'A', 'dash')
    assignAction(loadout, 'B', 'jump')
    start(equipActions(loadout))
    frame(KEY_CODE_A)
    advance(6) // 予備動作後の走行 1 フレーム目まで進める
    frame(KEY_CODE_B)
    expect(actor.y).toBe(151)
    expect(state.jumpHeight).toBe(4)
    expect(actor.holdsPitFall()).toBe(true)
    frame(KEY_CODE_Y)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    actor.interrupt(new DamagedRoutine(1))
    actor.hit(actor)
    advance(30)
    expect(state.jumpHeight).toBe(0)
    expect(actor.holdsPitFall()).toBe(false)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
  })

  it('未割り当てのボタンは反応せず、追加した行動は本体に分岐を足さず実行と中断ができる', () => {
    const cleanup = jest.fn()
    start({ A: null, B: null, X: null, Y: {
      *run ({ actor }) {
        try {
          actor.move(5, 0)
          yield
        } finally {
          cleanup()
        }
      }
    } })
    frame(KEY_CODE_A)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    frame(KEY_CODE_Y)
    expect(actor.x).toBe(165)
    expect(cleanup).not.toHaveBeenCalled()
    actor.interrupt(new DamagedRoutine(1))
    actor.hit(actor)
    expect(cleanup).toHaveBeenCalledTimes(1)
  })
})
