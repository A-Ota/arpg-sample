import Vue from 'vue'
import router from '@/router'
import { initialLoadout, Loadout } from '../action/Loadout'
import { TRAINING_MAPS } from '../stage/master/TrainingMaps'
import { Transition } from './Transition'

export type SceneName = 'title' | 'controller' | 'camp' | 'shop' | 'stage' | 'result'

export type StageInfo = {
  id: number
  map: 'forest' | 'sewers' | 'training'
  name: string
  // クリアしたときにもらえるお金
  reward: number
}

export const STAGES: StageInfo[] = [
  { id: 4, map: 'forest', name: '森', reward: 200 },
  { id: 5, map: 'sewers', name: '下水道', reward: 200 },
  ...TRAINING_MAPS.map(({ id, no, name }): StageInfo => ({ id, map: 'training', name: `トレーニング ${no} ${name}`, reward: 200 }))
]

export type ShopItem = {
  id: string
  name: string
  price: number
}

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'potion', name: 'ポーション', price: 50 },
  { id: 'sword', name: '鋼の剣', price: 300 }
]

type Session = {
  gold: number
  currentStage: number
  loadout: Loadout
  // アイテム ID ごとの所持数
  items: { [id: string]: number }
  // リザルトに出す結果
  result: 'clear' | 'gameOver'
}

// タイトルから始めて、リザルトを経てタイトルに戻るまでの 1 回分のプレイ状態。
// どのシーンからも読み書きし、Vue のテンプレートに反映するので observable にする
export const session: Session = Vue.observable({
  gold: 0,
  currentStage: 0,
  loadout: initialLoadout(),
  items: {},
  result: 'clear'
})

export const resetSession = (): void => {
  session.gold = 0
  session.currentStage = 0
  session.loadout = initialLoadout()
  session.items = {}
  session.result = 'clear'
}

// 幕を閉じている間に重ねて呼ばれても（ボタンの連打など）1 回だけ切り替える
let changing = false

// Overlay.vue が Pixi の初期化を終えたら登録する。それまでは幕なしで切り替える。
// 幕を閉じている途中で game/04 を離れると close() が解決しないので、外すときに changing も戻す
let transition: Transition | null = null
export const setTransition = (value: Transition | null): void => {
  transition = value
  changing = false
}

// 幕を閉じてからシーンを切り替える。幕は遷移先のシーンが準備できたら openCurtain() で開ける
export const changeScene = async (scene: SceneName, stageId?: number): Promise<void> => {
  if (changing) {
    return
  }
  changing = true
  await transition?.close()
  changing = false
  router.push(scene === 'stage' ? `/game/04/stage/${stageId}` : `/game/04/${scene}`)
}

export const openCurtain = (): void => {
  transition?.open()
}
