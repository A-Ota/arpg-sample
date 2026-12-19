import { Actor } from "../actor/Actor"
import { step } from "../Util"

// Actor の振る舞い。派生クラスは generateUpdate で毎フレームの処理を書く
export abstract class RoutineBase {
  protected actor!: Actor
  private updater: Generator | null = null
  public abstract readonly updateDuringHitstop: boolean
  protected abstract generateUpdate (): Generator
  // Actor のコンストラクタや Actor.interrupt から呼ぶ
  init (actor: Actor): void {
    this.actor = actor
    this.updater = this.generateUpdate()
  }
  // Actor.update から毎フレーム呼ぶ
  update (): void {
    this.updater = step(this.updater)
  }
  // generateUpdate が最後まで進んだ
  get finished (): boolean {
    return this.updater == null
  }
  // 他の Actor とぶつかったときに Stage の衝突判定から呼ばれる（generateUpdate の外）。既定では消える
  onHit (other: Actor): void {
    // console.log(`Hit by ${other}`)
  }
  // generateUpdate を終わらせる（finally が実行される）
  finalize (): void {
    const updater = this.updater
    this.updater = null
    updater?.return(undefined)
  }
}
