import type { UnresolvedAsset } from 'pixi.js'
import { ACTION_BUTTONS, ActionButton } from '../GamepadSettings'
import { ActionDefinition, EquippedActions } from './PlayerAction'
import { longSword } from './LongSword'
import { knife } from './Knife'
import { largeSword } from './LargeSword'
import { spear } from './Spear'
import { fireball } from './Fireball'
import { thunderbolt } from './Thunderbolt'
import { backStep, dash, jump } from './Movement'

// 行動の登録先。ショップの品揃え、装備候補、ステージで使う行動はここから作る
export const ACTION_CATALOG = {
  longSword, knife, largeSword, spear, fireball, thunderbolt, jump, dash, backStep
} satisfies Record<string, ActionDefinition>
export type ActionId = keyof typeof ACTION_CATALOG
export const ACTION_IDS = Object.keys(ACTION_CATALOG) as ActionId[]

// セッションに保存するのは ID とレベルだけ。同じ武装は一つのボタンにだけ装備する
export type Loadout = {
  slots: Record<ActionButton, ActionId | null>
  levels: Partial<Record<ActionId, number>>
}

export function initialLoadout (): Loadout {
  return {
    slots: { A: 'longSword', B: 'knife', X: 'jump', Y: 'dash' },
    levels: { longSword: 1, knife: 1, jump: 1, dash: 1 }
  }
}

export function assignAction ({ slots, levels }: Loadout, button: ActionButton, id: ActionId | null): void {
  if (id != null && !levels[id]) return
  const previous = id && ACTION_BUTTONS.find(key => slots[key] === id)
  if (previous) slots[previous] = slots[button]
  slots[button] = id
}

export function buyAction (session: { gold: number, loadout: Loadout }, id: ActionId): boolean {
  const { price, levels } = ACTION_CATALOG[id]
  const level = session.loadout.levels[id] ?? 0
  if (level >= levels.length || session.gold < price) return false
  session.gold -= price
  // 未所持の ID も Vue 2 の監視対象になるよう、一覧ごと差し替える
  session.loadout.levels = { ...session.loadout.levels, [id]: level + 1 }
  return true
}

// キャンプのデバッグ用。未所持の行動も含め、ボタン配置を保ったまま一括で取得する
export function maxOutActions (loadout: Loadout): void {
  const levels: Loadout['levels'] = {}
  for (const id of ACTION_IDS) levels[id] = ACTION_CATALOG[id].levels.length
  loadout.levels = levels
}

export function equipActions ({ slots, levels }: Loadout): EquippedActions {
  const actions = {} as EquippedActions
  for (const button of ACTION_BUTTONS) {
    const id = slots[button]
    const level = id && levels[id]
    actions[button] = id && level ? { ...ACTION_CATALOG[id].build(level), name: ACTION_CATALOG[id].name } : null
  }
  return actions
}

export function actionResources (actions: EquippedActions): (string | UnresolvedAsset)[] {
  const sheets = new Set<string>()
  const textures = new Set<string>()
  for (const action of Object.values(actions)) {
    action?.sheets?.forEach(url => sheets.add(url))
    action?.textures?.forEach(url => textures.add(url))
  }
  return [
    ...Array.from(sheets, url => ({ alias: url, src: url, data: { cachePrefix: url + '#' } })),
    ...textures
  ]
}
