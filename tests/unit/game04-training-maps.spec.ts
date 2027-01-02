import './game04-stage-mocks'
import { Application, Assets } from 'pixi.js'
import { Stage } from '@/game/04/stage/Stage'
import { SPAWN_INTERVAL } from '@/game/04/stage/master/StageMasterSurvival'
import training00 from '../../public/images/game/04/map/training-00.json'
import training01 from '../../public/images/game/04/map/training-01.json'
import training02 from '../../public/images/game/04/map/training-02.json'

// 描画を省き、実際のマップの壁・穴を使って入口からの追跡を確認する
jest.doMock('@pixi/tilemap', () => ({}))
const { Field } = jest.requireActual('@/game/04/stage/Field') as typeof import('@/game/04/stage/Field')

describe('トレーニングの入口と障害物', () => {
  let stage: Stage
  const enemies = () => stage.actorsMap.get('enemy') ?? []

  function start (id: string, no: string, map: typeof training00): void {
    const app = { stage: { addChild: jest.fn() }, ticker: { remove: jest.fn() } } as unknown as Application
    stage = new Stage(app, {
      isPressed: () => false, isPressing: () => false, isReleased: () => false,
      enterUpdate: jest.fn(), leaveUpdate: jest.fn(), reset: jest.fn()
    }, id, jest.fn())
    stage.field = new Field()
    const get = jest.spyOn(Assets, 'get')
      .mockReturnValueOnce({ ...map, layers: map.layers.filter(layer => layer.name === 'collision') })
      .mockReturnValueOnce({})
      .mockReturnValueOnce({ tilecount: 0 })
    stage.master.start(stage)
    const mapDir = '/arpg-sample/images/game/04/map/'
    expect(get).toHaveBeenCalledWith(mapDir + 'training-' + no + '.json')
    expect(get).toHaveBeenCalledWith(mapDir + 'mapchip.png')
    expect(get).toHaveBeenCalledWith(mapDir + 'mapchip.json')
    expect(enemies()).toHaveLength(0)
    if (stage.player) stage.player.invincible = true
  }

  afterEach(() => {
    stage.dispose()
    jest.restoreAllMocks()
  })

  function advance (frames: number): void {
    for (let i = 0; i < frames; i++) stage.update()
  }

  it('00 は開始直後の右入口から、上、右と交互に入る', () => {
    start('7', '00', training00)
    advance(1)
    expect(enemies()[0].x).toBeGreaterThan(464)
    advance(SPAWN_INTERVAL - 1)
    expect(enemies()).toHaveLength(1)
    advance(1)
    expect(enemies()[1].y).toBeLessThan(16)
    advance(SPAWN_INTERVAL)
    expect(enemies()[2].x).toBeGreaterThan(464)
  })

  it.each(['01', '02'])('%s は左からスライム、右からコウモリが中央に到達する', no => {
    if (no === '01') start('8', no, training01)
    else start('9', no, training02)
    // 02 の穴は左右にそれぞれ幅 2 タイル、高さ 17 タイル
    expect(stage.field.pits).toHaveLength(no === '01' ? 0 : 2 * 17 * 2)
    advance(1)
    const left = enemies()[0]
    expect(left.x).toBeLessThan(32)
    expect(Math.floor(left.y / 16)).toBe(9)
    advance(SPAWN_INTERVAL)
    const right = enemies()[1]
    expect(left.status?.enemy).toBe('slime')
    expect(right.status?.enemy).toBe('bat')
    expect(right.x).toBeGreaterThan(464)
    expect(Math.floor(right.y / 16)).toBe(19)
    expect(left.y).toBeGreaterThan(228)
    // コウモリは壁を上から迂回し、穴ならその上を通って対岸へ出る
    advance(180)
    if (no === '02') expect(stage.field.isPit(right)).toBe(true)
    advance(SPAWN_INTERVAL - 180)
    if (no === '01') expect(right.y).toBeLessThan(228)
    else expect(right.x).toBeLessThan(368)
    advance(500)
    for (const enemy of [left, right]) {
      expect(enemy.exists).toBe(true)
      expect(Math.hypot(enemy.x - 248, enemy.y - 228)).toBeLessThan(32)
    }
  })
})
