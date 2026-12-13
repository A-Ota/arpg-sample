export type Dir8State = {
  direction: number
}

export function calcMoveXY (direction: number, speed: number): [number, number] {
  const slantSpeed = speed * 0.7
  switch (direction) {
    case 1:
      return [-slantSpeed, slantSpeed]
    case 2:
      return [0, speed]
    case 3:
      return [slantSpeed, slantSpeed]
    case 4:
      return [-speed, 0]
    case 6:
      return [speed, 0]
    case 7:
      return [-slantSpeed, -slantSpeed]
    case 8:
      return [0, -speed]
    case 9:
      return [slantSpeed, -slantSpeed]
  }
  return [0, 0]
}

export interface RectLike {
  x: number
  y: number
  width: number
  height: number
}

// 浮動小数点の誤差で「ぴったり接している」状態を重なりと判定しないための許容量
const EPSILON = 1e-6

/**
 * 矩形 rect を指定の軸方向に distance だけ動かしたとき、壁にぶつからずに進める距離を返す。
 * 壁にぶつかる場合は、壁の辺にぴったり接する位置までの距離になる。
 * 移動開始時点ですでに重なっている壁は無視する（埋まった状態から抜け出せるようにする）。
 * 移動経路全体を連続的に調べるため、速度が大きくてもすり抜けない。
 */
export function sweepRect (rect: RectLike, axis: 'x' | 'y', distance: number, walls: readonly RectLike[]): number {
  if (distance === 0) {
    return 0
  }
  // 移動方向の軸と、それに直交する軸
  const [pos, size, crossPos, crossSize] = axis === 'x'
    ? [rect.x, rect.width, rect.y, rect.height]
    : [rect.y, rect.height, rect.x, rect.width]
  let allowed = distance
  walls.forEach(wall => {
    const [wallPos, wallSize, wallCrossPos, wallCrossSize] = axis === 'x'
      ? [wall.x, wall.width, wall.y, wall.height]
      : [wall.y, wall.height, wall.x, wall.width]
    // 直交する軸で重なっていない壁にはぶつからない（辺が接しているだけなら沿って動ける）
    if (crossPos >= wallCrossPos + wallCrossSize - EPSILON || crossPos + crossSize <= wallCrossPos + EPSILON) {
      return
    }
    if (distance > 0) {
      // 進行方向の前方にある壁までの隙間
      const gap = wallPos - (pos + size)
      if (gap >= -EPSILON && gap < allowed) {
        allowed = Math.max(0, gap)
      }
    } else {
      const gap = (wallPos + wallSize) - pos
      if (gap <= EPSILON && gap > allowed) {
        allowed = Math.min(0, gap)
      }
    }
  })
  return allowed
}
