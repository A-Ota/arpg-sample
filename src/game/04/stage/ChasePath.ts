import type { PointData } from 'pixi.js'
import type { Actor } from '../actor/Actor'
import type { Field } from './Field'
import type { RectLike } from '../Util'

// 16px のタイルと、壁からキャラの中心までの 12px の両方に境界が合う刻み
const CELL = 4
const BLOCKED = -1

// 敵の中心が通れる場所を幅優先探索する。外周に通れない 1 マスを足し、行をまたぐ移動を防ぐ
export class ChasePath {
  private readonly stride: number
  private readonly rows: number
  private readonly terrain: Int32Array
  private readonly parent: Int32Array
  private readonly queue: Int32Array

  constructor (field: Field, actor: Actor) {
    this.stride = Math.ceil(field.mapWidth / CELL) + 2
    this.rows = Math.ceil(field.mapHeight / CELL) + 2
    this.terrain = new Int32Array(this.stride * this.rows).fill(BLOCKED)
    this.parent = new Int32Array(this.terrain.length)
    this.queue = new Int32Array(this.terrain.length)
    for (let row = 1; row < this.rows - 1; row++) {
      this.terrain.fill(0, row * this.stride + 1, (row + 1) * this.stride - 1)
    }
    // 壁は体の端で避ける。穴は地上の敵だけが中心を入れないようにする
    for (const wall of field.walls) this.block(wall, actor.hitSize / 2)
    if (!actor.holdsPitFall()) {
      for (const pit of field.pits) this.block(pit, 0)
    }
  }

  private block (rect: RectLike, margin: number): void {
    const left = Math.max(0, Math.floor((rect.x - margin) / CELL)) + 1
    const right = Math.min(this.stride - 2, Math.ceil((rect.x + rect.width + margin) / CELL)) + 1
    const top = Math.max(0, Math.floor((rect.y - margin) / CELL)) + 1
    const bottom = Math.min(this.rows - 2, Math.ceil((rect.y + rect.height + margin) / CELL)) + 1
    for (let row = top; row < bottom; row++) {
      this.terrain.fill(BLOCKED, row * this.stride + left, row * this.stride + right)
    }
  }

  private index (x: number, y: number): number {
    const col = Math.min(this.stride - 2, Math.max(1, Math.floor(x / CELL) + 1))
    const row = Math.min(this.rows - 2, Math.max(1, Math.floor(y / CELL) + 1))
    return row * this.stride + col
  }

  private center (index: number): PointData {
    return {
      x: (index % this.stride - 0.5) * CELL,
      y: (Math.floor(index / this.stride) - 0.5) * CELL
    }
  }

  // 他のキャラは動くので探索のたびに反映する。円がマスの端にかかるだけでも、そこを斜めに横切ればぶつかる
  private avoidActors (actor: Actor, obstacles: readonly Actor[]): void {
    for (const other of obstacles) {
      if (!other.blocksMovementOf(actor)) continue
      for (const { x, y, radius } of other.worldHitCircles()) {
        const r = radius + actor.hitSize / 2
        const left = Math.floor((x - r) / CELL) * CELL
        const top = Math.floor((y - r) / CELL) * CELL
        for (let cy = top; cy < y + r; cy += CELL) {
          const dy = Math.max(0, cy - y, y - cy - CELL)
          for (let cx = left; cx < x + r; cx += CELL) {
            const dx = Math.max(0, cx - x, x - cx - CELL)
            if (dx * dx + dy * dy < r * r) this.parent[this.index(cx, cy)] = BLOCKED
          }
        }
      }
    }
  }

  // 斜めにマスをまたぐときは両隣も調べ、壁や穴の角を切らない
  private canWalk (from: PointData, to: PointData): boolean {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / CELL)
    let last = this.index(from.x, from.y)
    for (let n = 1; n <= steps; n++) {
      const next = this.index(from.x + dx * n / steps, from.y + dy * n / steps)
      if (this.parent[next] === BLOCKED) return false
      const colChange = next % this.stride - last % this.stride
      if (this.parent[last + colChange] === BLOCKED || this.parent[next - colChange] === BLOCKED) return false
      last = next
    }
    return true
  }

  // 壁に密着したプレイヤーの中心は通行不可のマスの境界になることがある。角なら斜め隣でも体当たりが届く
  private isGoal (current: number, goal: number): boolean {
    if (this.parent[goal] !== BLOCKED) return current === goal
    return Math.abs(current % this.stride - goal % this.stride) <= 1 &&
      Math.abs(Math.floor(current / this.stride) - Math.floor(goal / this.stride)) <= 1
  }

  private search (start: number, goal: number): number | null {
    const offsets = [-1, 1, -this.stride, this.stride]
    this.queue[0] = start
    let count = 1
    for (let head = 0; head < count; head++) {
      const current = this.queue[head]
      if (this.isGoal(current, goal)) return current
      for (const offset of offsets) {
        const next = current + offset
        if (this.parent[next] !== 0) continue
        this.parent[next] = current
        this.queue[count++] = next
      }
    }
    return null
  }

  // 追跡とは違い、候補そのものが歩いて戻れる地面にあることを要求する
  firstReachable (actor: Actor, candidates: Iterable<PointData>): PointData | null {
    this.parent.set(this.terrain)
    const start = this.index(actor.x, actor.y)
    this.parent[start] = start
    let searched = false
    for (const point of candidates) {
      const goal = this.index(point.x, point.y)
      if (this.terrain[goal] === BLOCKED) continue
      if (!searched) {
        if (this.canWalk(actor, point)) return point
        // 最初の候補に届かなければ、行けるマスはすべて探索済み。以降の候補も同じ結果で判定できる
        this.search(start, goal)
        searched = true
      }
      if (this.parent[goal] > 0) return point
    }
    return null
  }

  waypoint (actor: Actor, target: PointData, obstacles: readonly Actor[]): PointData | null {
    this.parent.set(this.terrain)
    this.avoidActors(actor, obstacles)
    const start = this.index(actor.x, actor.y)
    const goal = this.index(target.x, target.y)
    this.parent[start] = start
    if (this.canWalk(actor, target)) return target

    // ゴール側からたどり、直進できる一番先の地点を狙う
    let next = this.search(start, goal)
    if (next === null) return null
    while (next !== start && !this.canWalk(actor, this.center(next))) next = this.parent[next]
    return next === start ? null : this.center(next)
  }
}
