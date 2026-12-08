import { Camera } from '@/game/03/Camera'
import { Character } from '@/game/03/Character'
import { World } from '@/game/03/World'
import { MoveResult, Routine } from '@/game/03/routine'

// 毎フレーム同じ行動を要求し、受け取った結果を results に記録するルーチン
function constantRoutine(moveX: number, moveY: number, direction: number, results: MoveResult[] = []): Routine {
  return function* () {
    while (true) {
      results.push(yield { moveX, moveY, direction })
    }
  }
}

describe('World', () => {
  it('ぶつからなければ要求どおりに動き、向きも変わる', () => {
    const chara = new Character(50, 50, constantRoutine(2, 1, 3))
    const world = new World([])
    world.addCharacter(chara)
    world.step()
    expect([chara.x, chara.y, chara.currentDirection]).toEqual([52, 51, 3])
  })

  it('壁に当たると接する位置で止まり、もう片方の軸は滑る。結果は次のフレームでルーチンに渡る', () => {
    const results: MoveResult[] = []
    // 当たり判定の右端は x + 12。壁の左端は 100
    const chara = new Character(80, 50, constantRoutine(10, 1, 3, results))
    const world = new World([{ x: 100, y: 0, width: 16, height: 200 }])
    world.addCharacter(chara)
    world.step()
    expect([chara.x, chara.y]).toEqual([88, 51])
    world.step()
    expect(results[0]).toEqual({ movedX: 8, movedY: 1, blocked: true })
  })

  it('他キャラにはめり込まない', () => {
    const mover = new Character(0, 0, constantRoutine(100, 0, 6))
    const wall = new Character(50, 0)
    const world = new World([])
    world.addCharacter(mover)
    world.addCharacter(wall)
    world.step()
    expect(mover.x).toBeCloseTo(26)
  })

  it('ルーチンが無いキャラは動かない', () => {
    const chara = new Character(10, 10)
    const world = new World([])
    world.addCharacter(chara)
    world.step()
    expect([chara.x, chara.y]).toEqual([10, 10])
  })
})

describe('Camera', () => {
  const camera = () => new Camera({ width: 320, height: 240 }, { width: 416, height: 352 })

  it('対象が画面中央付近ならスクロールしない', () => {
    const c = camera()
    c.follow({ x: 160, y: 120 })
    expect([c.offsetX, c.offsetY]).toEqual([0, 0])
  })
  it('画面端から margin 以内に入るとスクロールする', () => {
    const c = camera()
    c.follow({ x: 250, y: 120 })
    expect(c.offsetX).toBe(-26)
  })
  it('世界の外は映さない', () => {
    const c = camera()
    c.follow({ x: 10000, y: 10000 })
    expect([c.offsetX, c.offsetY]).toEqual([-96, -112])
  })
})
