import { onMounted, onUnmounted } from '@vue/composition-api'
import { KEY_CODE_DEBUG } from './stage/Stage'

export type InputManager = {
  enterUpdate: () => void;
  leaveUpdate: () => void;
  isPressing: (keyCode: number) => boolean;
  isPressingGamepad: (buttonIndex: number) => boolean;
  isPressed: (keyCode: number) => boolean;
  isPressedGamepad: (buttonIndex: number) => boolean;
  isReleased: (keyCode: number) => boolean;
  isReleasedGamepad: (buttonIndex: number) => boolean;
  reset: () => void;
}

// standard マッピングでの十字キーのボタン番号
const DPAD_UP = 12
const DPAD_DOWN = 13
const DPAD_LEFT = 14
const DPAD_RIGHT = 15

// ハットスイッチを 1 本の軸で報告するパッド（mapping が '' のもの）の値。
// 上 = -1 から時計回りに 2/7 ずつ増え、ニュートラルは範囲外の 9/7 になる。
const HAT_STEP = 2 / 7
const HAT_DIRECTIONS: number[][] = [
  [DPAD_UP],
  [DPAD_UP, DPAD_RIGHT],
  [DPAD_RIGHT],
  [DPAD_DOWN, DPAD_RIGHT],
  [DPAD_DOWN],
  [DPAD_DOWN, DPAD_LEFT],
  [DPAD_LEFT],
  [DPAD_UP, DPAD_LEFT]
]

// ハット軸の値を、押されている十字キーのボタン番号に変換する
const decodeHatAxis = (value: number): number[] => {
  if (value < -1.01 || value > 1.01) {
    return []
  }
  const index = Math.round((value + 1) / HAT_STEP)
  return HAT_DIRECTIONS[index] || []
}

export default (): InputManager => {
  let gamepads: (Gamepad | null)[] = []
  // ハット軸として検出した軸の番号。パッドが替わったら検出し直す
  let hatAxisIndex: number | null = null
  let hatAxisGamepadId: string | null = null
  let lastPressedKeyCodeSet: Set<number> = new Set()
  let lastPressedGamepadButtonSet: Set<number> = new Set()
  const nowPressedKeyCodeSet: Set<number> = new Set()
  const nowPressedGamepadButtonSet: Set<number> = new Set()
  const onKeyDown = (e: KeyboardEvent) => {
    // F1 はブラウザのヘルプが開くので止める
    if (e.keyCode === KEY_CODE_DEBUG) {
      e.preventDefault()
    }
    nowPressedKeyCodeSet.add(e.keyCode)
  }
  const onKeyUp = (e: KeyboardEvent) => {
    nowPressedKeyCodeSet.delete(e.keyCode)
  }
  const onGamepadConnected = (e: GamepadEvent) => {
    gamepads = navigator.getGamepads()
  }
  // フォーカスが外れると keyup を受け取れず押しっぱなしになるので、入力をすべて離した状態に戻す
  const onBlur = () => {
    reset()
  }
  const reset = () => {
    lastPressedKeyCodeSet.clear()
    nowPressedKeyCodeSet.clear()
    lastPressedGamepadButtonSet.clear()
    nowPressedGamepadButtonSet.clear()
  }
  onMounted(() => {
    gamepads = navigator.getGamepads()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener("gamepadconnected", onGamepadConnected)
    window.addEventListener('blur', onBlur)
  });
  onUnmounted(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener("gamepadconnected", onGamepadConnected)
    window.removeEventListener('blur', onBlur)
  })
  return {
    enterUpdate: () => {
      // ゲームパッドの状態を更新
      const gamepad = navigator.getGamepads()[0]
      if (gamepad == null) {
        return
      }
      // ハット軸から加えた十字キーが残らないよう、毎フレーム作り直す
      nowPressedGamepadButtonSet.clear()
      for (let i = 0; i < gamepad.buttons.length; i++) {
        if (gamepad.buttons[i].pressed) {
          nowPressedGamepadButtonSet.add(i)
        } else {
          nowPressedGamepadButtonSet.delete(i)
        }
      }

      // 非 standard のパッドでは十字キーがハット軸に入ることがあるので、ボタン 12〜15 として扱う
      if (gamepad.mapping === 'standard') {
        return
      }
      if (hatAxisGamepadId !== gamepad.id) {
        hatAxisGamepadId = gamepad.id
        hatAxisIndex = null
      }
      if (hatAxisIndex == null) {
        // ニュートラルの 9/7 は通常の軸では出ない値なので、それを出している軸をハット軸とみなす
        const found = gamepad.axes.findIndex((axis) => Math.abs(axis - 9 / 7) < 0.01)
        hatAxisIndex = found >= 0 ? found : null
      }
      if (hatAxisIndex == null) {
        return
      }
      for (const button of decodeHatAxis(gamepad.axes[hatAxisIndex])) {
        nowPressedGamepadButtonSet.add(button)
      }
    },
    leaveUpdate: () => {
      lastPressedKeyCodeSet = new Set(Array.from(nowPressedKeyCodeSet))
      lastPressedGamepadButtonSet = new Set(Array.from(nowPressedGamepadButtonSet))
    },
    isPressing: (keyCode: number) => {
      return nowPressedKeyCodeSet.has(keyCode)
    },
    isPressingGamepad: (buttonIndex: number) => {
      return nowPressedGamepadButtonSet.has(buttonIndex)
    },
    isPressed: (keyCode: number) => {
      return nowPressedKeyCodeSet.has(keyCode) && !lastPressedKeyCodeSet.has(keyCode)
    },
    isPressedGamepad: (buttonIndex: number) => {
      return nowPressedGamepadButtonSet.has(buttonIndex) && !lastPressedGamepadButtonSet.has(buttonIndex)
    },
    isReleased: (keyCode: number) => {
      return !nowPressedKeyCodeSet.has(keyCode) && lastPressedKeyCodeSet.has(keyCode)
    },
    isReleasedGamepad: (buttonIndex: number) => {
      return !nowPressedGamepadButtonSet.has(buttonIndex) && lastPressedGamepadButtonSet.has(buttonIndex)
    },
    reset
  }
}
