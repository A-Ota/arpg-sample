import { Dir8State } from "../appearance/Dir8Appearance"
import { RoutineBase } from "./RoutineBase"

const DIRECTIONS = [1, 2, 3, 4, 6, 7, 8, 9]

// 方向（テンキー配置）とスピードから x, y の移動速度を求める
function calcMoveXY (direction: number, speed: number): [number, number] {
  const slantSpeed = speed * 0.7
  switch (direction) {
    case 1:
      return [-slantSpeed, slantSpeed]
    case 2:
      return [0, speed]
    case 3:
      return [slantSpeed, slantSpeed]
    case 4:
      return [-speed, 0]
    case 6:
      return [speed, 0]
    case 7:
      return [-slantSpeed, -slantSpeed]
    case 8:
      return [0, -speed]
    case 9:
      return [slantSpeed, -slantSpeed]
  }
  return [0, 0]
}

// うろうろ：待機と、ランダムな方向への歩行を繰り返す。
// 壁や地形との衝突判定はまだないので、歩行は途中で止まらない。
// random はテストで差し替えるための引数
export class UroUroRoutine extends RoutineBase {
  constructor (private dir8State: Dir8State, private random: () => number = Math.random) {
    super()
  }

  private randomInt (n: number) {
    return Math.floor(this.random() * n)
  }

  // frames フレーム何もしない
  private *wait (frames: number) {
    for (let i = 0; i < frames; ++i) {
      yield
    }
  }

  // direction の方向へ speed で frames フレーム歩く
  private *walk (direction: number, speed: number, frames: number) {
    const [moveX, moveY] = calcMoveXY(direction, speed)
    this.dir8State.direction = direction
    for (let i = 0; i < frames; ++i) {
      this.actor.x += moveX
      this.actor.y += moveY
      yield
    }
  }

  *generateUpdate (): Generator<void, void, unknown> {
    let waitFrames = 60
    while (true) {
      yield* this.wait(waitFrames)
      yield* this.walk(DIRECTIONS[this.randomInt(DIRECTIONS.length)], 0.6, 60)
      waitFrames = 60 + 30 * this.randomInt(3)
    }
  }
}
