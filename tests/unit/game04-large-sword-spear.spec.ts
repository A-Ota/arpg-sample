import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { assignAction, buyAction, equipActions, initialLoadout, maxOutActions } from '@/game/04/action/Loadout'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { SlimeRoutine } from '@/game/04/routine/actor/SlimeRoutine'
import { PlayerRoutine } from '@/game/04/routine/actor/PlayerRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { CHARACTER_HIT_CIRCLES } from '@/game/04/stage/master/StageMasterBase'
import { KEY_CODE_A, KEY_CODE_B, KEY_CODE_RIGHT, KEY_CODE_SPECIAL, Stage } from '@/game/04/stage/Stage'
import { calcMoveXY, Dir8State } from '@/game/04/Util'

describe('ラージソードとスピア', () => {
  let stage: Stage
  let player: Actor
  let state: Dir8State
  let pressed: number | undefined
  const held = new Set<number>()

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    const loadout = initialLoadout()
    maxOutActions(loadout)
    assignAction(loadout, 'A', 'largeSword')
    assignAction(loadout, 'B', 'spear')
    held.clear()
    stage = new Stage(app, {
      isPressed: key => key === pressed, isPressing: key => held.has(key), isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '4', jest.fn(), equipActions(loadout))
    stage.field = new Field()
    state = { direction: 8 }
    player = new Actor(new EmptyAppearance(), new PlayerRoutine(state), CHARACTER_HIT_CIRCLES)
    player.position.set(160, 160)
    stage.addActor(player, 'player')
  })
  afterEach(() => stage.dispose())

  function target (dx: number, dy: number): Actor {
    const enemy = new Actor(new EmptyAppearance(), new EmptyRoutine(), CHARACTER_HIT_CIRCLES, { hp: 20, maxHp: 20 })
    enemy.position.set(player.x + dx, player.y + dy)
    stage.addActor(enemy, 'enemy')
    return enemy
  }
  function frame (key?: number): void {
    pressed = key
    stage.update()
  }
  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) frame()
  }
  function weapons (): Actor[] {
    return stage.actorsMap.get('playerShot') ?? []
  }
  function special (key: number): void {
    held.add(KEY_CODE_SPECIAL)
    frame(key)
    held.clear()
    advance(19)
    expect(stage.hitStopFrame).toBe(0)
  }

  it.each(['largeSword', 'spear'] as const)('%s は購入後に装備でき、強化で連撃・必殺技の順に解放する', id => {
    const run = { loadout: initialLoadout(), gold: 300 }
    expect(run.loadout.levels[id]).toBeUndefined()
    for (let level = 1; level <= 3; level++) {
      expect(buyAction(run, id)).toBe(true)
      if (level === 1) assignAction(run.loadout, 'X', id)
      const action = equipActions(run.loadout).X
      expect(action?.followUps).toHaveLength(level >= 2 ? 1 : 0)
      expect(!!action?.special).toBe(level === 3)
    }
    expect(run.gold).toBe(0)
  })

  it('大剣は 4F 構えてから 2F ごとに 1 コマ進み、返しだけ 12px 踏み込む', () => {
    const counts = [0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 3, 3, 3, 3, 0, 0]
    target(-40, -20)
    for (const second of [false, true]) {
      frame(KEY_CODE_A)
      advance(3)
      expect(weapons()[0].hitCircles).toEqual([])
      for (let i = 0; i < 32; i++) {
        frame()
        const index = Math.floor(i / 2)
        const [weapon] = weapons()
        expect(stage.actionLog?.snapshot().sprite).toBe('idx_' + String(index).padStart(3, '0'))
        expect(weapon.hitCircles).toHaveLength(counts[index])
        if (index === 5) expect(weapon.hitCircles[0].x).toBe(second ? 24 : -24)
        if (index === 10) expect(weapon.hitCircles[2].x).toBe(second ? -32 : 32)
        advance(stage.hitStopFrame)
      }
      advance(4)
      expect(weapons()).toHaveLength(1)
      expect(player.y).toBe(second ? 148 : 160)
    }
    frame()
    expect(weapons()).toHaveLength(0)
  })

  it('大剣は 15 フレーム目から左右と正面を 1 回ずつ斬る', () => {
    const enemies = [target(-40, -20), target(0, -32), target(40, -20), target(0, 26)]
    frame(KEY_CODE_A)
    advance(13)
    expect(weapons()[0].hitCircles).toEqual([])
    frame()
    expect(enemies[0].status?.hp).toBe(17)
    advance(45)
    expect(enemies.map(enemy => enemy.status?.hp)).toEqual([17, 17, 17, 20])
  })

  it.each([1, 2, 3, 4, 6, 7, 8, 9])('槍は 7F 目に向き %i の前方 8px に構え、突き終わりまで手元がずれない', direction => {
    state.direction = direction
    const [dx, dy] = calcMoveXY(direction, 8)
    frame(KEY_CODE_B)
    advance(5)
    expect(weapons()).toHaveLength(0)
    for (let i = 0; i < 12; i++) {
      frame()
      const [weapon] = weapons()
      expect(weapon.x).toBeCloseTo(player.x + dx)
      expect(weapon.y).toBeCloseTo(player.y + dy)
    }
  })

  it('槍は横に逸れた敵を外し、15 フレーム目に縦に並ぶ 2 体を貫く', () => {
    const enemies = [target(0, -26), target(0, -58), target(26, -40)]
    frame(KEY_CODE_B)
    advance(13)
    expect(weapons()[0].hitCircles).toEqual([])
    frame()
    expect(enemies.map(enemy => enemy.status?.hp)).toEqual([18, 18, 20])
    advance(24)
    expect(enemies.map(enemy => enemy.status?.hp)).toEqual([18, 18, 20])
  })

  it.each([[KEY_CODE_A, 3], [KEY_CODE_B, 2]])('命中時の先行入力で 2 撃目まで繋がる（キー %i）', (key, damage) => {
    const enemy = target(0, -32)
    frame(key)
    for (let i = 0; i < 25 && !stage.hitStopFrame; i++) frame()
    expect(enemy.status?.hp).toBe(20 - damage)
    frame(key)
    advance(50)
    expect(enemy.status?.hp).toBe(20 - 2 * damage)
  })

  it('一列に追うスライムは接近するまで横に広がらず、密集した 4 体を回転斬りで倒せる', () => {
    player.invincible = true
    player.position.set(60, 120)
    state.direction = 6
    const slimes = [130, 162, 194, 226].map(x => {
      const slime = new Actor(new EmptyAppearance(), new SlimeRoutine({ direction: 4 }), CHARACTER_HIT_CIRCLES,
        { hp: 5, maxHp: 5, enemy: 'slime' })
      slime.position.set(x, 120)
      stage.addActor(slime, 'enemy')
      return slime
    })
    advance(60)
    for (const slime of slimes) expect(slime.y).toBeCloseTo(120)
    for (let i = 0; i < 150; i++) {
      frame()
      for (const [index, slime] of slimes.entries()) {
        expect(Math.abs(slime.y - 120)).toBeLessThan(32)
        for (const other of slimes.slice(index + 1)) {
          expect(Math.hypot(other.x - slime.x, other.y - slime.y)).toBeGreaterThanOrEqual(24 - 1e-6)
        }
      }
    }
    special(KEY_CODE_A)
    advance(180)
    expect(slimes.map(slime => slime.status?.hp)).toEqual([0, 0, 0, 0])
  })

  it('回転斬りは後ろの敵にも 1 周につき 1 回当たり、入力中だけ移動する', () => {
    const behind = target(0, 32)
    special(KEY_CODE_A)
    held.add(KEY_CODE_RIGHT)
    advance(5)
    expect(player.x).toBeCloseTo(164.5)
    held.clear()
    // 16F × 3 周と 9F × 3 回のヒットストップ
    advance(16 * 3 + 9 * 3 - 5)
    expect(weapons()).toHaveLength(1)
    frame()
    expect(player.x).toBeCloseTo(164.5)
    expect(behind.status?.hp).toBe(14)
    expect(state.direction).toBe(8)
    expect(weapons()).toHaveLength(0)
  })

  it('三連突きは右に 12px ずつ踏み込み、同じ敵に 3 回当たる', () => {
    state.direction = 6
    const enemy = target(58, 0)
    special(KEY_CODE_B)
    advance(6)
    for (let i = 1; i <= 3; i++) {
      advance(16)
      expect(player.x).toBe(160 + 12 * i)
      expect(enemy.status?.hp).toBe(20 - 2 * i)
    }
    advance(20)
    expect(player.invincible).toBe(false)
    expect(weapons()).toHaveLength(0)
  })

  it.each([KEY_CODE_A, KEY_CODE_B])('壁に弾かれたら残りの必殺技を中断する（キー %i）', key => {
    stage.field.walls.push({ x: 152, y: 115, width: 16, height: 16 })
    special(key)
    const contactFrame = key === KEY_CODE_A ? 1 : 13
    advance(contactFrame - 1)
    expect(player.invincible).toBe(true)
    frame()
    expect(player.invincible).toBe(false)
    expect(state.attacking).toBe(false)
    expect(weapons()).toHaveLength(0)
    const y = player.y
    advance(40)
    expect(player.y).toBe(y)
  })
})
