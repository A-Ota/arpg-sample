import type { Actor } from '../actor/Actor'
import type { ActionButton } from '../GamepadSettings'
import { calcMoveXY, Dir8State } from '../Util'

// 行動ごとに作る。飛び道具の命中通知も、発射したときの context だけに届く
export type ActionContext = {
  actor: Actor
  state: Dir8State
  readDirection: () => number | null
  addMeleeWeapon: (weapon: Actor) => void
  hit: boolean
  cancelable: boolean
  // 他の行動へ自由に移れる間は慣性を引き継げる
  interruptible?: boolean
  momentum?: { direction: number, nextSpeed: () => number }
  slideSpeed: number
  ignoreInput?: boolean
  holdsPitFall?: boolean
  onDamage?: () => void
}

export type ActionMove = (context: ActionContext) => Generator<void, void, unknown>

// 1 ステージ分の行動。ボタンを押した時点で通常技か必殺技を決める
export type PlayerAction = {
  run: ActionMove
  // バックステップのように、方向入力があっても振り向かずに始める行動
  keepFacing?: boolean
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
export const STEP_IN_FRAMES = 4

export function* stepIn ({ actor, state }: ActionContext, speed: number, frames = STEP_IN_FRAMES): Generator<void, void, unknown> {
  for (let i = 0; i < frames; i++) {
    actor.move(...calcMoveXY(state.direction, speed))
    yield
  }
}
