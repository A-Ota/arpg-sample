import { Actor } from '../actor/Actor'
import { FrameSelectAppearance } from '../appearance/FrameSelectAppearance'
import { LongSwordSpecialAppearance } from '../appearance/LongSwordSpecialAppearance'
import { MeleeWeaponRoutine, MeleeWeaponSpec } from '../routine/attack/MeleeWeaponRoutine'
import { wait } from '../routine/Util'
import type { CircleLike } from '../Util'
import { ActionContext, ActionDefinition, stepIn } from './PlayerAction'

const SWORD_URL = '/arpg-sample/images/game/04/attack/long-sword.json'
const SPECIAL_URL = '/arpg-sample/images/game/04/attack/long-sword-sp.json'
const SWORD: MeleeWeaponSpec = {
  forwardOffset: 6, damage: 2, damageType: 'normal', knockBack: 'normal', hitStop: 6, sound: 'slash'
}

// 1 行が同じ絵・判定・動きを保つ区間。指定のない判定や姿勢は前の行から引き継がない
type SwordFrame = {
  duration: number // フレーム数
  sprite: number // idx_ の番号
  speed?: number // 踏み込み（px/フレーム）
  attacking?: boolean
  hits?: CircleLike[]
  cancelable?: boolean
  waves?: number // 表示する斬撃波の枚数
  resetHits?: boolean // 区間の先頭で同じ敵に再び当てられるようにする
}

type SwordMove = {
  frames: SwordFrame[]
  recovery: number // 武器が消えてからの硬直（フレーム）
  mirrored?: boolean
  special?: boolean
}

// 上向き時の手元からの相対座標（px）。返し斬りは絵と判定を一緒に左右反転する
const LEFT = [{ x: -18, y: -16, radius: 6 }]
const CENTER = [
  { x: 16, y: -18, radius: 6 },
  { x: 0, y: -21, radius: 8 },
  { x: -16, y: -18, radius: 6 }
]
const RIGHT = [{ x: 18, y: -16, radius: 6 }]

function slashFrames (speed: number): SwordFrame[] {
  return [
    { duration: 2, sprite: 0, speed },
    { duration: 2, sprite: 2, speed },
    { duration: 1, sprite: 4, attacking: true },
    { duration: 1, sprite: 4, attacking: true, hits: LEFT },
    { duration: 2, sprite: 6, attacking: true, hits: LEFT },
    { duration: 2, sprite: 8, attacking: true, hits: CENTER },
    { duration: 2, sprite: 10, attacking: true, hits: RIGHT },
    { duration: 1, sprite: 12, attacking: true, hits: RIGHT },
    { duration: 1, sprite: 12, attacking: true },
    { duration: 2, sprite: 14, cancelable: true }
  ]
}

const FIRST: SwordMove = { frames: slashFrames(0), recovery: 9 }
const SECOND: SwordMove = { frames: slashFrames(5), mirrored: true, recovery: 14 }

const WAVE = [
  { x: -22, y: -14, radius: 5 },
  { x: -13, y: -21, radius: 6 },
  { x: 0, y: -24, radius: 7 },
  { x: 13, y: -21, radius: 6 },
  { x: 22, y: -14, radius: 5 }
]
const RUSH_SPEED = 8
const RUSH: SwordMove = {
  special: true,
  recovery: 17,
  frames: [
    // 発動停止明けの 1〜10F で踏み込み、剣先まで判定を広げる
    { duration: 2, sprite: 0, speed: RUSH_SPEED, attacking: true },
    { duration: 2, sprite: 2, speed: RUSH_SPEED, attacking: true },
    { duration: 1, sprite: 4, speed: RUSH_SPEED, attacking: true },
    { duration: 1, sprite: 4, speed: RUSH_SPEED, attacking: true, hits: WAVE.slice(0, 1) },
    { duration: 2, sprite: 6, speed: RUSH_SPEED, attacking: true, waves: 1, hits: WAVE.slice(0, 2) },
    { duration: 2, sprite: 8, speed: RUSH_SPEED, attacking: true, waves: 2, hits: WAVE.slice(0, 4) },
    { duration: 2, sprite: 10, waves: 3, hits: WAVE },
    { duration: 1, sprite: 11, waves: 4, hits: WAVE },
    // 14〜15F は波だけ残し、16F に静止したまま全体をもう一度当てる
    { duration: 1, sprite: 11, waves: 4 },
    { duration: 1, sprite: 11, waves: 4, cancelable: true },
    { duration: 10, sprite: 11, waves: 4, cancelable: true, hits: WAVE, resetHits: true }
  ]
}

export const longSword: ActionDefinition = {
  name: 'ロングソード',
  price: 100,
  levels: ['斬り払い', '2連撃', '必殺技・突進斬り'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => swing(ctx, FIRST),
    followUps: level >= 2 ? [ctx => swing(ctx, SECOND)] : [],
    special: level >= 3 ? ctx => swing(ctx, RUSH) : undefined,
    sheets: level >= 3 ? [SWORD_URL, SPECIAL_URL] : [SWORD_URL]
  })
}

function* swing (ctx: ActionContext, move: SwordMove): Generator<void, void, unknown> {
  if (move.special) ctx.slideSpeed = 0
  const pose = { frame: 'idx_000', waves: 0 }
  const appearance = move.special
    ? new LongSwordSpecialAppearance(SPECIAL_URL, pose)
    : new FrameSelectAppearance(SWORD_URL, pose, 0.8, move.mirrored)
  const routine = new MeleeWeaponRoutine(ctx, SWORD)
  const weapon = new Actor(appearance, routine)
  ctx.addMeleeWeapon(weapon)
  try {
    for (const frame of move.frames) {
      pose.frame = 'idx_' + String(frame.sprite).padStart(3, '0')
      pose.waves = frame.waves ?? 0
      ctx.state.attacking = !!frame.attacking
      ctx.cancelable = !!frame.cancelable
      if (frame.resetHits) routine.resetHits()
      const hits = frame.hits ?? []
      weapon.hitCircles = move.mirrored ? hits.map(c => ({ ...c, x: -c.x })) : hits
      if (frame.speed) yield* stepIn(ctx, frame.speed, frame.duration)
      else yield* wait(frame.duration)
    }
  } finally {
    weapon.kill()
    ctx.state.attacking = false
  }
  // 硬直中も最終コマのキャンセル可否を保つ
  yield* wait(move.recovery)
}
