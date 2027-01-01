import './game04-stage-mocks'
import { Application, Text } from 'pixi.js'
import { equipActions, initialLoadout } from '@/game/04/action/Loadout'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { WitchRoutine } from '@/game/04/routine/actor/WitchRoutine'
import { FIREWALL } from '@/game/04/routine/attack/FireballRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { DamagedRoutine } from '@/game/04/routine/interrupt/DamagedRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_A, KEY_CODE_B, KEY_CODE_SPECIAL, KEY_CODE_UP, Stage } from '@/game/04/stage/Stage'
import { circlesOverlap, Dir8State } from '@/game/04/Util'

describe('ウィッチの強さ', () => {
  let stage: Stage
  let player: Actor
  let witch: Actor
  let state: Dir8State
  const shots = () => stage.actorsMap.get('enemyShot') ?? []

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    const loadout = initialLoadout()
    loadout.levels.longSword = 3
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn(), equipActions(loadout))
    stage.field = new Field()
    stage.field.mapWidth = 560
    stage.field.mapHeight = 360
    player = new Actor(new EmptyAppearance(), new PlayerRoutine({ direction: 4 }), CHARACTER_HIT_CIRCLES, { hp: 10, maxHp: 10 })
    player.position.set(340, 180)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function spawn (level: 1 | 2 | 3): void {
    state = { direction: 2 }
    witch = new Actor(new EmptyAppearance(), new WitchRoutine(state), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5, enemy: 'witch', level })
    witch.position.set(200, 180)
    stage.addActor(witch, 'enemy')
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }
  function attack (special = false): void {
    stage.input.isPressed = key => key === KEY_CODE_A
    stage.input.isPressing = key => special && key === KEY_CODE_SPECIAL
    stage.update()
    stage.input.isPressed = stage.input.isPressing = () => false
  }
  function damage (): void {
    witch.interrupt(new DamagedRoutine(1))
    witch.hit(player)
  }

  it('Lv.1 は毎回、杖の 8F 目に通常弾を 1 発撃つ', () => {
    spawn(1)
    player.invincible = true
    for (let i = 0; i < 2; i++) {
      advance(7)
      expect(state.specialChargeFrames).toBeFalsy()
      expect(shots()).toHaveLength(0)
      advance(1)
      expect(shots()).toHaveLength(1)
      expect(shots()[0].x).toBeCloseTo(210 + 4 * 2 / 3)
      advance(82)
    }
  })

  it('Lv.2 は時間を止めずに 20F 発動し、28F 目の位置を狙って 3 本の火柱を放つ', () => {
    spawn(2)
    advance(1)
    expect(state.specialChargeFrames).toBe(20)
    expect(stage.hitStopFrame).toBe(0)
    advance(19)
    expect(state.specialChargeFrames).toBe(1)
    expect(stage.actorsMap.get('effect')).toHaveLength(0)
    advance(7)
    expect(state.specialChargeFrames).toBeFalsy()
    expect(shots()).toHaveLength(0)
    player.position.set(200, 320)
    advance(1)
    expect(state.direction).toBe(2)
    expect(shots().map(s => s.x)).toEqual([226, 200, 174])
    expect(shots().every(s => s.hitCircles[0].radius === FIREWALL.radius)).toBe(true)
    expect(stage.actorsMap.get('playerShot')).toHaveLength(0)
    expect(stage.hitStopFrame).toBe(0)
    // 140px 先のプレイヤーが 2 本に同時に触れてもダメージは 1 回分
    player.x += 13
    advance(48)
    expect(player.status?.hp).toBe(9)
    expect(stage.battle.targets).toEqual([])
  })

  it('Lv.3 も SP を使い、次の攻撃では通常弾を撃つ', () => {
    spawn(3)
    player.invincible = true
    advance(28)
    expect(shots()).toHaveLength(3)
    advance(89)
    expect(shots().map(s => s.x)).toEqual([338, 338, 338])
    advance(1)
    expect(shots()).toHaveLength(4)
    expect(shots()[3].x).toBeCloseTo(210 + 4 * 2 / 3)
  })

  it('プレイヤーの SP による 20F の停止中は、ウィッチの発動演出も止まる', () => {
    spawn(2)
    advance(5)
    expect(state.specialChargeFrames).toBe(16)
    attack(true)
    expect(stage.hitStopFrame).toBe(19)
    advance(19)
    expect(state.specialChargeFrames).toBe(16)
    advance(1)
    expect(state.specialChargeFrames).toBe(15)
  })

  it.each([5, 23])('Lv.2 は %iF 目の被弾で演出や杖を片付け、ワープしない', frame => {
    spawn(2)
    advance(frame)
    damage()
    expect(state.specialChargeFrames).toBeFalsy()
    expect(state.attacking).toBeFalsy()
    advance(26)
    expect(stage.actorsMap.get('effect')).toHaveLength(0)
    expect(shots()).toHaveLength(0)
    expect(witch.x).toBe(200)
  })

  it('Lv.3 は長剣の 2HIT まで受け、最後ののけぞりが解けてから 1 回だけプレイヤーの向こう側に移る', () => {
    spawn(3)
    witch.x = 306
    attack()
    advance(8)
    expect(witch.status?.hp).toBe(3)
    attack()
    advance(20)
    expect(witch.status?.hp).toBe(1)
    expect(Text).toHaveBeenCalledWith(expect.objectContaining({ text: '2HIT' }))
    expect(stage.battle.targets[0]).toMatchObject({ enemy: 'witch', level: 3 })
    advance(6 + 24)
    expect(witch.isInterruptedBy(DamagedRoutine)).toBe(true)
    const before = witch.x
    expect(before).toBeGreaterThan(240)
    advance(1)
    expect(witch.isInterruptedBy(DamagedRoutine)).toBe(false)
    expect(witch.x).toBe(before)
    expect(state.warpProgress).toBeUndefined()
    expect(witch.invincible).toBe(false)
    // 元の位置で 10F かけて消え、完全に消えたところで 1 回だけ位置を変える
    for (let frame = 1; frame <= 10; frame++) {
      advance(1)
      expect(witch.x).toBe(before)
      expect(witch.invincible).toBe(true)
      expect(state.warpProgress).toBe(frame / 10)
    }
    for (let frame = 10; frame >= 1; frame--) {
      advance(1)
      expect(witch.x).toBe(player.x + 140)
      expect(witch.invincible).toBe(true)
      expect(state.warpProgress).toBe(frame / 10)
    }
    expect(witch.y).toBeCloseTo(180)
    expect(state.direction).toBe(4)
    expect(state.specialChargeFrames).toBeFalsy()
    advance(1)
    expect(state.warpProgress).toBeUndefined()
    expect(witch.invincible).toBe(false)
    expect(state.specialChargeFrames).toBe(20)
  })

  it('ワープの 20F 目に重なったナイフは、無敵が解ける 21F 目に当たる', () => {
    spawn(3)
    advance(10)
    damage()
    expect(state.specialChargeFrames).toBeFalsy()
    advance(25 + 13)
    // ナイフの判定開始（7F 目）をワープの 20F 目に合わせる
    player.position.set(witch.x, witch.y + 24)
    stage.input.isPressed = key => key === KEY_CODE_B
    stage.input.isPressing = key => key === KEY_CODE_UP
    stage.update()
    stage.input.isPressed = stage.input.isPressing = () => false
    const [knife] = stage.actorsMap.get('playerShot') ?? []
    advance(6)
    expect(circlesOverlap(knife.worldHitCircles(), witch.worldHitCircles())).toBe(true)
    expect(witch.blocksMovementOf(player)).toBe(true)
    expect(witch.status?.hp).toBe(4)
    expect(stage.hitStopFrame).toBe(0)
    expect(state.warpProgress).toBe(0.1)
    expect(shots()).toHaveLength(0)
    advance(1)
    expect(state.warpProgress).toBeUndefined()
    expect(witch.status?.hp).toBe(3)
    expect(stage.hitStopFrame).toBe(6)
  })

  it.each([false, true])('ワープ中に落下したら残像を消し、発動前の無敵状態（%s）に戻す', invincible => {
    spawn(3)
    damage()
    witch.invincible = invincible
    advance(25 + 5)
    expect(witch.invincible).toBe(true)
    witch.fallIntoPit()
    expect(witch.invincible).toBe(invincible)
    expect(state.warpProgress).toBeUndefined()
  })

  it('消失中のヒットストップと一時停止では残像も止まる', () => {
    spawn(3)
    damage()
    advance(25 + 4)
    stage.hitStop(6)
    advance(6)
    stage.paused = true
    advance(10)
    expect(state.warpProgress).toBe(0.4)
    expect(witch.invincible).toBe(true)
    stage.paused = false
    advance(1)
    expect(state.warpProgress).toBe(0.5)
  })

  it('消える途中でプレイヤーが移動した場合も、移る瞬間の位置から反対側を狙う', () => {
    spawn(3)
    witch.y = 100
    damage()
    advance(25 + 10)
    player.position.set(260, 180)
    advance(1)
    expect(witch.x).toBeCloseTo(260 + 140 * 0.6)
    expect(witch.y).toBeCloseTo(180 + 140 * 0.8)
  })

  it('ワープは壁の向こうの孤立した床、穴、他の敵、入場通路を避ける', () => {
    spawn(3)
    stage.field.playBounds = { left: 40, top: 84, right: 520, bottom: 300 }
    stage.field.walls = [{ x: 432, y: 0, width: 16, height: 360 }]
    stage.field.pits = [{ x: 368, y: 0, width: 64, height: 160 }]
    const other = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES)
    other.position.set(381, 280)
    stage.addActor(other, 'enemy')
    damage()
    advance(25 + 10 + 1)
    expect(witch.x).toBeGreaterThan(player.x)
    expect(witch.x).toBeLessThanOrEqual(420)
    expect(witch.y).toBeGreaterThanOrEqual(160)
    expect(witch.y).toBeLessThanOrEqual(288)
    expect(circlesOverlap(witch.worldHitCircles(), other.worldHitCircles())).toBe(false)
  })

  it('正反対の着地点で押し合いの円が重なる場合は、向こう側の別の位置を選ぶ', () => {
    spawn(3)
    witch.hitCircles = [{ x: 8, y: 0, radius: 12 }]
    const other = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES)
    stage.addActor(other, 'enemy')
    damage()
    advance(25 + 10)
    other.position.set(506, 180)
    advance(1)
    expect(witch.x).toBeGreaterThan(player.x)
    expect(circlesOverlap(witch.worldHitCircles(), other.worldHitCircles())).toBe(false)
  })

  it('反対側に足場がないときは通路へ出ず、射撃を再開する', () => {
    spawn(3)
    stage.field.playBounds = { left: 40, top: 16, right: 352, bottom: 320 }
    damage()
    advance(26)
    expect(witch.x).toBe(200)
    expect(state.warpProgress).toBeUndefined()
    expect(witch.invincible).toBe(false)
    expect(state.specialChargeFrames).toBe(20)
  })

  it('消える途中に反対側の足場がなくなれば元の位置で再出現する', () => {
    spawn(3)
    damage()
    advance(25 + 10)
    player.x = stage.field.mapWidth - player.hitSize / 2
    advance(6)
    expect(witch.x).toBe(200)
    expect(state.warpProgress).toBe(0.5)
    expect(witch.invincible).toBe(true)
    advance(5)
    expect(state.warpProgress).toBeUndefined()
    expect(witch.invincible).toBe(false)
  })

  it('増援の入場中に被弾しても、のけぞり直後にワープを始めて通路には戻らない', () => {
    stage.field.playBounds = { left: 40, top: 16, right: 520, bottom: 320 }
    spawn(3)
    witch.x = 32
    advance(1)
    expect(witch.stayInPlayBounds).toBe(false)
    damage()
    advance(26)
    expect(state.warpProgress).toBe(0.1)
    advance(10)
    expect(witch.x).toBeCloseTo(480, 1)
    expect(witch.stayInPlayBounds).toBe(true)
  })

  it('ノックバックで穴に落ちたときはワープで復帰しない', () => {
    spawn(3)
    damage()
    witch.fallIntoPit()
    advance(41)
    expect(witch.x).toBe(200)
    expect(witch.exists).toBe(false)
  })
})
