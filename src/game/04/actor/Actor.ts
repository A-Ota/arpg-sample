import * as PIXI from "pixi.js"
import { Game } from "../Game"
import { AppearanceBase } from "../appearance/ApppearanceBase"
import { RoutineBase } from "../routine/RoutineBase"
import { sweepCircle, sweepRect } from "../Util"

export class Actor extends PIXI.Container {
  // ゲームに存在している。kill() で false になり、以後は更新されない。
  // 実際の後始末（finalize）は Game.update の最後でまとめて行う
  public exists = true
  // 壁との当たり判定に使う正方形の一辺。Actor の位置を中心に置く
  public hitSize = 24
  private routineUpdater: Generator | null = null
  private appearanceUpdater: Generator | null = null
  // hitRadius: 他キャラとの当たり判定に使う円の半径。null なら他キャラとぶつからない（弾や武器など）。
  // Appearance の setup で判定の表示に使うので、コンストラクタで受け取る
  constructor (private appearance: AppearanceBase, private routine: RoutineBase | null, public game: Game, public readonly hitRadius: number | null = null) {
    super()
    appearance.setup(this)
    if (this.routine != null) {
      this.routine.actor = this
      this.routineUpdater = this.routine.generateUpdate()
    }
    this.appearanceUpdater = this.appearance.generateUpdate()
  }
  update (delta: number) {
    if (!this.exists) {
      return
    }
    this.routineUpdater = step(this.routineUpdater)
    this.appearanceUpdater = step(this.appearanceUpdater)
    // 足元が下にあるものほど手前に描く（同じ値なら後から追加した Actor が手前）
    this.zIndex = this.y
  }
  // (dx, dy) だけ動かす。X → Y の順に 1 軸ずつ動かし、壁や他キャラにぶつかる場合は接する位置で止まる（もう片方の軸は動けるので沿って滑る）。
  // 要求どおりに動けなかったら true を返す
  move (dx: number, dy: number): boolean {
    const movedX = this.limitMove('x', dx)
    this.x += movedX
    const movedY = this.limitMove('y', dy)
    this.y += movedY
    return movedX !== dx || movedY !== dy
  }
  // 現在位置から指定の軸方向に distance だけ動かすとき、他キャラと壁にぶつからずに進める距離を返す
  private limitMove (axis: 'x' | 'y', distance: number): number {
    // 他キャラ（円）。このフレームで先に動いた Actor は移動後の位置で判定される
    let rate = 1
    if (this.hitRadius != null) {
      const circle = { x: this.x, y: this.y, radius: this.hitRadius }
      const [dx, dy] = axis === 'x' ? [distance, 0] : [0, distance]
      this.game.actorsMap.forEach(actors => actors.forEach(other => {
        if (other !== this && other.exists && other.hitRadius != null) {
          rate = Math.min(rate, sweepCircle(circle, dx, dy, { x: other.x, y: other.y, radius: other.hitRadius }))
        }
      }))
    }
    // 壁（矩形）
    const half = this.hitSize / 2
    return sweepRect({ x: this.x - half, y: this.y - half, width: this.hitSize, height: this.hitSize }, axis, distance * rate, this.game.field.walls)
  }
  // 存在しない状態にする。何度呼んでもよい。
  // ルーチンの実行中に自分を消すこともあるので、ここではジェネレーターに触らない（実行中のジェネレーターに return() は呼べない）
  kill () {
    this.exists = false
  }
  // Game が更新ループの外で呼ぶ。コルーチンを終わらせ（ルーチン側の finally が実行される）、Pixi オブジェクトを破棄する
  finalize () {
    const routineUpdater = this.routineUpdater
    const appearanceUpdater = this.appearanceUpdater
    this.routineUpdater = null
    this.appearanceUpdater = null
    routineUpdater?.return(undefined)
    appearanceUpdater?.return(undefined)
    // テクスチャは Assets のキャッシュを共有しているので破棄しない（children のみ）
    this.destroy({ children: true })
  }
}

// ジェネレーターを 1 フレーム進める。終わったら null を返す
function step (generator: Generator | null): Generator | null {
  if (generator == null) {
    return null
  }
  return generator.next().done ? null : generator
}
