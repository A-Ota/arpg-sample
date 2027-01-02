// 敵味方で共通の必殺技の発動演出（フレーム）
export const SPECIAL_CHARGE_FRAMES = 20
// プレイヤーと地上の敵の足元。円全体が穴に入ると落下する（px）
export const PIT_FALL_RADIUS = 5

export type Dir8State = {
  direction: number,
  attacking?: boolean
  dash?: 'ready' | 'run'
  // 必殺技の発動演出の残りフレーム数。時間を止めるかは術者が決める
  specialChargeFrames?: number
  // ワープで姿が消えるまでの進み具合（0 で通常、1 で消失）。出現時は逆にたどる
  warpProgress?: number
  // ジャンプで地面から浮いている高さ（ピクセル）。見た目だけに使い、体の絵をこの分だけ上にずらす（影と当たり判定は地面に残る）
  jumpHeight?: number
}

// 移動や射撃の角度はそのままに、見た目だけをテンキーの 8 方向に丸める
const DIRECTIONS = [6, 3, 2, 1, 4, 7, 8, 9]
export function direction8 (dx: number, dy: number): number {
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
  return DIRECTIONS[(sector + 8) % 8]
}

// 上向きの絵と判定をテンキーの 8 方向へ回す角度（ラジアン）
const DIRECTION_DEGREES: Record<number, number> = {
  8: 0, 9: 45, 6: 90, 3: 135, 2: 180, 1: 225, 4: 270, 7: 315
}
export function directionRotation (direction: number): number {
  return DIRECTION_DEGREES[direction] * Math.PI / 180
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

export interface CircleLike {
  x: number
  y: number
  radius: number
}

// 浮動小数点の誤差で「ぴったり接している」状態を重なりと判定しないための許容量
export const EPSILON = 1e-6

// 矩形の左上を原点とする足元の座標。半径 0 は中心点、円は接するだけなら重なりに含めない
export function footOverlapsRect (x: number, y: number, width: number, height: number, radius: number): boolean {
  if (radius === 0) return x >= 0 && x < width && y >= 0 && y < height
  const dx = Math.max(0, -x, x - width)
  const dy = Math.max(0, -y, y - height)
  return dx * dx + dy * dy < radius * radius - EPSILON
}

// 円の一覧 a と b から、重なっている組（接しているだけは除く）を 1 つ探して返す。なければ null
export function findOverlap (a: readonly CircleLike[], b: readonly CircleLike[]): [CircleLike, CircleLike] | null {
  for (const ca of a) {
    for (const cb of b) {
      const r = ca.radius + cb.radius
      if ((ca.x - cb.x) ** 2 + (ca.y - cb.y) ** 2 < r * r - EPSILON) {
        return [ca, cb]
      }
    }
  }
  return null
}

// 円の一覧 a と b に、重なっている組（接しているだけは除く）が 1 つでもあれば true
export function circlesOverlap (a: readonly CircleLike[], b: readonly CircleLike[]): boolean {
  return findOverlap(a, b) != null
}

// 円の中心から矩形までの最短距離で判定する。壁の角や辺にぴったり触れた場合も接触とする
export function circleTouchesRect (circle: CircleLike, rect: RectLike): boolean {
  const dx = Math.max(rect.x - circle.x, 0, circle.x - (rect.x + rect.width))
  const dy = Math.max(rect.y - circle.y, 0, circle.y - (rect.y + rect.height))
  return dx * dx + dy * dy <= circle.radius * circle.radius + EPSILON
}

type Point = { x: number, y: number }

// 最初に接触した円について、タイルの継ぎ目では円の中心に一番近い接触点を選ぶ
export function findWallContact (origin: Point, circles: readonly CircleLike[], walls: readonly RectLike[]): Point | null {
  for (const circle of circles) {
    let closest: Point | null = null
    let bestDistance = Infinity
    for (const wall of walls) {
      if (!circleTouchesRect(circle, wall)) continue
      const x = Math.max(wall.x, Math.min(wall.x + wall.width, circle.x))
      const y = Math.max(wall.y, Math.min(wall.y + wall.height, circle.y))
      const distance = (circle.x - x) ** 2 + (circle.y - y) ** 2
      if (distance === 0) return wallEntryPoint(origin, circle, wall)
      if (distance < bestDistance) {
        bestDistance = distance
        closest = { x, y }
      }
    }
    if (closest) return closest
  }
  return null
}

// 判定の中心まで壁にめり込んだら、武器の根元から中心へ結んだ線が壁に入る位置に出す
function wallEntryPoint (origin: Point, center: Point, wall: RectLike): Point {
  const dx = center.x - origin.x
  const dy = center.y - origin.y
  const right = wall.x + wall.width
  const bottom = wall.y + wall.height
  const tx = origin.x < wall.x ? (wall.x - origin.x) / dx : origin.x > right ? (right - origin.x) / dx : 0
  const ty = origin.y < wall.y ? (wall.y - origin.y) / dy : origin.y > bottom ? (bottom - origin.y) / dy : 0
  const t = Math.max(tx, ty)
  return { x: origin.x + dx * t, y: origin.y + dy * t }
}

// 重なっている円 a と b の接点（中心どうしを結ぶ線分を半径の比で分けた点）
export function contactPoint (a: CircleLike, b: CircleLike): { x: number, y: number } {
  const t = a.radius / (a.radius + b.radius)
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

/**
 * 円 a を (dx, dy) だけ動かしたとき、静止している円 b に接触するまでに進める割合 (0〜1) を返す。
 * 当たらなければ 1。
 * すでに接触または重なっている場合は、離れる向き（接線方向を含む）の移動だけを許す。
 * 移動経路全体を連続的に調べるため、速度が大きくてもすり抜けない。
 */
export function sweepCircle (a: CircleLike, dx: number, dy: number, b: CircleLike): number {
  const qa = dx * dx + dy * dy
  if (qa === 0) {
    return 1
  }
  const px = a.x - b.x
  const py = a.y - b.y
  const r = a.radius + b.radius
  // |p + t·d|² = r² を t について解く（qa·t² + qb·t + qc = 0）
  const qb = 2 * (dx * px + dy * py)
  const qc = px * px + py * py - r * r
  // 離れる向き、または接線方向の移動なら当たらない
  if (qb >= 0) {
    return 1
  }
  // 接触・重なっている状態から近づこうとしている
  if (qc <= 0) {
    return 0
  }
  const discriminant = qb * qb - 4 * qa * qc
  if (discriminant <= 0) {
    return 1
  }
  const t = (-qb - Math.sqrt(discriminant)) / (2 * qa)
  return Math.min(1, Math.max(0, t))
}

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

// ジェネレーターを 1 フレーム進める。終わったら null を返す
export function step (generator: Generator | null): Generator | null {
  if (generator == null) {
    return null
  }
  return generator.next().done ? null : generator
}
