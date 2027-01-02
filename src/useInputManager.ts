import { onMounted, onUnmounted } from '@vue/composition-api'
import { ACTIONS, DPAD, buttonsFor, findController, loadGamepadSettings, readGamepads } from './GamepadSettings'
import { KEY_CODE_A, KEY_CODE_B, KEY_CODE_X, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_DEBUG, KEY_CODE_SLOW, KEY_CODE_PAUSE, KEY_CODE_STEP, KEY_CODE_UP, KEY_CODE_DOWN, KEY_CODE_LEFT, KEY_CODE_RIGHT } from './stage/Stage'

export type InputManager = {
  enterUpdate: () => void;
  leaveUpdate: (advanced?: boolean) => void;
  isPressing: (keyCode: number) => boolean;
  isPressed: (keyCode: number) => boolean;
  isReleased: (keyCode: number) => boolean;
  reset: () => void;
}

const ACTION_KEYS = { A: KEY_CODE_A, B: KEY_CODE_B, X: KEY_CODE_X, Y: KEY_CODE_Y, SHIFT: KEY_CODE_SPECIAL }

// 左スティックは軸ごとに判定し、中心付近の揺れを無視する。
const STICK_THRESHOLD = 0.4

// ハットスイッチを 1 本の軸で報告するパッド（mapping が '' のもの）の値。
// 上 = -1 から時計回りに 2/7 ずつ増え、ニュートラルは範囲外の 9/7 になる。
const HAT_STEP = 2 / 7
const HAT_DIRECTIONS: number[][] = [
  [KEY_CODE_UP],
  [KEY_CODE_UP, KEY_CODE_RIGHT],
  [KEY_CODE_RIGHT],
  [KEY_CODE_DOWN, KEY_CODE_RIGHT],
  [KEY_CODE_DOWN],
  [KEY_CODE_DOWN, KEY_CODE_LEFT],
  [KEY_CODE_LEFT],
  [KEY_CODE_UP, KEY_CODE_LEFT]
]

export default (onRetry: () => void): InputManager => {
  const settings = loadGamepadSettings()
  let activePad: Gamepad | undefined
  let hatAxisIndex = -1
  const keyboard = new Set<number>()
  let previous = new Set<number>()
  let current = new Set<number>()
  // スロー中の短押しも次の更新で 1 回だけ処理する。長押しのキーリピートは無視する
  const debugKeys = new Set<number>()
  const onKeyDown = (e: KeyboardEvent) => {
    // リトライはステージの作り直しなので、一時停止中も更新を待たずに受け付ける
    if (e.key === 'F5' && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey) {
      e.preventDefault() // ブラウザの再読み込みを止める
      if (!e.repeat) onRetry()
      return
    }
    if ([KEY_CODE_DEBUG, KEY_CODE_SLOW, KEY_CODE_PAUSE, KEY_CODE_STEP].includes(e.keyCode)) {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      e.preventDefault()
      if (!e.repeat) debugKeys.add(e.keyCode)
      return
    }
    if (e.keyCode === KEY_CODE_SPECIAL) e.preventDefault()
    keyboard.add(e.keyCode)
  }
  const onKeyUp = (e: KeyboardEvent) => {
    keyboard.delete(e.keyCode)
  }
  // フォーカスが外れると keyup を受け取れず押しっぱなしになるので、入力をすべて離した状態に戻す
  const reset = () => {
    debugKeys.clear()
    keyboard.clear()
    previous.clear()
    current.clear()
  }
  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', reset)
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', reset)
  })
  return {
    enterUpdate: () => {
      // キーボードとパッドを同じキーに変換する。切断したパッドの入力もここで消える。
      current = new Set(keyboard)
      const pad = findController(readGamepads() ?? [], settings.selected)
      if (pad?.id !== activePad?.id || pad?.index !== activePad?.index) {
        activePad = pad
        hatAxisIndex = -1
      }
      if (!pad) {
        return
      }
      const buttons = buttonsFor(settings, pad.id)
      for (const action of ACTIONS) {
        if (pad.buttons[buttons[action]]?.pressed) {
          current.add(ACTION_KEYS[action])
        }
      }
      if (pad.buttons[DPAD.up]?.pressed) current.add(KEY_CODE_UP)
      if (pad.buttons[DPAD.down]?.pressed) current.add(KEY_CODE_DOWN)
      if (pad.buttons[DPAD.left]?.pressed) current.add(KEY_CODE_LEFT)
      if (pad.buttons[DPAD.right]?.pressed) current.add(KEY_CODE_RIGHT)

      if (pad.mapping !== 'standard' && hatAxisIndex < 0) {
        // ニュートラルの 9/7 は通常の軸では出ない値なので、それを出している軸をハット軸とみなす
        hatAxisIndex = pad.axes.findIndex(axis => Math.abs(axis - 9 / 7) < 0.01)
      }
      if (hatAxisIndex >= 0) {
        const direction = Math.round((pad.axes[hatAxisIndex] + 1) / HAT_STEP)
        for (const key of HAT_DIRECTIONS[direction] ?? []) {
          current.add(key)
        }
      }

      // ハット軸は左スティックの入力として重複して読まない。
      const x = hatAxisIndex === 0 ? 0 : pad.axes[0] ?? 0
      const y = hatAxisIndex === 1 ? 0 : pad.axes[1] ?? 0
      if (x <= -STICK_THRESHOLD) current.add(KEY_CODE_LEFT)
      if (x >= STICK_THRESHOLD) current.add(KEY_CODE_RIGHT)
      if (y <= -STICK_THRESHOLD) current.add(KEY_CODE_UP)
      if (y >= STICK_THRESHOLD) current.add(KEY_CODE_DOWN)
    },
    leaveUpdate: (advanced = true) => {
      debugKeys.clear()
      // 停止中に押し始めた行動ボタンは、F4 で実際に進むフレームまで消費しない
      if (advanced) previous = current
    },
    isPressing: key => current.has(key),
    isPressed: key => debugKeys.has(key) || (current.has(key) && !previous.has(key)),
    isReleased: key => !current.has(key) && previous.has(key),
    reset
  }
}
