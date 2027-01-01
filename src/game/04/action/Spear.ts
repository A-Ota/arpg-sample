import type { MeleeWeaponSpec } from '../routine/attack/MeleeWeaponRoutine'
import { MeleeFrame, MeleeMove, playMelee } from './MeleeAttack'
import type { ActionDefinition } from './PlayerAction'

const SHEET = '/arpg-sample/images/game/04/attack/spier.json'
const SPEAR: MeleeWeaponSpec = {
  signedRotation: true, forwardOffset: 8, damage: 2, damageType: 'normal', knockBack: 'weak', hitStop: 6, sound: 'impact'
}
const STARTUP = 6 // 手元に槍が出るまでのフレーム数
const LUNGE_SPEED = 3 // px/フレーム
const THRUST = [46, 36, 26, 16, 6].map(distance => ({ x: 0, y: -distance, radius: 5 }))
const WINDUP = [0, 1, 2, 3, 4, 5]
const QUICK_WINDUP = [0, 2, 4, 5]
const RETRACT = [11, 7, 6, 5]

// 突きごとに同じ相手に当たる。返しと三連突きの最終段は強く吹き飛ばす
function thrust (windup: number[], speed: number, knockBack: MeleeWeaponSpec['knockBack']): MeleeFrame[] {
  return [
    ...windup.map(sprite => ({ duration: 1, sprite })),
    { duration: 1, sprite: 6, attacking: true, speed },
    { duration: 1, sprite: 7, attacking: true, speed },
    { duration: 1, sprite: 8, attacking: true, speed, hits: THRUST, resetHits: true, knockBack },
    { duration: 1, sprite: 9, attacking: true, speed, hits: THRUST },
    { duration: 1, sprite: 10, attacking: true, hits: THRUST },
    { duration: 1, sprite: 11, attacking: true }
  ]
}

const FIRST: MeleeMove = {
  sheet: SHEET, weapon: SPEAR, startup: STARTUP, frames: thrust(WINDUP, 0, 'weak'), recovery: 13
}
const SECOND: MeleeMove = {
  sheet: SHEET, weapon: SPEAR, startup: STARTUP, mirrored: true,
  frames: thrust(WINDUP, LUNGE_SPEED, 'normal'), recovery: 18
}
const TRIPLE: MeleeMove = {
  sheet: SHEET, weapon: SPEAR, startup: STARTUP, stopSlide: true, recovery: 18,
  frames: [
    ...thrust(QUICK_WINDUP, LUNGE_SPEED, 'weak'),
    ...thrust(RETRACT, LUNGE_SPEED, 'weak'),
    ...thrust(RETRACT, LUNGE_SPEED, 'normal')
  ]
}

export const spear: ActionDefinition = {
  name: 'スピア',
  price: 100,
  levels: ['貫通突き', '2連撃', '必殺技・三連突き'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => playMelee(ctx, FIRST),
    followUps: level >= 2 ? [ctx => playMelee(ctx, SECOND)] : [],
    special: level >= 3 ? ctx => playMelee(ctx, TRIPLE) : undefined,
    sheets: [SHEET]
  })
}
