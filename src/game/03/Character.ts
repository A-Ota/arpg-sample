import { CircleLike, RectLike } from '@/game/03/collision'
import { MoveCommand, MoveResult, NO_MOVE, Routine, RoutineActor, RoutineGenerator, toMoveResult } from '@/game/03/routine'

// キャラクターの状態と行動。Pixi に依存しない（見た目は CharacterAppearance が受け持つ）。
//
// 1 フレームの流れ（World.step が呼ぶ）:
//   1. think()  … ルーチンを 1 フレーム進め、このフレームの行動の要求を受け取る
//   2. World が衝突判定をして、実際に動ける量を決める
//   3. move() / stay() … 結果を反映する。結果は次の think() でルーチンに渡る
export class Character implements RoutineActor {
  // 向き（テンキー配置）
  public currentDirection = 2
  // 他キャラとの当たり判定に使う円の半径
  public readonly hitRadius = 12
  // 壁との当たり判定に使う正方形の一辺。キャラの位置を中心に置く
  public readonly hitSize = 24
  private routineIterator: RoutineGenerator | null = null
  // 直前のフレームの行動の結果
  private lastResult: MoveResult = NO_MOVE

  constructor(public x: number, public y: number, routine: Routine | null = null) {
    this.setRoutine(routine)
  }

  public get hitCircle(): CircleLike {
    return { x: this.x, y: this.y, radius: this.hitRadius }
  }

  public get hitRect(): RectLike {
    return this.hitRectAt(this.x, this.y)
  }

  // 位置 (x, y) にいるとしたときの壁用の当たり判定
  public hitRectAt(x: number, y: number): RectLike {
    const half = this.hitSize / 2
    return { x: x - half, y: y - half, width: this.hitSize, height: this.hitSize }
  }

  // ルーチンを差し替える。実行中のルーチンは return() で終わらせる（ルーチン側の finally が実行される）
  public setRoutine(routine: Routine | null) {
    this.routineIterator?.return()
    this.routineIterator = routine != null ? routine(this) : null
    this.lastResult = NO_MOVE
  }

  // ルーチンを 1 フレーム進め、このフレームの行動を返す。何もしないなら null
  public think(): MoveCommand | null {
    if (this.routineIterator == null) {
      return null
    }
    // 直前の行動の結果を yield の戻り値として渡す（初回の next() に渡した値は捨てられる）
    const step = this.routineIterator.next(this.lastResult)
    if (step.done) {
      this.routineIterator = null
      return null
    }
    return step.value
  }

  // command を要求し、実際には (movedX, movedY) だけ動けた
  public move(command: MoveCommand, movedX: number, movedY: number) {
    this.x += movedX
    this.y += movedY
    this.currentDirection = command.direction
    this.lastResult = toMoveResult(command, movedX, movedY)
  }

  // このフレームは行動しなかった
  public stay() {
    this.lastResult = NO_MOVE
  }
}
