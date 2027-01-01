import './game04-stage-mocks'
import type { Application } from 'pixi.js'
import { Actor } from '@/game/04/actor/Actor'
import { EmptyAppearance } from '@/game/04/appearance/EmptyAppearance'
import { BodyAttackRoutine } from '@/game/04/routine/attack/BodyAttackRoutine'
import { EmptyRoutine } from '@/game/04/routine/EmptyRoutine'
import { Field } from '@/game/04/stage/Field'
import { KEY_CODE_PAUSE, Stage } from '@/game/04/stage/Stage'
import { SPAWN_INTERVAL } from '@/game/04/stage/master/StageMasterSurvival'

describe('トレーニングの生存時間と増援', () => {
  let stage: Stage
  const bounds = { left: 32, top: 16, right: 464, bottom: 432 }
  const enemies = () => stage.actorsMap.get('enemy') ?? []

  beforeEach(() => {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, '6', jest.fn())
    stage.field = new Field()
    stage.field.loadTiledMap = jest.fn()
    stage.field.mapWidth = 496
    stage.field.mapHeight = 464
    stage.field.playBounds = bounds
    stage.master.start(stage)
    // 体当たりによる追加のヒットストップを防ぐ
    const player = stage.player
    if (player) player.invincible = true
  })
  afterEach(() => stage.dispose())

  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }

  function beforeLastFrame (): void {
    // 経路探索を 1 分間繰り返さず、最後の 1 秒だけ敵の移動と衝突も進める
    for (let i = 0; i < 59 * 60; i++) stage.master.update()
    advance(59)
  }

  it('03 のウィッチはマップの定義どおり初期配置も増援も Lv.3 になる', () => {
    const levels = () => enemies().filter(enemy => enemy.status?.enemy === 'witch').map(enemy => enemy.status?.level)
    expect(levels()).toEqual([3])
    for (let i = 0; i < 3 * SPAWN_INTERVAL; i++) stage.master.update()
    expect(levels()).toEqual([3, 3])
    expect(enemies().filter(enemy => enemy.status?.level != null)).toHaveLength(2)
  })

  it('一時停止とヒットストップを除いた 60 フレームごとに 1 カウント減る', () => {
    expect(stage.battle.survivalCount).toBe(60)
    advance(59)
    stage.paused = true
    advance(120)
    stage.paused = false
    stage.hitStop(6)
    advance(6)
    expect(stage.battle.survivalCount).toBe(60)
    advance(1)
    expect(stage.battle.survivalCount).toBe(59)
  })

  it('敵が残っていても 60 カウント生存すると戦闘を止め、演出後に 1 回だけクリアする', () => {
    beforeLastFrame()
    expect(stage.battle.survivalCount).toBe(1)
    expect(stage.master.isClear(stage)).toBe(false)
    expect(stage.actorsMap.get('ui')).toHaveLength(0)
    advance(1)
    expect(stage.battle.survivalCount).toBe(0)
    expect(stage.master.isClear(stage)).toBe(true)
    const updateEnemy = jest.spyOn(enemies()[0], 'update')
    advance(1)
    expect(stage.actorsMap.get('ui')).toHaveLength(1)
    expect(stage.onClear).not.toHaveBeenCalled()
    advance(240)
    expect(updateEnemy).not.toHaveBeenCalled()
    expect(stage.battle.survivalCount).toBe(0)
    expect(stage.onClear).toHaveBeenCalledTimes(1)
  })

  it('最後のフレームに致命傷を受けたら、カウントが 0 でもクリアしない', () => {
    beforeLastFrame()
    const player = stage.player
    if (!player?.status) throw new Error('プレイヤーが未配置')
    player.invincible = false
    player.status.hp = 1
    stage.addActor(new Actor(new EmptyAppearance(), new BodyAttackRoutine(player)), 'enemyShot')
    advance(1)
    expect(player.status.hp).toBe(0)
    expect(stage.battle.survivalCount).toBe(0)
    expect(stage.master.isClear(stage)).toBe(false)
    advance(150)
    expect(stage.onClear).not.toHaveBeenCalled()
  })

  it('F3 の一時停止中は増援とヒットストップを進めず、再開時にスローを維持する', () => {
    const pressPause = () => {
      stage.input.isPressed = key => key === KEY_CODE_PAUSE
      stage.update()
      stage.input.isPressed = () => false
    }
    stage.slow = true
    advance(SPAWN_INTERVAL - 1)
    stage.hitStop(2)
    const updateSlime = jest.spyOn(enemies()[2], 'update')
    pressPause()
    advance(SPAWN_INTERVAL * 2)
    expect(stage.paused).toBe(true)
    expect(updateSlime).not.toHaveBeenCalled()
    expect(stage.hitStopFrame).toBe(2)
    expect(enemies()).toHaveLength(3)
    pressPause()
    expect(stage.paused).toBe(false)
    expect(stage.slow).toBe(true)
    advance(2)
    expect(enemies()).toHaveLength(3)
    advance(1)
    expect(enemies()).toHaveLength(4)
  })

  it('全滅しても続き、ヒットストップを除く一定間隔で上・下・左・右から入る', () => {
    expect(enemies()).toHaveLength(3)
    enemies().forEach(enemy => enemy.kill())
    advance(SPAWN_INTERVAL - 1)
    stage.hitStop(6)
    advance(6)
    expect(enemies()).toHaveLength(0)
    expect(stage.actorsMap.get('ui')).toHaveLength(0)
    advance(1)
    const [top] = enemies()
    expect(top.y).toBeLessThan(bounds.top)
    expect(stage.actorsMap.get('enemyShot')).toHaveLength(1)
    advance(SPAWN_INTERVAL - 1)
    expect(enemies()).toHaveLength(1)
    expect(top.y).toBeGreaterThan(bounds.top)
    advance(1)
    const bottom = enemies()[1]
    expect(bottom.y).toBeGreaterThan(bounds.bottom)
    advance(SPAWN_INTERVAL)
    expect(bottom.y).toBeLessThan(bounds.bottom)
    const left = enemies()[2]
    expect(left.x).toBeLessThan(bounds.left)
    advance(SPAWN_INTERVAL)
    expect(left.x).toBeGreaterThan(bounds.left)
    const right = enemies()[3]
    expect(right.x).toBeGreaterThan(bounds.right)
    advance(60)
    expect(right.x).toBeLessThan(bounds.right)
  })

  it('上の出現位置がふさがっていたら下から1体だけ出す', () => {
    enemies()[0].position.set(248, 4)
    for (let i = 0; i < SPAWN_INTERVAL; i++) stage.master.update()
    expect(enemies()).toHaveLength(4)
    expect(enemies()[3].y).toBeGreaterThan(bounds.bottom)
  })

  it('同時出現数の上限に達したら、空きができた次の周期に補充する', () => {
    for (let i = 0; i < 9; i++) {
      stage.addActor(new Actor(new EmptyAppearance(), new EmptyRoutine()), 'enemy')
    }
    advance(SPAWN_INTERVAL)
    expect(enemies()).toHaveLength(12)
    enemies()[0].kill()
    advance(SPAWN_INTERVAL - 1)
    expect(enemies()).toHaveLength(11)
    advance(1)
    expect(enemies()).toHaveLength(12)
  })

  it('プレイヤーがいなくなったら追加しない', () => {
    stage.player?.kill()
    advance(SPAWN_INTERVAL * 2)
    expect(enemies()).toHaveLength(3)
    expect(stage.battle.survivalCount).toBe(60)
    expect(stage.master.isClear(stage)).toBe(false)
  })
})
