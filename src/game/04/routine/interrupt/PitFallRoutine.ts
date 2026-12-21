import * as PIXI from "pixi.js"
import { Actor } from "../../actor/Actor"
import { CircleLike, Dir8State } from "../../Util"
import { RoutineBase } from "../RoutineBase"
import { wait } from "../Util"
import { DamagedRoutine } from "./DamagedRoutine"

// 縮みきるまでのフレーム数。割り込んだ次のフレームを 1 フレーム目として縮み始め、SHRINK_FRAMES フレーム目に大きさ 0 になる
const SHRINK_FRAMES = 30
// 落ちながら交互に切り替える向き（テンキー配置）と、切り替える間隔（フレーム）。左右の絵を入れ替えて回っているように見せる
const SPIN_DIRECTIONS = [4, 6]
const SPIN_INTERVAL = 4
// 復帰するキャラが縮みきってから地面に戻るまでのフレーム数
const RESPAWN_WAIT_FRAMES = 20

// 落ちた後に復帰する場所と、復帰したときに受けるダメージ
export type PitRespawn = {
  position: PIXI.PointData
  damage: number
}

// 穴に落ちる：向きを切り替えながら縮む。respawn がなければそのまま消え（敵）、あれば respawn.position に戻ってダメージを受ける（プレイヤー）。
// Actor.interrupt で割り込ませて使う
export class PitFallRoutine extends RoutineBase {
  // 落ちる前の当たり判定。復帰したときに戻す
  private hitCircles: CircleLike[] = []
  constructor (private dir8State: Dir8State, private respawn: PitRespawn | null = null) {
    super()
  }
  // 被弾の点滅などと並べて進めると見た目や死亡処理がぶつかるので、ほかの割り込みは終わらせる。
  // 落ちている間に被弾したり他キャラの移動を妨げたりしないよう、割り込んだその場で当たり判定をなくす
  init (actor: Actor): void {
    actor.cancelInterrupts()
    super.init(actor)
    this.hitCircles = actor.hitCircles
    actor.hitCircles = []
  }
  // 落ちている途中で再び落ちないようにする
  holdsPitFall (): boolean {
    return true
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    const direction = this.dir8State.direction
    this.actor.pauseAnimation = true
    for (let i = 1; i <= SHRINK_FRAMES; i++) {
      this.dir8State.direction = SPIN_DIRECTIONS[Math.floor(i / SPIN_INTERVAL) % SPIN_DIRECTIONS.length]
      this.actor.scale.set(1 - i / SHRINK_FRAMES)
      yield
    }
    if (this.respawn == null) {
      this.actor.kill()
      return
    }
    yield* wait(RESPAWN_WAIT_FRAMES)
    this.actor.position.copyFrom(this.respawn.position)
    this.actor.scale.set(1)
    this.dir8State.direction = direction
    this.actor.pauseAnimation = false
    this.actor.hitCircles = this.hitCircles
    // 戻ったフレームで被弾の割り込みを入れ、次のフレームから点滅する。HP が 0 になっていれば点滅後に死亡する
    this.actor.interrupt(new DamagedRoutine(this.respawn.damage))
  }
}
