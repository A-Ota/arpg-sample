import { RoutineBase } from "../RoutineBase"
import { wait } from "../Util"

// 近接武器が壁に弾かれた次のフレームから、持ち主だけが行動できないフレーム数
const RECOIL_FRAMES = 16

export class WeaponRecoilRoutine extends RoutineBase {
  protected *generateUpdate (): Generator<void, void, unknown> {
    // 割り込みが終了するフレームも通常ルーチンは動かないので、待ち時間から 1 フレーム引く
    yield* wait(RECOIL_FRAMES - 1)
  }
}
