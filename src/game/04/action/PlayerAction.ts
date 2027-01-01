import type { Actor } from '../actor/Actor'
import type { ActionButton } from '../GamepadSettings'
import { calcMoveXY, Dir8State } from '../Util'

// 移動をキャンセルして直接出す行動だけに適用する。facing はその行動の開始時の向き
export type MovementCancel = {
  direction: number | 'facing'
  nextSpeed: () => number
  invincible?: boolean
}

// 行動ごとに作る。飛び道具の命中通知も、発射したときの context だけに届く
export type ActionContext = {
  actor: Actor
  state: Dir8State
  readDirection: () => number | null
  addMeleeWeapon: (weapon: Actor) => void
  specialButton?: ActionButton
  // フレーム表示用。長さが入力や移動先で変わる行動では総数を省く
  motionFrames?: number
  weaponFrame?: string
  hit: boolean
  cancelable: boolean
  // キャンセルを受け付ける間だけ設定する。受け取った慣性は momentum に保持する
  movementCancel?: MovementCancel
  momentum?: { direction: number, nextSpeed: () => number }
  slideSpeed: number
  ignoreInput?: boolean
  holdsPitFall?: boolean
  onDamage?: () => void
}

export type ActionMove = (context: ActionContext) => Generator<void, void, unknown>

// 1 ステージ分の行動。ボタンを押した時点で通常技か必殺技を決める
export type PlayerAction = {
  name?: string
  run: ActionMove
  movement?: boolean // 通常技がダッシュやジャンプなどの移動技
  bufferable?: boolean
  slide?: boolean
  followUps?: ActionMove[]
  special?: ActionMove
  sheets?: string[]
  textures?: string[]
}
export type EquippedActions = Record<ActionButton, PlayerAction | null>

// levels は Lv.1 から順番に、その段階で使えるようになる技を示す
export type ActionDefinition = {
  name: string
  price: number
  levels: string[]
  build: (level: number) => PlayerAction
}

export const WALK_SPEED = 1.5

export function* stepIn ({ actor, state }: ActionContext, speed: number, frames: number): Generator<void, void, unknown> {
  for (let i = 0; i < frames; i++) {
    actor.move(...calcMoveXY(state.direction, speed))
    yield
  }
}
