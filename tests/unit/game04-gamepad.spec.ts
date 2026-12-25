import {
  DEFAULT_BUTTONS, DPAD, assignButton, buttonsFor, findController,
  isActionButton, loadGamepadSettings, saveGamepadSettings, selectionFor
} from '@/game/04/GamepadSettings'

const first = { id: 'Pad A', index: 0 }
const second = { id: 'Pad B', index: 2 }

describe('コントローラーの選択', () => {
  it('自動選択では先頭の接続機器、指定時は選んだ機種だけを使う', () => {
    expect(findController([second], null)).toBe(second)
    expect(findController([first, second], second)).toBe(second)
    expect(findController([], second)).toBeUndefined()
  })

  it('別の機種が元の枠に入っても、再接続した機種を見つける', () => {
    const replacement = { ...first, index: second.index }
    const reconnected = { ...second, index: 1 }
    const selected = selectionFor([first, second], second)
    expect(findController([replacement], selected)).toBeUndefined()
    expect(findController([reconnected, replacement], selected)).toBe(reconnected)
  })

  it('同じ機種が複数台ある場合は選択した枠で区別する', () => {
    const sameModel = { ...second, index: 1 }
    const selected = selectionFor([sameModel, second], second)
    expect(findController([sameModel, second], selected)).toBe(second)
    expect(findController([sameModel], selected)).toBeUndefined()
  })
})

describe('ボタンの割り当て', () => {
  afterEach(() => localStorage.removeItem('game/04/controller'))

  it('使用中のボタンなら入れ替え、十字キーは移動専用にする', () => {
    expect(assignButton(DEFAULT_BUTTONS, 'SHIFT', 1)).toEqual({ A: 4, B: 0, X: 3, Y: 2, SHIFT: 1 })
    expect(Object.values(DPAD).some(isActionButton)).toBe(false)
  })

  it('選択機器と機種別の設定を保存し、他の機種には適用しない', () => {
    const buttons = assignButton(DEFAULT_BUTTONS, 'X', 7)
    saveGamepadSettings({ selected: second, profiles: [{ id: second.id, buttons }] })
    const saved = loadGamepadSettings()
    expect(saved.selected).toEqual(second)
    expect(buttonsFor(saved, second.id)).toEqual(buttons)
    expect(buttonsFor(saved, first.id)).toEqual(DEFAULT_BUTTONS)
  })

  it('保存データが壊れていたり割り当てが重複していたら初期配置を使う', () => {
    localStorage.setItem('game/04/controller', '{')
    expect(loadGamepadSettings()).toEqual({ selected: null, profiles: [] })
    const buttons = { ...DEFAULT_BUTTONS, A: DEFAULT_BUTTONS.B }
    saveGamepadSettings({ selected: first, profiles: [{ id: first.id, buttons }] })
    expect(buttonsFor(loadGamepadSettings(), first.id)).toEqual(DEFAULT_BUTTONS)
  })
})
