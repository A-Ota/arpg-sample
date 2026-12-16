import { Actor } from "../actor/Actor"
import { step } from "../Util"

// Actor の振る舞い。派生クラスは generateUpdate で毎フレームの処理を書く
export abstract class RoutineBase {
  protected actor!: Actor
  private updater: Generator | null = null
  // 割り込み中のルーチン。終わるまで updater は止まり、終わったら続きから再開する
  private interrupter: RoutineBase | null = null
  protected abstract generateUpdate (): Generator
  // Actor のコンストラクタから呼ぶ
  init (actor: Actor): void {
    this.actor = actor
    this.updater = this.generateUpdate()
  }
  // Actor.update から毎フレーム呼ぶ
  update (): void {
    if (this.interrupter != null) {
      this.interrupter.update()
      if (this.interrupter.finished) {
        this.interrupter = null
      }
      return
    }
    this.updater = step(this.updater)
  }
  // generateUpdate が最後まで進んだ
  get finished (): boolean {
    return this.updater == null
  }
  // generateUpdate を止めて routine を割り込ませる。割り込み中なら前の割り込みを終わらせて（finally が実行される）置き換える
  interrupt (routine: RoutineBase): void {
    this.interrupter?.finalize()
    routine.init(this.actor)
    this.interrupter = routine
  }
  // 他の Actor とぶつかったときに Game の衝突判定から呼ばれる（generateUpdate の外）。既定では消える
  onHit (other: Actor): void {
    console.log(`Hit by ${other}`)
  }
  // Actor.finalize から呼ぶ。割り込みと generateUpdate を終わらせる（finally が実行される）
  finalize (): void {
    const interrupter = this.interrupter
    const updater = this.updater
    this.interrupter = null
    this.updater = null
    interrupter?.finalize()
    updater?.return(undefined)
  }
}
