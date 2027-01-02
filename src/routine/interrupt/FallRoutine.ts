import { RoutineBase } from "../RoutineBase"

// 空中での被弾：PlayerRoutine から下降に切り替えたジャンプを引き取り、着地まで進める。Actor.interrupt で割り込ませて使う。
// 割り込み中は通常ルーチンが止まるので、被弾・ノックバックの割り込みと並べて進めないと空中で止まったままになる
export class FallRoutine extends RoutineBase {
  constructor (private jump: Generator) {
    super()
  }
  // 空中にいる間は穴に落ちない。着地した位置が穴なら、着地したフレームで落ちる
  holdsPitFall (): boolean {
    return true
  }
  // jump に yield* で委ねるので、途中で終わらせても jump の finally（高さを 0 に戻す）が実行される
  protected *generateUpdate (): Generator {
    yield* this.jump
  }
}
