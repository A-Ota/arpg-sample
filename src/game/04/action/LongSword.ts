import { LongSwordSpecialAppearance } from '../appearance/LongSwordSpecialAppearance'
import type { MeleeWeaponSpec } from '../routine/attack/MeleeWeaponRoutine'
import { MeleeFrame, MeleeMove, playMelee } from './MeleeAttack'
import type { ActionDefinition } from './PlayerAction'

const SWORD_URL = '/arpg-sample/images/game/04/attack/long-sword.json'
const SPECIAL_URL = '/arpg-sample/images/game/04/attack/long-sword-sp.json'
const SWORD: MeleeWeaponSpec = {
  forwardOffset: 6, damage: 2, damageType: 'normal', knockBack: 'normal', hitStop: 6, sound: 'slash'
}

// 上向き時の手元からの相対座標（px）。返し斬りは絵と判定を一緒に左右反転する
const LEFT = [{ x: -18, y: -16, radius: 6 }]
const CENTER = [
  { x: 16, y: -18, radius: 6 },
  { x: 0, y: -21, radius: 8 },
  { x: -16, y: -18, radius: 6 }
]
const RIGHT = [{ x: 18, y: -16, radius: 6 }]

function slashFrames (speed: number): MeleeFrame[] {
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

const FIRST: MeleeMove = { sheet: SWORD_URL, weapon: SWORD, frames: slashFrames(0), recovery: 9 }
const SECOND: MeleeMove = { sheet: SWORD_URL, weapon: SWORD, frames: slashFrames(5), mirrored: true, recovery: 14 }

const WAVE = [
  { x: -22, y: -14, radius: 5 },
  { x: -13, y: -21, radius: 6 },
  { x: 0, y: -24, radius: 7 },
  { x: 13, y: -21, radius: 6 },
  { x: 22, y: -14, radius: 5 }
]
const RUSH_SPEED = 8
const RUSH: MeleeMove = {
  sheet: SPECIAL_URL,
  weapon: SWORD,
  appearance: pose => new LongSwordSpecialAppearance(SPECIAL_URL, pose),
  stopSlide: true,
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
    run: ctx => playMelee(ctx, FIRST),
    followUps: level >= 2 ? [ctx => playMelee(ctx, SECOND)] : [],
    special: level >= 3 ? ctx => playMelee(ctx, RUSH) : undefined,
    sheets: level >= 3 ? [SWORD_URL, SPECIAL_URL] : [SWORD_URL]
  })
}
