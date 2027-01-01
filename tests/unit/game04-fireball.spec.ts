import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { actionResources, assignAction, buyAction, equipActions, initialLoadout } from '@/game/04/action/Loadout'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { FIREWALL } from '@/game/04/routine/attack/FireballRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { DamagedRoutine } from '@/game/04/routine/interrupt/DamagedRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_SPECIAL, KEY_CODE_X, Stage } from '@/game/04/stage/Stage'
import { calcMoveXY, Dir8State } from '@/game/04/Util'

it('ファイヤーボールは装備したレベルに応じて杖と火球、強化後は火柱も読み込む', () => {
  const loadout = initialLoadout()
  const run = { gold: 200, loadout }
  const urls = () => actionResources(equipActions(loadout)).map(r => typeof r === 'string' ? r : r.src)
  const dir = '/arpg-sample/images/game/04/attack/'
  expect(buyAction(run, 'fireball')).toBe(true)
  expect(urls()).not.toContain(dir + 'rod.json')
  assignAction(loadout, 'X', 'fireball')
  expect(urls()).toEqual(expect.arrayContaining([dir + 'rod.json', dir + 'fireball.json']))
  expect(urls()).not.toContain(dir + 'firewall.json')
  expect(equipActions(loadout).X?.special).toBeUndefined()
  expect(buyAction(run, 'fireball')).toBe(true)
  expect(urls()).toContain(dir + 'firewall.json')
  expect(equipActions(loadout).X?.special).toBeDefined()
})

describe('ファイヤーボール', () => {
  let stage: Stage
  let player: Actor
  let state: Dir8State
  let pressed: number | undefined
  let special: boolean

  beforeEach(() => {
    const loadout = initialLoadout()
    loadout.levels.fireball = 2
    assignAction(loadout, 'X', 'fireball')
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: key => key === KEY_CODE_SPECIAL && special,
      isReleased: () => false, enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn(), equipActions(loadout))
    stage.field = new Field()
    state = { direction: 8 }
    player = new Actor(new EmptyAppearance(), new PlayerRoutine(state), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 160)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function target (x: number, y: number): Actor {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 5, maxHp: 5 })
    enemy.position.set(x, y)
    stage.addActor(enemy, 'enemy')
    return enemy
  }
  function frame (key?: number, sp = false): void {
    pressed = key
    special = sp
    stage.update()
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) frame()
  }
  function shots (): Actor[] {
    return stage.actorsMap.get('playerShot') ?? []
  }

  it('杖には判定がなく、8 フレーム目に出た火球だけが最初の敵に当たる', () => {
    const side = target(130, 160)
    const front = target(160, 104)
    const back = target(160, 72)
    frame(KEY_CODE_X)
    advance(6)
    expect(stage.actorsMap.get('effect')?.[0]).toMatchObject({ x: 160, y: 156, hitCircles: [] })
    expect(shots()).toHaveLength(0)
    frame()
    expect(shots().map(shot => shot.y)).toEqual([146])
    advance(6)
    expect(front.status?.hp).toBe(3)
    expect(shots()).toHaveLength(0)
    expect(stage.hitStopFrame).toBe(6)
    advance(40)
    expect([side.status?.hp, back.status?.hp]).toEqual([5, 5])
    expect(stage.actorsMap.get('effect')).toHaveLength(0)
  })

  it('振り始めに被弾すると杖を片付け、発射しない', () => {
    frame(KEY_CODE_X)
    player.interrupt(new DamagedRoutine(1))
    player.hit(player)
    advance(8)
    expect(state.attacking).toBe(false)
    expect(stage.actorsMap.get('effect')).toHaveLength(0)
    expect(shots()).toHaveLength(0)
  })

  it.each([false, true])('命中時の先行入力は通常の 2 撃目がなく、必殺技にだけ繋がる（SP %s）', sp => {
    const enemy = target(160, 128)
    frame(KEY_CODE_X)
    advance(7)
    expect(stage.hitStopFrame).toBe(6)
    frame(KEY_CODE_X, sp)
    advance(6 + 9)
    expect(!!state.specialChargeFrames).toBe(sp)
    advance(27)
    expect(shots()).toHaveLength(sp ? 3 : 0)
    // 火球で吹き飛んだ敵に火柱が追いつくまで進める
    advance(6)
    expect(enemy.status?.hp).toBe(sp ? 2 : 3)
  })

  it.each([1, 2, 3, 4, 6, 7, 8, 9])('向き %i の前方で杖を振り、火柱が横並びのまま減速して止まる', direction => {
    state.direction = direction
    const [dx, dy] = calcMoveXY(direction, 1)
    frame(KEY_CODE_X, true)
    advance(20 + 6)
    expect(shots()).toHaveLength(0)
    expect(stage.actorsMap.get('effect')?.[0]).toMatchObject({ x: 160 + dx * 4, y: 160 + dy * 4 })
    let x = player.x + dx * 10
    let y = player.y + dy * 10
    let speed = Infinity
    for (let i = 0; i < FIREWALL.flight; i++) {
      frame()
      expect(shots()).toHaveLength(3)
      const center = shots()[1]
      const step = Math.hypot(center.x - x, center.y - y)
      expect(step).toBeGreaterThan(0)
      expect(step).toBeLessThan(speed)
      speed = step
      x = center.x
      y = center.y
    }
    expect(speed).toBeLessThan(1)
    const distance = 10 + FIREWALL.speed * FIREWALL.flight
    const positions = shots().map(shot => [shot.x, shot.y])
    shots().forEach((shot, i) => {
      const offset = (i - 1) * 26
      expect(shot.x).toBeCloseTo(160 + dx * distance - dy * offset)
      expect(shot.y).toBeCloseTo(160 + dy * distance + dx * offset)
      expect(shot.rotation).toBe(0)
    })
    advance(FIREWALL.hold)
    expect(shots().map(shot => [shot.x, shot.y])).toEqual(positions)
    expect(player.invincible).toBe(false)
    frame()
    expect(shots()).toHaveLength(0)
  })

  it('硬直後に火柱が当たっても発射元の SP を記録し、同じ杖の通常攻撃は使える', () => {
    frame(KEY_CODE_X, true)
    advance(55)
    expect(stage.actionLog).toBeUndefined()
    expect(stage.battle.combo.active).toBe(false)
    target(160, 102)
    frame()
    expect(stage.battle.combo).toEqual({ active: true, usedSpecials: ['X'] })
    const points = stage.battle.stamina.points
    frame(KEY_CODE_X, true)
    advance(6)
    expect(stage.battle.stamina.points).toBe(points)
    expect(stage.actionLog).toBeUndefined()
    frame(KEY_CODE_X)
    expect(stage.actionLog?.snapshot()).toMatchObject({ motion: 1, charging: false })
  })

  it('飛行中と停止後に別々の敵に当たると、2 回命中した中央の火柱だけが消える', () => {
    const first = target(160, 128)
    frame(KEY_CODE_X, true)
    advance(27)
    const [left, center, right] = shots()
    expect(first.status?.hp).toBe(4)
    advance(6 + FIREWALL.flight)
    expect(center.exists).toBe(true)
    const second = target(160, 85)
    frame()
    expect(second.status?.hp).toBe(4)
    expect(center.exists).toBe(false)
    expect(shots()).toEqual([left, right])
  })

  it('2 本に重なっても発動位置から 1 回だけ押し返し、同じ敵への再命中で片方だけ消える', () => {
    frame(KEY_CODE_X, true)
    advance(55)
    player.position.set(230, 80)
    const enemy = target(173, 102)
    const [left, center, right] = shots()
    frame()
    expect(enemy.status?.hp).toBe(4)
    advance(6 + 5 + 1)
    expect(enemy.x).toBeCloseTo(173 + 4 * 13 / Math.hypot(13, 58))
    expect(enemy.y).toBeCloseTo(102 - 4 * 58 / Math.hypot(13, 58))
    advance(23)
    expect(shots()).toEqual([left, center, right])
    enemy.position.set(173, 102)
    frame()
    expect(enemy.status?.hp).toBe(3)
    expect(shots()).toEqual([left, right])
  })

  it('杖先までに壁があれば弾は消え、杖は弾かれず最後まで振れる', () => {
    stage.field.walls.push({ x: 144, y: 128, width: 32, height: 16 })
    const enemy = target(160, 112)
    frame(KEY_CODE_X)
    advance(7)
    expect(shots()).toHaveLength(0)
    expect(state.attacking).toBe(true)
    advance(20)
    expect(enemy.status?.hp).toBe(5)
  })

  it('横に並べるとき壁を越える火柱だけ消え、残りはプレイ範囲の端で消える', () => {
    stage.field.walls.push({ x: 128, y: 112, width: 16, height: 32 })
    stage.field.playBounds = { left: 0, top: 120, right: 320, bottom: 240 }
    frame(KEY_CODE_X, true)
    advance(27)
    expect(shots().map(shot => shot.x)).toEqual([160, 186])
    advance(6)
    expect(shots()).toHaveLength(0)
  })
})
