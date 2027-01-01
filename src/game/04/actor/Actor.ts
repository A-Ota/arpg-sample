import * as PIXI from "pixi.js"
import { getStage } from "../stage/Stage"
import type { EnemySpec, EnemyType } from "../stage/master/StageMasterBase"
import { AppearanceBase } from "../appearance/ApppearanceBase"
import { RoutineBase } from "../routine/RoutineBase"
import { CircleLike, sweepCircle, sweepRect } from "../Util"
// zOffset に入れると、マップ上のどの位置の Actor よりも手前に描かれる値
export const Z_FRONT = 10000
// zOffset に入れると、マップ上のどの位置の Actor よりも奥に描かれる値（床に置くギミックなど）
export const Z_FLOOR = -10000

// プレイヤーや敵のステータス。生成側で作って Actor に渡し、HP バーなどの表示も同じオブジェクトを参照する
export type Status = {
  hp: number
  maxHp: number
  enemy?: EnemyType
  level?: EnemySpec['level']
}

export class Actor extends PIXI.Container {
  // ゲームに存在している。kill() で false になり、以後は更新されない。
  // 実際の後始末（finalize）は Stage.update の最後でまとめて行う
  public exists = true
  // player / enemy の hitCircles はやられ判定
  public isCharacter = false
  // 敵対する shot の命中を無視する。自分の攻撃や穴への落下には影響しない
  public invincible = false
  // 他キャラと互いにすり抜ける。壁やプレイ範囲の境界では止まる
  public passThroughActors = false
  // 画面外から入場した後、後退やノックバックで出現通路へ戻らないキャラに設定する
  public stayInPlayBounds = false
  // 壁との当たり判定に使う正方形の一辺。Actor の位置を中心に置く
  public hitSize = 24
  // 設定した shot だけ、キャラとの衝突より先に hitCircles と壁の接触を判定する
  public onShotHitWall?: (point: PIXI.PointData) => void
  // zIndex に足す値。エフェクトを常に手前に出すときなどに使う
  public zOffset = 0
  // 割り込み中のルーチン。1 つでも残っている間は routine を止め、空になったら routine を続きから再開する
  private interrupters: RoutineBase[] = []
  // アニメーションストップするか？
  public pauseAnimation = false
  // 体に重ねるシルエットの色。null なら通常色
  public flashColor: number | null = null
  // hitCircles: 他キャラとの当たり判定に使う円の一覧。x, y は Actor の位置からのオフセットで、Actor の rotation に合わせて回転する。
  // 空なら他キャラとぶつからない（弾など）。生成後に書き換えてもよい（判定の表示は Appearance が毎フレーム描き直す）
  // status: HP などを持つ Actor（プレイヤーや敵）だけに渡す。武器やエフェクトには渡さない
  constructor (private appearance: AppearanceBase, private routine: RoutineBase, public hitCircles: CircleLike[] = [], public readonly status?: Status) {
    super()
    appearance.init(this)
    this.routine.init(this)
  }
  // 追加したフレームに update が回らない場合も、所属グループに応じた色で描く
  onAddedToStage (isCharacter: boolean): void {
    this.isCharacter = isCharacter
    this.refreshHitDebug()
  }
  refreshHitDebug (): void {
    this.appearance.refreshHitDebug(getStage().debug)
  }
  update (): void {
    if (!this.exists) {
      return
    }
    const hitStopping = getStage().hitStopFrame > 0
    if (this.interrupters.length > 0) {
      // 割り込みは通常ルーチンの設定に関係なく、割り込み自身の updateDuringHitstop に従う。
      // 被弾した次のフレームからヒットストップが明けるまで、点滅・ノックバック・空中からの落下は始まらない
      this.interrupters.forEach(interrupter => {
        if (!hitStopping || interrupter.updateDuringHitstop) {
          interrupter.update()
        }
      })
      this.interrupters = this.interrupters.filter(interrupter => !interrupter.finished)
    } else {
      // ヒットストップ中は更新しないが、ヒットストップ中でも更新をする対象であれば更新する
      if (!hitStopping || this.routine.updateDuringHitstop) {
        this.routine.update()
      }
    }
    // 行動中に必殺技の発動停止が始まることがあるため、見た目の更新直前に読み直す
    const stage = getStage()
    this.appearance.update(stage.hitStopFrame > 0, stage.debug)
    this.updateZIndex()
  }
  // 足元が下にあるものほど手前に描く（同じ値なら後から追加した Actor が手前）
  updateZIndex (): void {
    this.zIndex = this.y + this.zOffset
  }
  // (dx, dy) だけ動かす。X → Y の順に 1 軸ずつ動かし、壁や他キャラにぶつかる場合は接する位置で止まる（もう片方の軸は動けるので沿って滑る）。
  // 要求どおりに動けなかったら true を返す。blockedByWall を渡すと、壁で進めなかった分だけを符号付きで書き込む
  move (dx: number, dy: number, blockedByWall?: PIXI.PointData): boolean {
    const movedX = this.limitMove('x', dx, blockedByWall)
    this.x += movedX
    const movedY = this.limitMove('y', dy, blockedByWall)
    this.y += movedY
    return movedX !== dx || movedY !== dy
  }
  // 移動と経路探索で同じキャラを障害物として扱う
  blocksMovementOf (mover: Actor): boolean {
    return this !== mover && this.exists && !this.passThroughActors && !mover.passThroughActors
  }
  // 現在位置から指定の軸方向に distance だけ動かすとき、他キャラと壁にぶつからずに進める距離を返す
  private limitMove (axis: 'x' | 'y', distance: number, blockedByWall?: PIXI.PointData): number {
    // 他キャラ（円）。このフレームで先に動いた Actor は移動後の位置で判定される。
    // 動きを妨げるのはキャラ（プレイヤーと敵）だけで、武器や体当たりなどの攻撃判定は通り抜ける（止まると攻撃判定に重ならなくなる）
    let rate = 1
    const circles = this.worldHitCircles()
    const [dx, dy] = axis === 'x' ? [distance, 0] : [0, distance]
    const stage = getStage();
    (['player', 'enemy'] as const).forEach(group => stage.actorsMap.get(group)!.forEach(other => {
      if (!other.blocksMovementOf(this)) {
        return
      }
      const otherCircles = other.worldHitCircles()
      circles.forEach(circle => otherCircles.forEach(otherCircle => {
        rate = Math.min(rate, sweepCircle(circle, dx, dy, otherCircle))
      }))
    }))
    // 壁（矩形）
    const half = this.hitSize / 2
    const beforeWall = distance * rate
    let moved = sweepRect({ x: this.x - half, y: this.y - half, width: this.hitSize, height: this.hitSize }, axis, beforeWall, stage.field.walls)
    // 画面外から入場中の敵にはまだ適用しない
    const bounds = stage.field.playBounds
    if (bounds && (this === stage.player || this.stayInPlayBounds)) {
      const min = (axis === 'x' ? bounds.left : bounds.top) + half
      const max = (axis === 'x' ? bounds.right : bounds.bottom) - half
      moved = Math.max(min - this[axis], Math.min(max - this[axis], moved))
    }
    if (blockedByWall) {
      // 他キャラより手前に壁があった場合だけ、壁に着いた後の残りを返す
      blockedByWall[axis] = moved === beforeWall ? 0 : distance - moved
    }
    return moved
  }
  // 移動先の重なりも、実際に Actor を動かさず現在と同じ円で調べられる
  worldHitCircles (origin: PIXI.PointData = this): CircleLike[] {
    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)
    return this.hitCircles.map(({ x, y, radius }) => ({
      x: origin.x + x * cos - y * sin,
      y: origin.y + x * sin + y * cos,
      radius
    }))
  }
  // 指定したクラスの割り込みが実行中か
  isInterruptedBy (routineClass: abstract new (...args: never[]) => RoutineBase): boolean {
    return this.interrupters.some(interrupter => interrupter instanceof routineClass)
  }
  // routine を止めて割り込ませる。同じクラスの割り込みが残っていれば終わらせて（finally が実行される）置き換える
  interrupt (routine: RoutineBase): void {
    this.interrupters = this.interrupters.filter(interrupter => {
      if (interrupter.constructor !== routine.constructor) {
        return true
      }
      interrupter.finalize()
      return false
    })
    routine.init(this)
    this.interrupters.push(routine)
  }
  // 割り込みをすべて終わらせる（finally が実行される）。穴に落ちるときなど、他の割り込みと並べて進めたくない割り込みの前に呼ぶ
  cancelInterrupts (): void {
    this.interrupters.forEach(interrupter => interrupter.finalize())
    this.interrupters = []
  }
  // 穴の上にいても落ちずにいる状態か。通常ルーチンと割り込みのどれか 1 つでも保留していれば落ちない
  holdsPitFall (): boolean {
    return this.routine.holdsPitFall() || this.interrupters.some(interrupter => interrupter.holdsPitFall())
  }
  // 足元の円全体が穴に入ったことを知らせる。どう落ちるかはルーチンが決める
  fallIntoPit (): void {
    this.routine.onFallIntoPit()
  }
  // 他の Actor とぶつかったことを知らせる。どう反応するかはルーチンが決める
  hit (other: Actor): void {
    this.routine.onHit(other)
  }
  // 存在しない状態にする。何度呼んでもよい。
  // ルーチンの実行中に自分を消すこともあるので、ここではジェネレーターに触らない（実行中のジェネレーターに return() は呼べない）
  kill (): void {
    this.exists = false
  }
  // Stage が更新ループの外で呼ぶ。コルーチンを終わらせ（ルーチン側の finally が実行される）、Pixi オブジェクトを破棄する
  finalize (): void {
    this.cancelInterrupts()
    this.routine.finalize()
    this.appearance.finalize()
    // テクスチャは Assets のキャッシュを共有しているので破棄しない（children のみ）
    this.destroy({ children: true })
  }
}
