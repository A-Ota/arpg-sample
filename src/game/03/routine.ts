// キャラの動作を制御するルーチン（ジェネレーターによるコルーチン）。
//
// ルーチンは 1 フレームに 1 回 yield し、そのフレームの行動（MoveCommand、何もしないなら null）を渡す。
// Field が衝突判定をして移動を確定させると、その結果（MoveResult）が yield の戻り値として返ってくる。
//   const result = yield { moveX: 1, moveY: 0, direction: 6 }
//   if (result.blocked) { ... }  // 壁や他キャラにぶつかって予定どおり動けなかった
// 複数フレームにまたがる動作は wait / walk のような小さなジェネレーターに分け、yield* で組み合わせる。

// 1 フレームの行動
export interface MoveCommand {
  moveX: number
  moveY: number
  // 向き（テンキー配置。2: 下、4: 左、6: 右、8: 上、1/3/7/9: 斜め）
  direction: number
}

// 行動の結果
export interface MoveResult {
  movedX: number
  movedY: number
  // 壁や他キャラにぶつかり、要求どおりに動けなかった
  blocked: boolean
}

// ルーチンから参照できるキャラの状態
export interface RoutineActor {
  readonly x: number
  readonly y: number
  readonly currentDirection: number
}

export type RoutineGenerator<TReturn = void> = Generator<MoveCommand | null, TReturn, MoveResult>
// キャラに割り当てるルーチン。キャラごとに呼び出してジェネレーターを作る
export type Routine = (actor: RoutineActor) => RoutineGenerator

export const NO_MOVE: MoveResult = Object.freeze({ movedX: 0, movedY: 0, blocked: false })

const EPSILON = 1e-6

// 要求した移動量と実際に動けた量から結果を作る
export function toMoveResult(command: MoveCommand, movedX: number, movedY: number): MoveResult {
  const blocked = Math.abs(movedX - command.moveX) > EPSILON || Math.abs(movedY - command.moveY) > EPSILON
  return { movedX, movedY, blocked }
}

// 方向とスピードからx,yの移動速度算出
export function calcMoveXY(direction: number, speed: number): [number, number] {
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

// ---- 部品 ----

// frames フレーム何もしない
export function* wait(frames: number): RoutineGenerator {
  for (let i = 0; i < frames; ++i) {
    yield null
  }
}

// direction の方向へ speed で frames フレーム歩く。
// ぶつかったらその場でやめて false を返し、最後まで歩けたら true を返す
export function* walk(direction: number, speed: number, frames: number): RoutineGenerator<boolean> {
  const [moveX, moveY] = calcMoveXY(direction, speed)
  for (let i = 0; i < frames; ++i) {
    const result = yield { moveX, moveY, direction }
    if (result.blocked) {
      return false
    }
  }
  return true
}

// ---- ルーチン ----

const KEY_CODE_LEFT = 37
const KEY_CODE_UP = 38
const KEY_CODE_RIGHT = 39
const KEY_CODE_DOWN = 40
const KEY_CODE_SHIFT = 16

// 通常の移動速度と、Shift を押している間のダッシュ速度（1 フレームあたりのピクセル数）
const WALK_SPEED = 1
const DASH_SPEED = 10

// 押されている矢印キーから向きを求める。押されていなければ null
function readDirection(pressedKeyCodeSet: Set<number>): number | null {
  const left = pressedKeyCodeSet.has(KEY_CODE_LEFT)
  const right = pressedKeyCodeSet.has(KEY_CODE_RIGHT)
  const up = pressedKeyCodeSet.has(KEY_CODE_UP)
  const down = pressedKeyCodeSet.has(KEY_CODE_DOWN)
  if (left) {
    return down ? 1 : up ? 7 : 4
  }
  if (right) {
    return down ? 3 : up ? 9 : 6
  }
  if (up) {
    return 8
  }
  if (down) {
    return 2
  }
  return null
}

// プレイヤー操作
export function playerRoutine(pressedKeyCodeSet: Set<number>): Routine {
  return function* () {
    while (true) {
      const direction = readDirection(pressedKeyCodeSet)
      if (direction == null) {
        yield null
        continue
      }
      const speed = pressedKeyCodeSet.has(KEY_CODE_SHIFT) ? DASH_SPEED : WALK_SPEED
      const [moveX, moveY] = calcMoveXY(direction, speed)
      yield { moveX, moveY, direction }
    }
  }
}

const DIRECTIONS = [1, 2, 3, 4, 6, 7, 8, 9]

// うろうろ：待機と、ランダムな方向への歩行を繰り返す。ぶつかったら歩行をやめて待機に戻る
// random はテストで差し替えるための引数
export function uroUroRoutine(random: () => number = Math.random): Routine {
  const randomInt = (n: number) => Math.floor(random() * n)
  return function* () {
    let waitFrames = 60
    while (true) {
      yield* wait(waitFrames)
      yield* walk(DIRECTIONS[randomInt(DIRECTIONS.length)], 0.6, 60)
      waitFrames = 60 + 30 * randomInt(3)
    }
  }
}
