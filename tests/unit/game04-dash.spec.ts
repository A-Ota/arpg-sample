import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { ACTION_CATALOG, actionResources, assignAction, equipActions, initialLoadout } from '@/game/04/action/Loadout'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { BodyAttackRoutine } from '@/game/04/routine/attack/BodyAttackRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { DamagedRoutine } from '@/game/04/routine/interrupt/DamagedRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import {
  KEY_CODE_A, KEY_CODE_B, KEY_CODE_DOWN, KEY_CODE_LEFT, KEY_CODE_RIGHT, KEY_CODE_SPECIAL, KEY_CODE_UP, KEY_CODE_X,
  KEY_CODE_Y, SPECIAL_COOLDOWN_FRAMES, Stage
} from '@/game/04/stage/Stage'
import type { Dir8State } from '@/game/04/Util'

describe('ダッシュと衝撃波', () => {
  let stage: Stage
  let player: Actor
  let state: Dir8State
  let pressed: number | undefined
  let held: number[]
  const shots = () => stage.actorsMap.get('playerShot') ?? []

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    const loadout = initialLoadout()
    loadout.levels.dash = 3
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: key => held.includes(key), isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn(), equipActions(loadout))
    stage.field = new Field()
    state = { direction: 8 }
    player = new Actor(new EmptyAppearance(), new PlayerRoutine(state), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
    player.position.set(96, 120)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function advance (frames: number, key?: number, ...directions: number[]): void {
    held = directions
    pressed = key
    for (let i = 0; i < frames; i++) {
      stage.update()
      pressed = undefined
    }
  }

  function enemyAt (x: number): Actor {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    enemy.position.set(x, player.y)
    stage.addActor(enemy, 'enemy')
    return enemy
  }

  it('通常は 6F 構え、Lv.3 では等速 16F と減速 4F の後に 8F 動けない', () => {
    advance(1, KEY_CODE_Y, KEY_CODE_RIGHT)
    advance(5, KEY_CODE_X, KEY_CODE_DOWN)
    expect(state.dash).toBe('ready')
    expect(player.x).toBe(96)
    advance(1)
    expect(state.dash).toBe('run')
    expect(player.x).toBe(100.5)
    advance(19)
    const stop = player.x
    expect(stop).toBeCloseTo(96 + 4.5 * (16 + 0.8 + 0.8 ** 2 + 0.8 ** 3 + 0.8 ** 4))
    advance(8, KEY_CODE_X, KEY_CODE_LEFT)
    expect(state.dash).toBeUndefined()
    expect(player.x).toBe(stop)
    expect(player.y).toBe(120)
    expect(player.invincible).toBe(false)
    expect(player.passThroughActors).toBe(false)
    expect(shots()).toHaveLength(0)
    advance(1, undefined, KEY_CODE_LEFT)
    expect(player.x).toBeCloseTo(stop - 1.5)
  })

  it('走行から方向を変えて攻撃すると、慣性は元の向きに残り、走行アニメは終わる', () => {
    advance(7, KEY_CODE_Y, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_A, KEY_CODE_DOWN)
    expect(state.dash).toBeUndefined()
    expect(player.invincible).toBe(false)
    expect(state.direction).toBe(2)
    expect(player.x).toBe(105)
    expect(player.y).toBe(120)
    expect(shots()[0].rotation).toBeCloseTo(Math.PI)
  })

  it('被弾で走行が終わり、のけぞりから復帰しても走り続けない', () => {
    advance(7, KEY_CODE_Y)
    player.interrupt(new DamagedRoutine(1))
    player.hit(player)
    advance(35)
    expect(state.dash).toBeUndefined()
    expect(player.y).toBe(115.5)
  })

  it('衝撃波と PNG は Lv.3 で解放され、装備を外したら読み込まない', () => {
    const loadout = initialLoadout()
    const png = '/arpg-sample/images/game/04/attack/dash-sp.png'
    loadout.levels.dash = 2
    expect(equipActions(loadout).Y?.special).toBeUndefined()
    expect(actionResources(equipActions(loadout))).not.toContain(png)
    expect(actionResources(stage.actions)).toContain(png)
    loadout.levels.dash = 3
    assignAction(loadout, 'Y', null)
    expect(actionResources(equipActions(loadout))).not.toContain(png)
  })

  it('発動時の斜め入力を保持し、20F の発動停止後にその方向へ移動して判定を出す', () => {
    advance(1, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_DOWN, KEY_CODE_RIGHT)
    expect(state.direction).toBe(3)
    expect(stage.battle.cooldowns.Y).toBe(SPECIAL_COOLDOWN_FRAMES)
    advance(19)
    expect(player.x).toBe(96)
    expect(shots()).toHaveLength(0)
    advance(1, undefined, KEY_CODE_UP)
    expect(player.x).toBeCloseTo(100.2)
    expect(player.y).toBeCloseTo(124.2)
    const [circle] = shots()[0].worldHitCircles()
    expect(circle.x).toBeGreaterThan(player.x)
    expect(circle.y).toBeGreaterThan(player.y)
  })

  it('SP は体当たりを受けずに複数の敵を通過し、前方の敵にだけ各 1 回命中する', () => {
    const behind = enemyAt(72)
    const first = enemyAt(132)
    const second = enemyAt(162)
    stage.addActor(new Actor(new EmptyAppearance(), new BodyAttackRoutine(first)), 'enemyShot')
    advance(21, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    expect(player.passThroughActors).toBe(true)
    expect(first.status?.hp).toBe(2)
    expect(stage.hitStopFrame).toBe(4)
    advance(4)
    expect(player.x).toBe(102)
    advance(17 + 4)
    expect(player.x).toBe(204)
    expect(shots()).toHaveLength(1)
    advance(1)
    expect(shots()).toHaveLength(0)
    expect(player.passThroughActors).toBe(false)
    expect(state.dash).toBeUndefined()
    advance(6)
    expect(player.invincible).toBe(false)
    expect(player.status?.hp).toBe(10)
    expect([behind, first, second].map(enemy => enemy.status?.hp)).toEqual([5, 2, 2])
  })

  it('SP でも壁の手前で止まり、壁越しに攻撃しない', () => {
    stage.field.walls.push({ x: 144, y: 80, width: 16, height: 80 })
    const enemy = enemyAt(172)
    advance(45, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    expect(player.x).toBe(132)
    expect(enemy.status?.hp).toBe(5)
    expect(shots()).toHaveLength(0)
  })

  it.each(['longSword', 'knife', 'spear', 'largeSword', 'fireball', 'thunderbolt'] as const)(
    '空振り中の SP ダッシュから %s を出すと無敵のまま攻撃方向に滑る', id => {
      stage.actions.A = ACTION_CATALOG[id].build(1)
      advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
      const [wave] = shots()
      advance(1, KEY_CODE_A, KEY_CODE_DOWN)
      expect(wave.exists).toBe(false)
      expect(player.passThroughActors).toBe(false)
      expect(player.invincible).toBe(true)
      expect(state.specialChargeFrames).toBe(0)
      expect(state.dash).toBeUndefined()
      expect(state.direction).toBe(2)
      expect(player.x).toBe(120)
      expect(player.y).toBe(126)
      expect(stage.battle.cooldowns.A).toBe(0)
      expect(stage.battle.cooldowns.Y).toBe(SPECIAL_COOLDOWN_FRAMES - 24)
      if (id === 'fireball' || id === 'thunderbolt') advance(7)
      expect(shots()).toHaveLength(1)
      advance(32)
      expect(player.invincible).toBe(false)
    })

  it('SP ダッシュから斜め後ろへ滑る向きは攻撃開始時に決まり、無敵は初撃の硬直終了まで続く', () => {
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_B, KEY_CODE_LEFT, KEY_CODE_UP)
    expect(state.direction).toBe(7)
    expect(player.x).toBeCloseTo(115.8)
    expect(player.y).toBeCloseTo(115.8)
    advance(1, undefined, KEY_CODE_DOWN)
    expect(player.x).toBeCloseTo(115.8 - 4.2 * 0.85)
    expect(player.y).toBeCloseTo(player.x)
    advance(15)
    expect(player.invincible).toBe(true)
    advance(1)
    expect(player.invincible).toBe(false)
  })

  it('ヒットストップ中の先行入力でも初撃だけが無敵になり、敵の体当たり判定は残る', () => {
    stage.actions.B = ACTION_CATALOG.knife.build(2)
    const enemy = enemyAt(138)
    const body = new Actor(new EmptyAppearance(), new BodyAttackRoutine(enemy))
    stage.addActor(body, 'enemyShot')
    advance(21, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    expect(enemy.status?.hp).toBe(2)
    expect(stage.hitStopFrame).toBe(4)
    advance(4, KEY_CODE_B)
    expect(state.dash).toBe('run')
    advance(1)
    expect(state.dash).toBeUndefined()
    expect(state.attacking).toBe(true)
    expect(player.invincible).toBe(true)
    expect(player.passThroughActors).toBe(false)
    expect(player.x).toBe(108)
    expect(enemy.isInterruptedBy(DamagedRoutine)).toBe(true)
    expect(body.hitCircles).toHaveLength(1)
    advance(6)
    expect(player.status?.hp).toBe(10)
    expect(enemy.status?.hp).toBe(1)
    advance(8, KEY_CODE_B)
    expect(player.invincible).toBe(true)
    advance(1, undefined, KEY_CODE_LEFT)
    expect(state.direction).toBe(4)
    expect(state.attacking).toBe(true)
    expect(player.invincible).toBe(false)
  })

  it('SP ダッシュの硬直が明けてから出す通常攻撃に無敵や慣性は付かない', () => {
    advance(44, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_B, KEY_CODE_LEFT)
    expect(state.attacking).toBe(true)
    expect(state.direction).toBe(4)
    expect(player.invincible).toBe(false)
    expect(player.x).toBe(204)
  })

  it('SP ダッシュから出した通常攻撃が壁に弾かれた瞬間に無敵が解ける', () => {
    stage.field.walls.push({ x: 144, y: 80, width: 16, height: 80 })
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    advance(6, KEY_CODE_B)
    expect(player.invincible).toBe(true)
    advance(1)
    expect(player.invincible).toBe(false)
    expect(shots()).toHaveLength(0)
  })

  it.each([false, true])('通常攻撃への移行後も穴に落ち、元の無敵状態（%s）に戻す', invincible => {
    player.invincible = invincible
    stage.field.isPit = ({ y }) => y > 128
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_A, KEY_CODE_DOWN)
    expect(player.invincible).toBe(true)
    advance(1)
    expect(player.hitCircles).toHaveLength(0)
    expect(player.invincible).toBe(invincible)
    expect(shots()).toHaveLength(0)
  })

  it('空振り中の SP ダッシュからジャンプすると、着地まで無敵が続く', () => {
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_X, KEY_CODE_DOWN)
    expect(state.jumpHeight).toBe(4)
    expect(player.x).toBe(120)
    expect(player.y).toBe(126)
    expect(player.passThroughActors).toBe(false)
    expect(shots()).toHaveLength(0)
    expect(player.invincible).toBe(true)
    advance(20)
    expect(state.jumpHeight).toBeGreaterThan(0)
    expect(player.invincible).toBe(true)
    advance(10)
    expect(state.jumpHeight).toBe(0)
    expect(player.invincible).toBe(false)
  })

  it('空振り中の SP ダッシュからバックステップすると、向きを保ち 8F 無敵で後退する', () => {
    stage.actions.B = ACTION_CATALOG.backStep.build(1)
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_B, KEY_CODE_DOWN)
    expect(state.direction).toBe(6)
    expect(player.x).toBe(116)
    expect(player.passThroughActors).toBe(false)
    expect(shots()).toHaveLength(0)
    expect(player.invincible).toBe(true)
    advance(7)
    expect(player.x).toBe(88)
    expect(player.invincible).toBe(true)
    advance(1)
    expect(player.invincible).toBe(false)
  })

  it('SP ダッシュが空振りでも他の必殺技を発動でき、両方の再使用待ちが残る', () => {
    stage.actions.A = ACTION_CATALOG.longSword.build(3)
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_A, KEY_CODE_SPECIAL, KEY_CODE_DOWN)
    expect(state.dash).toBeUndefined()
    expect(state.specialChargeFrames).toBe(20)
    expect(player.passThroughActors).toBe(false)
    expect(player.invincible).toBe(true)
    expect(shots()).toHaveLength(0)
    expect(stage.battle.cooldowns.A).toBe(SPECIAL_COOLDOWN_FRAMES)
    expect(stage.battle.cooldowns.Y).toBe(SPECIAL_COOLDOWN_FRAMES - 24)
    advance(20)
    expect(player.y).toBe(128)
    expect(shots()).toHaveLength(1)
  })

  it('SP ダッシュから通常ダッシュにはキャンセルできない', () => {
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_RIGHT)
    const [wave] = shots()
    advance(1, KEY_CODE_Y, KEY_CODE_DOWN)
    expect(state.dash).toBe('run')
    expect(shots()[0]).toBe(wave)
    expect(player.x).toBe(126)
    expect(player.passThroughActors).toBe(true)
  })

  it('通常ダッシュから SP ダッシュにもキャンセルできない', () => {
    advance(7, KEY_CODE_Y, KEY_CODE_RIGHT)
    advance(1, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_DOWN)
    expect(state.dash).toBe('run')
    expect(player.x).toBe(105)
    expect(stage.battle.cooldowns.Y).toBe(0)
  })

  it('突進中に穴へ落ちたら、すり抜け・無敵・衝撃波を即座に解除する', () => {
    stage.field.isPit = ({ y }) => y < 100
    advance(24, KEY_CODE_Y, KEY_CODE_SPECIAL)
    expect(player.y).toBe(96)
    expect(player.passThroughActors).toBe(false)
    expect(player.invincible).toBe(false)
    expect(state.dash).toBeUndefined()
    expect(shots()).toHaveLength(0)
  })
})
