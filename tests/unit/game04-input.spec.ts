import './game04-stage-mocks'
import * as vue from '@vue/composition-api'
import * as gamepads from '@/game/04/GamepadSettings'
import { KEY_CODE_DOWN, KEY_CODE_LEFT, KEY_CODE_RIGHT, KEY_CODE_UP } from '@/game/04/stage/Stage'
import useInputManager, { InputManager } from '@/game/04/useInputManager'

afterEach(() => jest.restoreAllMocks())

it('ステージ中の F5 は再読み込みを止め、長押しでも一度だけリトライする', () => {
  jest.spyOn(vue, 'onMounted').mockImplementation(mount => mount())
  const unmount = jest.spyOn(vue, 'onUnmounted').mockImplementation(jest.fn())
  const retry = jest.fn()
  useInputManager(retry)
  const pressF5 = (options: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', cancelable: true, ...options }))
  try {
    expect(pressF5()).toBe(false)
    expect(pressF5({ repeat: true })).toBe(false)
    expect(pressF5({ shiftKey: true })).toBe(true)
    expect(retry).toHaveBeenCalledTimes(1)
  } finally {
    unmount.mock.calls[0][0]()
  }
  expect(pressF5()).toBe(true)
  expect(retry).toHaveBeenCalledTimes(1)
})

describe('左スティックの移動入力', () => {
  function connect (axes: number[], mapping: GamepadMappingType = 'standard'): InputManager {
    const pad: Partial<Gamepad> = { id: 'Pad', index: 0, mapping, axes, buttons: [] }
    jest.spyOn(vue, 'onMounted').mockImplementation(jest.fn())
    jest.spyOn(vue, 'onUnmounted').mockImplementation(jest.fn())
    jest.spyOn(gamepads, 'readGamepads').mockReturnValue([pad as Gamepad])
    return useInputManager(jest.fn())
  }

  it('AXIS 0 を左右、AXIS 1 を上下に変換し、斜めとニュートラルも扱う', () => {
    const axes = [0, 0, 1, -1]
    const input = connect(axes)
    const directions = [KEY_CODE_LEFT, KEY_CODE_RIGHT, KEY_CODE_UP, KEY_CODE_DOWN]
    function move (x: number, y: number): number[] {
      axes[0] = x
      axes[1] = y
      input.enterUpdate()
      const keys = directions.filter(input.isPressing)
      input.leaveUpdate()
      return keys
    }
    expect(move(-1, 0)).toEqual([KEY_CODE_LEFT])
    expect(move(1, 0)).toEqual([KEY_CODE_RIGHT])
    expect(move(0, -1)).toEqual([KEY_CODE_UP])
    expect(move(0, 1)).toEqual([KEY_CODE_DOWN])
    expect(move(0.7, -0.7)).toEqual([KEY_CODE_RIGHT, KEY_CODE_UP])
    expect(move(0.1, -0.1)).toEqual([])
  })

  it('非標準パッドでも倒し続けた間は押下を維持し、中央に戻すと離す', () => {
    const axes = [-0.8, 0, 9 / 7]
    const input = connect(axes, '')
    input.enterUpdate()
    expect(input.isPressed(KEY_CODE_LEFT)).toBe(true)
    input.leaveUpdate()
    input.enterUpdate()
    expect(input.isPressed(KEY_CODE_LEFT)).toBe(false)
    expect(input.isPressing(KEY_CODE_LEFT)).toBe(true)
    input.leaveUpdate()
    axes[0] = 0
    input.enterUpdate()
    expect(input.isReleased(KEY_CODE_LEFT)).toBe(true)
  })

  it('AXIS 0 がハットスイッチなら、スティックとしては読まない', () => {
    const axes = [9 / 7, 0]
    const input = connect(axes, '')
    input.enterUpdate()
    expect(input.isPressing(KEY_CODE_RIGHT)).toBe(false)
    input.leaveUpdate()
    axes[0] = -1
    input.enterUpdate()
    expect(input.isPressing(KEY_CODE_UP)).toBe(true)
    expect(input.isPressing(KEY_CODE_LEFT)).toBe(false)
  })
})
