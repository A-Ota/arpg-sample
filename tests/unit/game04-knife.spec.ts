import './game04-stage-mocks'
import { MAX_STAMINA, STAMINA_PER_SEGMENT } from '@/game/04/system/Stamina'
import { equipActions, initialLoadout } from '@/game/04/action/Loadout'
import { Application, Text } from 'pixi.js'
import { calcMoveXY, Dir8State } from '@/game/04/Util'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_A, KEY_CODE_B, KEY_CODE_DOWN, KEY_CODE_LEFT, KEY_CODE_RIGHT, KEY_CODE_SPECIAL, KEY_CODE_X, KEY_CODE_Y, Stage } from '@/game/04/stage/Stage'

describe('長剣とナイフの連撃・必殺技', () => {
  let stage: Stage
  let state: Dir8State
  let player: Actor
  let pressed: number | undefined
  let special: boolean
  let directions: number[]

  beforeEach(() => {
    jest.clearAllMocks()
    directions = []
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: key => key === KEY_CODE_SPECIAL ? special : directions.includes(key),
      isReleased: () => false, enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn())
    stage.field = new Field()
    state = { direction: 8 }
    const loadout = initialLoadout()
    loadout.levels.longSword = loadout.levels.knife = 3
    player = new Actor(new EmptyAppearance(), new PlayerRoutine(state, equipActions(loadout)), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 160)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function target (distance: number): Actor {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    enemy.position.set(player.x, player.y - distance)
    stage.addActor(enemy, 'enemy')
    return enemy
  }
  function frame (key?: number, holdSpecial = false): void {
    pressed = key
    special = holdSpecial
    stage.update()
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) frame()
  }
  function shots (): Actor[] {
    return stage.actorsMap.get('playerShot') ?? []
  }

  it('同時に当てた2体のHPを追い、敵が消えると残った相手を繰り上げる', () => {
    const first = target(32)
    const second = target(32)
    frame(KEY_CODE_B)
    expect(stage.battle.targets).toHaveLength(0)
    advance(6)
    expect(stage.battle.targets.map(target => target.hp)).toEqual([4, 4])
    expect(stage.battle.targets[0]).toBe(second.status)
    expect(stage.battle.targets[1]).toBe(first.status)
    stage.removeActor(second)
    frame()
    expect(stage.battle.targets).toHaveLength(1)
    expect(stage.battle.targets[0]).toBe(first.status)
    stage.removeActor(first)
    frame()
    expect(stage.battle.targets).toHaveLength(0)
  })

  it('再命中した相手は重複させず、3体目に当てたら古い相手だけを外す', () => {
    const first = target(100)
    const second = target(100)
    const third = target(100)
    function stab (enemy: Actor): void {
      enemy.position.set(player.x, player.y - 32)
      frame(KEY_CODE_B)
      advance(40)
      enemy.position.set(player.x, player.y - 100)
    }
    stab(first)
    stab(second)
    stab(first)
    expect(stage.battle.targets[0]).toBe(first.status)
    expect(stage.battle.targets[1]).toBe(second.status)
    stab(third)
    expect(stage.battle.targets).toHaveLength(2)
    expect(stage.battle.targets[0]).toBe(third.status)
    expect(stage.battle.targets[1]).toBe(first.status)
  })

  it('同じ必殺技を硬直明けに再び出せて、一時停止中はスタミナも回復しない', () => {
    frame(KEY_CODE_B, true)
    const { stamina } = stage.battle
    expect(stamina.points).toBe(MAX_STAMINA - STAMINA_PER_SEGMENT)
    stage.paused = true
    advance(10)
    expect(stamina.points).toBe(MAX_STAMINA - STAMINA_PER_SEGMENT)
    stage.paused = false
    advance(47)
    frame(KEY_CODE_B, true)
    expect(state.specialChargeFrames).toBe(20)
    expect(stamina.points).toBe(MAX_STAMINA - 2 * STAMINA_PER_SEGMENT + 48)
  })

  it.each([false, true])('残り半目盛りでも攻撃が最後まで出て、満タンまで歩行だけできる（SP %s）', sp => {
    const { stamina } = stage.battle
    stamina.points = STAMINA_PER_SEGMENT / 2
    const enemy = target(32)
    frame(KEY_CODE_B, sp)
    expect(stamina).toEqual({ points: 0, burnout: true })
    advance(6)
    frame(KEY_CODE_B) // 通常攻撃の命中後も次の段は出せない
    advance(73)
    expect(enemy.status?.hp).toBe(sp ? 3 : 4)
    // バーンアウト中も、命中から最後ののけぞりが切れるまでは回復しない
    expect(stamina.points).toBe(80 - (sp ? 37 : 25))
    advance(MAX_STAMINA - stamina.points - 6)
    directions = [KEY_CODE_RIGHT]
    frame(KEY_CODE_X)
    frame(KEY_CODE_Y)
    frame(KEY_CODE_A, true)
    frame(KEY_CODE_B)
    expect(stamina.burnout).toBe(true)
    expect(stage.actionLog).toBeUndefined()
    expect(player.x).toBe(166)
    directions = []
    frame(KEY_CODE_A)
    expect(stamina.points).toBe(MAX_STAMINA - 1)
    frame()
    expect(stamina).toEqual({ points: MAX_STAMINA, burnout: false })
    expect(stage.actionLog).toBeUndefined()
    frame(KEY_CODE_B)
    expect(stamina.points).toBe(MAX_STAMINA - STAMINA_PER_SEGMENT)
    expect(shots()).toHaveLength(1)
  })

  it('残りちょうど 1 目盛りを使い切ってもバーンアウトする', () => {
    const { stamina } = stage.battle
    stamina.points = STAMINA_PER_SEGMENT - 1 // 発動フレームの回復でちょうど 1 目盛り
    frame(KEY_CODE_A)
    expect(stamina).toEqual({ points: 0, burnout: true })
  })

  it.each([KEY_CODE_A, KEY_CODE_B])('2 撃目（キー %i）は先行入力後に変えた方向へ踏み込み、武器も同じ方向を向く', key => {
    target(32)
    frame(key)
    advance(key === KEY_CODE_A ? 8 : 6)
    directions = [KEY_CODE_LEFT]
    frame(key)
    advance(key === KEY_CODE_A ? 11 : 7)
    expect(state.direction).toBe(8)
    directions = [KEY_CODE_RIGHT]
    frame()
    // 2 撃目では消費せず、初撃の命中時から残量を保つ
    expect(stage.battle.stamina.points).toBe(MAX_STAMINA - STAMINA_PER_SEGMENT + (key === KEY_CODE_A ? 8 : 6))
    expect(state.direction).toBe(6)
    expect(player.x).toBe(key === KEY_CODE_A ? 165 : 161)
    expect(player.y).toBe(160)
    expect(shots()[0].rotation).toBeCloseTo(Math.PI / 2)
  })

  it('キャンセル成立前に方向キーを離したら直前の向きを保つ', () => {
    target(32)
    frame(KEY_CODE_B)
    advance(6)
    directions = [KEY_CODE_RIGHT]
    frame(KEY_CODE_B)
    directions = []
    advance(8)
    expect(state.direction).toBe(8)
    expect(player.y).toBe(159)
  })

  it('ナイフから長剣の必殺技へ斜めに振り向き、発動演出中にキーを離しても同じ向きに踏み込む', () => {
    target(32)
    frame(KEY_CODE_B)
    advance(6)
    frame(KEY_CODE_A, true)
    advance(7)
    directions = [KEY_CODE_RIGHT, KEY_CODE_DOWN]
    frame()
    expect(state.specialChargeFrames).toBe(20)
    expect(state.direction).toBe(3)
    directions = []
    advance(20)
    expect(player.x).toBeCloseTo(165.6)
    expect(player.y).toBeCloseTo(165.6)
  })

  it('長剣の必殺技から投げナイフへ振り向くと 2 本とも新しい向きに飛ぶ', () => {
    target(32)
    frame(KEY_CODE_A, true)
    advance(28)
    frame(KEY_CODE_B, true)
    directions = [KEY_CODE_DOWN]
    advance(12)
    expect(state.direction).toBe(2)
    directions = [KEY_CODE_LEFT]
    advance(26)
    expect(shots().map(shot => shot.y - player.y)).toEqual([42, 6])
  })

  it('ヒットストップ中の先行入力で 2 撃目に踏み込み、必殺技の 2 本まで同じ敵に 4HIT する', () => {
    const enemy = target(32)
    frame(KEY_CODE_B)
    advance(6)
    expect(enemy.status?.hp).toBe(4)
    expect(stage.hitStopFrame).toBe(6)
    frame(KEY_CODE_B)
    advance(7)
    expect(player.y).toBe(160)
    frame()
    expect(player.y).toBe(159)
    advance(6)
    expect(enemy.status?.hp).toBe(3)
    frame(KEY_CODE_B, true)
    advance(8)
    expect(state.specialChargeFrames).toBe(20)
    advance(42)
    expect(enemy.status?.hp).toBe(1)
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '4HIT' }))
    expect(shots()).toHaveLength(0)
  })

  it.each([0.75, 0.5, 0.25])('初撃から残り %f 目盛りで必殺技に繋ぎ、使い切った場合だけバーンアウトする', remaining => {
    target(32)
    const { stamina } = stage.battle
    // 初撃で 1 目盛りを消費し、命中までの 7F 分だけ回復する
    stamina.points = (1 + remaining) * STAMINA_PER_SEGMENT - 7
    frame(KEY_CODE_B)
    advance(6)
    frame(KEY_CODE_B, true)
    advance(8)
    expect(state.specialChargeFrames).toBe(20)
    expect(stamina.points).toBe(Math.max(0, remaining - 0.5) * STAMINA_PER_SEGMENT)
    expect(stamina.burnout).toBe(remaining <= 0.5)
    expect(shots()).toHaveLength(0)
  })

  it.each([1, 2])('長剣の通常攻撃 %i 撃目の命中から投げナイフへキャンセルできる', count => {
    const enemy = target(32)
    frame(KEY_CODE_A)
    advance(8)
    if (count === 2) {
      frame(KEY_CODE_A)
      advance(20)
    }
    expect(enemy.status?.hp).toBe(5 - count * 2)
    expect(stage.hitStopFrame).toBe(6)
    const before = stage.battle.stamina.points
    frame(KEY_CODE_B, true)
    expect(stage.battle.stamina.points).toBe(before)
    advance(12)
    expect(stage.battle.stamina.points).toBe(before - STAMINA_PER_SEGMENT / 2)
    expect(state.specialChargeFrames).toBe(20)
    expect(shots()).toHaveLength(0)
    advance(20)
    expect(shots()[0].hitCircles[0].radius).toBe(5)
  })

  it.each([1, 2])('ナイフの通常攻撃 %i 撃目の命中から長剣の必殺技へキャンセルできる', count => {
    const enemy = target(32)
    frame(KEY_CODE_B)
    advance(6)
    if (count === 2) {
      frame(KEY_CODE_B)
      advance(14)
    }
    expect(enemy.status?.hp).toBe(5 - count)
    frame(KEY_CODE_A, true)
    advance(8)
    expect(state.specialChargeFrames).toBe(20)
    advance(28)
    expect(enemy.status?.hp).toBe(5 - count - 2)
  })

  it('長剣 SP → ナイフ SP → 長剣 SP は 3 手目を拒否し、コンボ終了後は再び使える', () => {
    const { stamina, combo } = stage.battle
    target(32)
    frame(KEY_CODE_A, true)
    advance(28)
    expect(combo.usedSpecials).toEqual(['A'])
    const onHit = stamina.points
    frame(KEY_CODE_B, true)
    advance(12)
    expect(state.specialChargeFrames).toBe(20)
    expect(combo.usedSpecials).toEqual(['A', 'B'])
    const afterCancel = onHit - STAMINA_PER_SEGMENT / 2
    expect(stamina.points).toBe(afterCancel)
    advance(45)
    expect(stage.actionLog?.snapshot()).toMatchObject({ hit: true, cancelable: true })
    frame(KEY_CODE_A, true)
    expect(state.specialChargeFrames).toBe(0)
    expect(stamina.points).toBe(afterCancel)
    for (let i = 0; combo.active && i < 40; i++) frame()
    expect(combo).toEqual({ active: false, usedSpecials: [] })
    expect(stamina.points).toBe(afterCancel)
    frame()
    expect(stamina.points).toBe(afterCancel + 1)
    advance(15)
    expect(stage.actionLog).toBeUndefined()
    frame(KEY_CODE_A, true)
    expect(state.specialChargeFrames).toBe(20)
  })

  it('長剣の必殺技から投げナイフに繋ぐと、長剣は消え、無敵は途切れず投げナイフ終了時に解ける', () => {
    function advanceInvincible (frames: number): void {
      for (let i = 0; i < frames; i++) {
        expect(player.invincible).toBe(true)
        frame()
      }
    }
    const enemy = target(32)
    frame(KEY_CODE_A, true)
    advance(28)
    expect(enemy.status?.hp).toBe(3)
    expect(player.invincible).toBe(true)
    frame(KEY_CODE_B, true)
    advanceInvincible(12)
    expect(state.specialChargeFrames).toBe(20)
    expect(shots()).toHaveLength(0)
    advanceInvincible(45)
    expect(enemy.status?.hp).toBe(1)
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '3HIT' }))
    advance(20)
    expect(player.invincible).toBe(false)
  })

  it.each([false, true])('必殺技の発動演出中に落下すると演出を止め、発動前の無敵状態（%s）に戻す', invincible => {
    player.invincible = invincible
    frame(KEY_CODE_A, true)
    expect(state.specialChargeFrames).toBe(20)
    expect(player.invincible).toBe(true)
    player.fallIntoPit()
    expect(state.specialChargeFrames).toBe(0)
    expect(player.invincible).toBe(invincible)
  })

  it('1 本目の命中後に長剣の必殺技へキャンセルしても飛んでいる 2 本目は残る', () => {
    const enemy = target(76)
    frame(KEY_CODE_B, true)
    advance(29)
    expect(enemy.status?.hp).toBe(4)
    frame(KEY_CODE_A, true)
    advance(9)
    expect(state.specialChargeFrames).toBe(20)
    expect(shots()).toHaveLength(1)
    advance(24)
    expect(enemy.status?.hp).toBe(3)
    expect(player.y).toBeLessThan(160)
  })

  it('投げナイフの初弾が至近距離で命中したら、2 本目を投げ切ってから長剣の必殺技に繋がる', () => {
    const enemy = target(32)
    frame(KEY_CODE_B, true)
    advance(22)
    expect(enemy.status?.hp).toBe(4)
    frame(KEY_CODE_A, true)
    advance(21)
    expect(enemy.status?.hp).toBe(3)
    expect(state.specialChargeFrames).toBe(0)
    frame()
    expect(state.specialChargeFrames).toBe(20)
    advance(28)
    expect(enemy.status?.hp).toBe(1)
  })

  it.each([KEY_CODE_A, KEY_CODE_B])('必殺技（キー %i）から同じ必殺技にはキャンセルできない', key => {
    target(32)
    frame(key, true)
    // 長剣の波が正面の敵に届くのは発動停止後の 7 フレーム目
    advance(key === KEY_CODE_A ? 26 : 22)
    expect(stage.hitStopFrame).toBe(6)
    frame(key, true)
    advance(24)
    expect(state.specialChargeFrames).toBe(0)
    expect(player.invincible).toBe(true)
  })

  it('必殺技の命中後も通常攻撃にはキャンセルできない', () => {
    target(32)
    frame(KEY_CODE_A, true)
    advance(28)
    const sword = shots()[0]
    frame(KEY_CODE_A)
    advance(16)
    expect(shots()[0]).toBe(sword)
    expect(sword.hitCircles).toHaveLength(5)
    advance(12)
    expect(player.invincible).toBe(true)
    expect(shots()).toHaveLength(0)
  })

  it('投げ終えたナイフが遅れて当たっても、空振り中の長剣から必殺技には繋がらない', () => {
    // 発動 20 + 2 投 12 + 硬直 16 フレームが終わり、長剣を出した後に初弾が届く距離に置く
    player.y = 220
    const enemy = target(198)
    frame(KEY_CODE_B, true)
    advance(47)
    frame(KEY_CODE_A)
    advance(2)
    expect(enemy.status?.hp).toBe(4)
    frame(KEY_CODE_B, true)
    advance(26)
    expect(state.specialChargeFrames).toBe(0)
    expect(enemy.status?.hp).toBe(3)
  })

  it('空振りでは先行入力した 2 撃目が出ない', () => {
    frame(KEY_CODE_B)
    advance(6)
    frame(KEY_CODE_B)
    advance(10)
    expect(player.y).toBe(160)
    expect(shots()).toHaveLength(0)
  })

  it('通常の 3 撃目にはキャンセルできない', () => {
    const enemy = target(32)
    frame(KEY_CODE_B)
    advance(6)
    frame(KEY_CODE_B)
    advance(14)
    expect(enemy.status?.hp).toBe(3)
    frame(KEY_CODE_B)
    advance(15)
    expect(enemy.status?.hp).toBe(3)
    expect(shots()).toHaveLength(0)
  })

  it.each([1, 2, 3, 4, 6, 7, 8, 9])('向き %i で 20 フレーム停止後、左右にずらした 2 本を 6 フレーム差で投げる', direction => {
    // どの方向でも射程内にマップ端が来ないようにする
    stage.field.mapWidth = stage.field.mapHeight = 640
    player.position.set(320, 320)
    state.direction = direction
    const [dx, dy] = calcMoveXY(direction, 1)
    frame(KEY_CODE_B, true)
    advance(19)
    expect(shots()).toHaveLength(0)
    frame()
    expect(shots()).toHaveLength(1)
    expect(player.invincible).toBe(true)
    advance(5)
    expect(shots()).toHaveLength(1)
    frame()
    expect(shots()).toHaveLength(2)
    shots().forEach((shot, i) => {
      const distance = i === 0 ? 42 : 6
      const offset = i === 0 ? -4 : 4
      expect(shot.x).toBeCloseTo(player.x + dx * distance - dy * offset)
      expect(shot.y).toBeCloseTo(player.y + dy * distance + dx * offset)
      expect(shot.rotation).toBeCloseTo(Math.atan2(dx, -dy))
    })
    advance(22)
    expect(player.invincible).toBe(false)
    expect(state.attacking).toBe(false)
    expect(shots()).toHaveLength(2)
    advance(18)
    expect(shots()).toHaveLength(0)
    expect(stage.actorsMap.get('effect')).toHaveLength(0)
  })

  it('それぞれ最初に当たった敵で消え、奥の敵には当たらない', () => {
    const first = target(78)
    const second = target(115)
    frame(KEY_CODE_B, true)
    advance(60)
    expect(first.status?.hp).toBe(3)
    expect(second.status?.hp).toBe(5)
    expect(shots()).toHaveLength(0)
  })

  it('壁に当たったら消え、壁越しに命中しない', () => {
    stage.field.walls.push({ x: 144, y: 112, width: 32, height: 16 })
    const enemy = target(72)
    frame(KEY_CODE_B, true)
    advance(36)
    expect(shots()).toHaveLength(0)
    expect(enemy.status?.hp).toBe(5)
  })

  it('プレイ範囲の端で消え、画面外の増援まで飛んでいかない', () => {
    stage.field.playBounds = { left: 0, top: 120, right: 320, bottom: 240 }
    const enemy = target(72)
    frame(KEY_CODE_B, true)
    advance(36)
    expect(shots()).toHaveLength(0)
    expect(stage.actorsMap.get('effect')).toHaveLength(0)
    expect(enemy.status?.hp).toBe(5)
  })

  it('長剣の必殺技は10フレーム踏み込み、停止後に波全体の判定が再発生する', () => {
    player.invincible = true
    frame(KEY_CODE_A, true)
    advance(19)
    expect(shots()).toHaveLength(0)
    frame()
    expect(shots()).toHaveLength(1)
    expect(player.y).toBe(152)
    const sword = shots()[0]
    advance(5)
    expect(sword.hitCircles).toHaveLength(1)
    advance(4)
    expect(player.y).toBe(80)
    expect(state.attacking).toBe(true)
    advance(3)
    const wave = sword.hitCircles
    expect(wave).toHaveLength(5)
    expect(player.y).toBe(80)
    advance(2)
    expect(sword.hitCircles).toHaveLength(0)
    expect(player.y).toBe(80)
    for (let i = 1; i <= 10; i++) {
      frame()
      expect(state.attacking).toBe(false)
      expect(sword.hitCircles).toEqual(wave)
      expect(player.y).toBe(80)
      expect(sword.y).toBe(player.y - 6)
    }
    frame()
    expect(state.attacking).toBe(false)
    expect(player.passThroughActors).toBe(false)
    expect(shots()).toHaveLength(0)
    advance(17)
    expect(player.invincible).toBe(true)
  })

  it('手前の敵には各段で 1 回ずつ命中し、踏み込みを阻まれたときは奥の敵には届かない', () => {
    const near = target(32)
    const far = target(116)
    frame(KEY_CODE_A, true)
    advance(26)
    expect(near.status?.hp).toBe(3)
    expect(stage.hitStopFrame).toBe(6)
    advance(6 + 8)
    expect(near.status?.hp).toBe(3)
    expect(far.status?.hp).toBe(5)
    frame()
    expect(stage.hitStopFrame).toBe(6)
    expect(near.status?.hp).toBe(1)
    expect(Text).toHaveBeenLastCalledWith(expect.objectContaining({ text: '2HIT' }))
    advance(6 + 9 + 1)
    expect(shots()).toHaveLength(0)
    expect(near.status?.hp).toBe(1)
    expect(far.status?.hp).toBe(5)
    expect(player.y).toBeGreaterThan(near.y)
    expect(player.passThroughActors).toBe(false)
  })
})
