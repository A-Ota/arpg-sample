import { Actor } from "../actor/Actor";
import { step } from "../Util";

// Actor の振る舞い。派生クラスは generateUpdate で毎フレームの処理を書く
export abstract class RoutineBase {
  protected actor!: Actor
  private updater: Generator | null = null
  protected abstract generateUpdate (): Generator
  // Actor のコンストラクタから呼ぶ
  init (actor: Actor): void {
    this.actor = actor
    this.updater = this.generateUpdate()
  }
  // Actor.update から毎フレーム呼ぶ
  update (): void {
    this.updater = step(this.updater)
  }
  // 他の Actor とぶつかったときに Game の衝突判定から呼ばれる（generateUpdate の外）。既定では消える
  onHit (other: Actor): void {
    this.actor.kill()
  }
  // Actor.finalize から呼ぶ。generateUpdate を終わらせる（finally が実行される）
  finalize (): void {
    const updater = this.updater
    this.updater = null
    updater?.return(undefined)
  }
}
