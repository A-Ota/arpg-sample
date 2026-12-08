import { sweepCircle, sweepRect } from '@/game/03/collision'

describe('sweepRect', () => {
  const wall = { x: 100, y: 0, width: 16, height: 100 }
  const rect = { x: 50, y: 40, width: 24, height: 24 } // 右端は 74

  it('ぶつからなければ全量進む', () => {
    expect(sweepRect(rect, 'x', 10, [wall])).toBe(10)
  })
  it('壁の手前でぴったり止まる', () => {
    expect(sweepRect(rect, 'x', 40, [wall])).toBe(26)
  })
  it('壁を飛び越えるほどの速度でもすり抜けない', () => {
    expect(sweepRect(rect, 'x', 500, [wall])).toBe(26)
  })
  it('接している状態から壁へは進めず、離れる向きには進める', () => {
    const touching = { ...rect, x: 76 }
    expect(sweepRect(touching, 'x', 5, [wall])).toBe(0)
    expect(sweepRect(touching, 'x', -5, [wall])).toBe(-5)
  })
  it('接している壁に沿って直交方向に動ける', () => {
    const touching = { ...rect, x: 76 }
    expect(sweepRect(touching, 'y', 5, [wall])).toBe(5)
  })
  it('負の方向でも壁の手前で止まる', () => {
    const left = { ...rect, x: 130 }
    expect(sweepRect(left, 'x', -50, [wall])).toBe(-14)
  })
  it('複数の壁のうち最も近い壁で止まる', () => {
    const near = { x: 80, y: 0, width: 16, height: 100 }
    expect(sweepRect(rect, 'x', 100, [wall, near])).toBe(6)
  })
  it('直交する軸で重なっていない壁は無視する', () => {
    const below = { ...rect, y: 100 }
    expect(sweepRect(below, 'x', 100, [wall])).toBe(100)
  })
  it('すでに重なっている壁は無視して抜け出せる', () => {
    const inside = { ...rect, x: 95 }
    expect(sweepRect(inside, 'x', 5, [wall])).toBe(5)
  })
})

describe('sweepCircle', () => {
  const b = { x: 100, y: 0, radius: 12 }

  it('正面衝突で接する位置まで進む', () => {
    const a = { x: 0, y: 0, radius: 12 }
    // 中心間距離 24 で接する → 76 進める
    expect(sweepCircle(a, 200, 0, b) * 200).toBeCloseTo(76)
  })
  it('届かなければ 1', () => {
    const a = { x: 0, y: 0, radius: 12 }
    expect(sweepCircle(a, 50, 0, b)).toBe(1)
  })
  it('かすらない経路なら 1', () => {
    const a = { x: 0, y: 30, radius: 12 }
    expect(sweepCircle(a, 200, 0, b)).toBe(1)
  })
  it('斜めにかすっても接する位置で止まる', () => {
    const a = { x: 0, y: 12, radius: 12 }
    const t = sweepCircle(a, 200, 0, b)
    const x = a.x + 200 * t
    expect(Math.hypot(x - b.x, a.y - b.y)).toBeCloseTo(24)
  })
  it('重なっている状態から近づく向きには進めず、離れる向きには進める', () => {
    const a = { x: 90, y: 0, radius: 12 }
    expect(sweepCircle(a, 5, 0, b)).toBe(0)
    expect(sweepCircle(a, -5, 0, b)).toBe(1)
  })
  it('移動しなければ 1', () => {
    const a = { x: 0, y: 0, radius: 12 }
    expect(sweepCircle(a, 0, 0, b)).toBe(1)
  })
})
