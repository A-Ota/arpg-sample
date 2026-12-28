import { ACTION_BUTTONS } from '../GamepadSettings'
import { ACTION_CATALOG, ACTION_IDS, assignAction, initialLoadout, Loadout } from './Loadout'

const STORAGE_KEY = 'game/04/debugLoadout'

export function loadDebugLoadout (): Loadout | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const { slots, levels }: Loadout = JSON.parse(raw)
    // 開発中に武装の追加・削除やレベル上限の変更があっても、今使える装備だけ復元する
    const loadout = initialLoadout()
    for (const id of ACTION_IDS) {
      const level = levels[id]
      if (level !== undefined && Number.isInteger(level) && level >= 1 && level <= ACTION_CATALOG[id].levels.length) {
        loadout.levels[id] = level
      }
    }
    for (const button of ACTION_BUTTONS) {
      const id = slots[button]
      if (id === null || ACTION_IDS.includes(id)) assignAction(loadout, button, id)
    }
    return loadout
  } catch {
    return null
  }
}

export function saveDebugLoadout (loadout: Loadout): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loadout))
  } catch {
    // ストレージが使えない場合もメモリ上の装備でプレイを続ける
  }
}
