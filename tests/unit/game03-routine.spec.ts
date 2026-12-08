import {
  MoveCommand,
  MoveResult,
  NO_MOVE,
  RoutineActor,
  RoutineGenerator,
  playerRoutine,
  toMoveResult,
  uroUroRoutine,
  wait,
  walk
} from '@/game/03/routine'

const actor: RoutineActor = { x: 0, y: 0, currentDirection: 2 }

// ジェネレーターを count フレーム進め、各フレームの行動を返す。
// resultOf で各フレームの行動に対する結果を決める（省略時は要求どおりに動けたことにする）
function run<T>(
  generator: RoutineGenerator<T>,
  count: number,
  resultOf: (command: MoveCommand | null, frame: number) => MoveResult = command =>
    command != null ? toMoveResult(command, command.moveX, command.moveY) : NO_MOVE
): { commands: Array<MoveCommand | null>; done: boolean; returnValue?: T } {
  const commands: Array<MoveCommand | null> = []
  let result: MoveResult = NO_MOVE
  for (let frame = 0; frame < count; ++frame) {
    const step = generator.next(result)
    if (step.done) {
      return { commands, done: true, returnValue: step.value as T }
    }
    commands.push(step.value)
    result = resultOf(step.value, frame)
  }
  return { commands, done: false }
}

describe('toMoveResult', () => {
  it('要求どおり動けたら blocked にならない', () => {
    expect(toMoveResult({ moveX: 0.7, moveY: -0.7, direction: 9 }, 0.7, -0.7)).toEqual({ movedX: 0.7, movedY: -0.7, blocked: false })
  })
  it('片方の軸でも削られたら blocked になる', () => {
    expect(toMoveResult({ moveX: 7, moveY: 7, direction: 3 }, 7, 2).blocked).toBe(true)
  })
})

describe('wait', () => {
  it('指定フレーム数だけ null を yield して終わる', () => {
    const { commands, done } = run(wait(3), 10)
    expect(commands).toEqual([null, null, null])
    expect(done).toBe(true)
  })
})

describe('walk', () => {
  it('最後まで歩けたら true を返す', () => {
    const { commands, done, returnValue } = run(walk(6, 2, 3), 10)
    expect(commands).toEqual([
      { moveX: 2, moveY: 0, direction: 6 },
      { moveX: 2, moveY: 0, direction: 6 },
      { moveX: 2, moveY: 0, direction: 6 }
    ])
    expect(done).toBe(true)
    expect(returnValue).toBe(true)
  })
  it('ぶつかったらそのフレームでやめて false を返す', () => {
    const { commands, returnValue } = run(walk(6, 2, 10), 20, (command, frame) =>
      frame === 1 ? toMoveResult(command!, 0.5, 0) : toMoveResult(command!, command!.moveX, command!.moveY))
    expect(commands).toHaveLength(2)
    expect(returnValue).toBe(false)
  })
})

describe('playerRoutine', () => {
  it('キー入力に応じて毎フレーム行動を決める', () => {
    const keys = new Set<number>()
    const generator = playerRoutine({ isPressing: keyCode => keys.has(keyCode) })(actor)
    expect(generator.next(NO_MOVE).value).toBeNull()
    keys.add(39) // →
    expect(generator.next(NO_MOVE).value).toEqual({ moveX: 1, moveY: 0, direction: 6 })
    keys.add(40) // ↓ を追加して右下
    expect(generator.next(NO_MOVE).value).toEqual({ moveX: 0.7, moveY: 0.7, direction: 3 })
    keys.add(16) // Shift でダッシュ
    expect(generator.next(NO_MOVE).value).toEqual({ moveX: 7, moveY: 7, direction: 3 })
    keys.clear()
    expect(generator.next(NO_MOVE).value).toBeNull()
  })
})

describe('uroUroRoutine', () => {
  // random() が常に 0 → 方向は DIRECTIONS[0] = 1（左下）、待機は 60 フレーム
  const random = () => 0

  it('60 フレーム待ってから 60 フレーム歩き、また待つ', () => {
    const { commands } = run(uroUroRoutine(random)(actor), 181)
    expect(commands.slice(0, 60).every(c => c === null)).toBe(true)
    expect(commands.slice(60, 120).every(c => c != null && c.direction === 1)).toBe(true)
    expect(commands.slice(120, 180).every(c => c === null)).toBe(true)
    expect(commands[180]).not.toBeNull()
  })
  it('歩行中にぶつかったら待機に戻る', () => {
    // 歩き始めて 5 フレーム目にぶつかる
    const { commands } = run(uroUroRoutine(random)(actor), 70, (command, frame) =>
      command == null ? NO_MOVE : toMoveResult(command, frame === 64 ? 0 : command.moveX, frame === 64 ? 0 : command.moveY))
    expect(commands.slice(60, 65).every(c => c != null)).toBe(true)
    expect(commands.slice(65, 70).every(c => c === null)).toBe(true)
  })
})

describe('ルーチンの中断', () => {
  it('return() で finally が実行される', () => {
    let cleanedUp = false
    const generator = (function* (): RoutineGenerator {
      try {
        yield* wait(100)
      } finally {
        cleanedUp = true
      }
    })()
    generator.next(NO_MOVE)
    generator.return()
    expect(cleanedUp).toBe(true)
  })
})
