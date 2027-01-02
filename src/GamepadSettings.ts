export const ACTION_BUTTONS = ['A', 'B', 'X', 'Y'] as const
export type ActionButton = typeof ACTION_BUTTONS[number]
export const BUTTON_CODES = { A: 90, B: 88, X: 65, Y: 83 } // Z / X / A / S
export const ACTIONS = [...ACTION_BUTTONS, 'SHIFT'] as const
export type Action = typeof ACTIONS[number]
export type Buttons = Record<Action, number>

// スーファミの配置（A:右 B:下 X:上 Y:左）。必殺技は左肩。保存済みの設定と互換性を保つため ID は SHIFT のまま。
export const DEFAULT_BUTTONS: Buttons = { A: 1, B: 0, X: 3, Y: 2, SHIFT: 4 }
export const DPAD = { up: 12, down: 13, left: 14, right: 15 }

export type Controller = Pick<Gamepad, 'id' | 'index'>
type Selection = { id: string; index?: number }
export type GamepadSettings = {
  selected: Selection | null
  profiles: { id: string; buttons: Buttons }[]
}

const STORAGE_KEY = 'game/04/controller'

// 利用不可（権限がない場合など）と、利用可能だが未接続の場合を区別する。
export function readGamepads (): Gamepad[] | null {
  if (!navigator.getGamepads) return null
  try {
    return navigator.getGamepads().filter((pad): pad is Gamepad => pad != null && pad.connected)
  } catch {
    return null
  }
}

// id は機種を表す。選択時に同じ機種が複数ある場合だけ接続枠も指定し、
// 選んだ 1 台が抜けても、残りの 1 台に操作が移らないようにする。
export function selectionFor (pads: Controller[], pad: Controller): Selection {
  const duplicate = pads.some(p => p.id === pad.id && p.index !== pad.index)
  return duplicate ? { id: pad.id, index: pad.index } : { id: pad.id }
}

export function findController<T extends Controller> (pads: T[], selected: Selection | null): T | undefined {
  if (selected == null) {
    return pads[0]
  }
  return pads.find(pad => pad.id === selected.id && (selected.index === undefined || pad.index === selected.index))
}

export function buttonsFor (settings: GamepadSettings, id?: string): Buttons {
  return settings.profiles.find(profile => profile.id === id)?.buttons ?? DEFAULT_BUTTONS
}

// 同じボタンで複数の技が出ないよう、割り当て済みなら交換する。
export function assignButton (buttons: Buttons, action: Action, index: number): Buttons {
  const previous = ACTIONS.find(key => buttons[key] === index)
  const next = { ...buttons, [action]: index }
  if (previous) {
    next[previous] = buttons[action]
  }
  return next
}

export function isActionButton (index: number): boolean {
  return Number.isInteger(index) && index >= 0 && (index < DPAD.up || index > DPAD.right)
}

export function loadGamepadSettings (): GamepadSettings {
  const defaults = { selected: null, profiles: [] }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return defaults
    }
    const { selected, profiles }: GamepadSettings = JSON.parse(raw)
    if (selected !== null && (typeof selected.id !== 'string' ||
      (selected.index !== undefined && (!Number.isInteger(selected.index) || selected.index < 0)))) {
      return defaults
    }
    return {
      selected,
      profiles: profiles.filter(({ id, buttons }) =>
        typeof id === 'string' && buttons && ACTIONS.every(key => isActionButton(buttons[key])) &&
        new Set(ACTIONS.map(key => buttons[key])).size === ACTIONS.length)
    }
  } catch {
    return defaults
  }
}

export function saveGamepadSettings (settings: GamepadSettings): void {
  if (!settings.selected && !settings.profiles.length) {
    localStorage.removeItem(STORAGE_KEY)
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }
}
