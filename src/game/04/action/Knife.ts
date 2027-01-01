import { Actor, Z_FRONT } from '../actor/Actor'
import { SimpleAppearance } from '../appearance/SimpleAppearance'
import type { MeleeWeaponSpec } from '../routine/attack/MeleeWeaponRoutine'
import { ThrownKnifeRoutine } from '../routine/attack/ThrownKnifeRoutine'
import { wait } from '../routine/Util'
import { getStage } from '../stage/Stage'
import { calcMoveXY } from '../Util'
import { MeleeFrame, MeleeMove, playMelee } from './MeleeAttack'
import type { ActionContext, ActionDefinition } from './PlayerAction'

const KNIFE_URL = '/arpg-sample/images/game/04/attack/knife.json'
const KNIFE: MeleeWeaponSpec = {
  forwardOffset: 1, damage: 1, damageType: 'weak', knockBack: 'weak', hitStop: 6, sound: 'impact'
}
const POINT = [{ x: 0, y: -22, radius: 6 }]

// 9F 目は姿勢を戻し、穂先の判定だけを残す
function stabFrames (speed: number): MeleeFrame[] {
  return [
    { duration: 2, sprite: 0, attacking: true, speed },
    { duration: 2, sprite: 2, attacking: true, speed },
    { duration: 2, sprite: 4, attacking: true },
    { duration: 2, sprite: 6, attacking: true, hits: POINT },
    { duration: 1, sprite: 8, hits: POINT, cancelable: true },
    { duration: 1, sprite: 8, cancelable: true },
    { duration: 2, sprite: 10, cancelable: true }
  ]
}

const FIRST: MeleeMove = { sheet: KNIFE_URL, weapon: KNIFE, frames: stabFrames(0), recovery: 5 }
const SECOND: MeleeMove = { sheet: KNIFE_URL, weapon: KNIFE, frames: stabFrames(1), mirrored: true, recovery: 10 }

// 投げる間隔と姿勢・硬直（フレーム）、左右のずれと判定半径（px）、速度（px/フレーム）
const THROW_URL = '/arpg-sample/images/game/04/attack/knife-throw.png'
const THROW_INTERVAL = 6
const THROW_POSE_FRAMES = 4
const THROW_RECOVERY_FRAMES = 16
const THROW_OFFSETS = [-4, 4]
const THROW_RADIUS = 5
const THROW_SPEED = 6
const THROW_FRAMES = 40

export const knife: ActionDefinition = {
  name: 'ナイフ',
  price: 100,
  levels: ['突き', '2連撃', '必殺技・投げナイフ'],
  build: level => ({
    bufferable: true,
    slide: true,
    run: ctx => playMelee(ctx, FIRST),
    followUps: level >= 2 ? [ctx => playMelee(ctx, SECOND)] : [],
    special: level >= 3 ? throwKnives : undefined,
    sheets: [KNIFE_URL],
    textures: level >= 3 ? [THROW_URL] : []
  })
}

// 片方が命中すれば 2 投後の硬直をキャンセルできる。飛んでいる弾は残す
function* throwKnives (ctx: ActionContext): Generator<void, void, unknown> {
  ctx.motionFrames = THROW_INTERVAL * THROW_OFFSETS.length + THROW_RECOVERY_FRAMES
  for (const offset of THROW_OFFSETS) {
    ctx.state.attacking = true
    const [dx, dy] = calcMoveXY(ctx.state.direction, 1)
    const shot = new Actor(
      new SimpleAppearance(THROW_URL, 51 / 96, 31 / 64),
      new ThrownKnifeRoutine(dx * THROW_SPEED, dy * THROW_SPEED, THROW_FRAMES, KNIFE, () => { ctx.hit = true }),
      [{ x: 0, y: 0, radius: THROW_RADIUS }]
    )
    shot.position.set(ctx.actor.x - dy * offset, ctx.actor.y + dx * offset)
    shot.rotation = Math.atan2(dx, -dy)
    shot.zOffset = Z_FRONT
    shot.hitSize = THROW_RADIUS * 2
    shot.passThroughActors = true
    getStage().addActor(shot, 'playerShot')
    yield* wait(THROW_POSE_FRAMES)
    ctx.state.attacking = false
    yield* wait(THROW_INTERVAL - THROW_POSE_FRAMES)
  }
  ctx.cancelable = true
  yield* wait(THROW_RECOVERY_FRAMES)
}
