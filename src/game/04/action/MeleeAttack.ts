import { Actor } from '../actor/Actor'
import type { AppearanceBase } from '../appearance/ApppearanceBase'
import { FrameSelectAppearance } from '../appearance/FrameSelectAppearance'
import { MeleeWeaponRoutine, MeleeWeaponSpec } from '../routine/attack/MeleeWeaponRoutine'
import { wait } from '../routine/Util'
import { calcMoveXY, CircleLike, directionRotation } from '../Util'
import { ActionContext, stepIn } from './PlayerAction'

// 各行を duration フレーム再生。省略した判定・姿勢は前の行から引き継がない
export type MeleeFrame = {
  duration: number
  sprite: number // idx_ の番号
  speed?: number // 踏み込み（px/フレーム）
  attacking?: boolean
  hits?: CircleLike[]
  cancelable?: boolean
  waves?: number // 重ねて表示する斬撃波の枚数
  resetHits?: boolean // 区間の先頭で、同じ敵に再び当てられるようにする
  knockBack?: MeleeWeaponSpec['knockBack'] // resetHits で始まる段の吹き飛ばし
}

type MeleePose = { frame: string, waves: number }

export type MeleeMove = {
  sheet: string
  weapon: MeleeWeaponSpec
  frames: MeleeFrame[]
  startup?: number // 武器が出る前の待ち時間（フレーム）
  recovery: number // 武器が消えてからの硬直（フレーム）
  mirrored?: boolean
  stopSlide?: boolean
  appearance?: (pose: MeleePose) => AppearanceBase
}

type EquippedMelee = {
  weapon: Actor
  setFrame: (frame: MeleeFrame) => void
  remove: () => void
}

export function equipMelee (ctx: ActionContext, move: Pick<MeleeMove, 'sheet' | 'weapon' | 'mirrored' | 'appearance'>): EquippedMelee {
  const pose = { frame: 'idx_000', waves: 0 }
  const appearance = move.appearance
    ? move.appearance(pose)
    : new FrameSelectAppearance(move.sheet, pose, 0.8, move.mirrored)
  const routine = new MeleeWeaponRoutine(ctx, move.weapon)
  const weapon = new Actor(appearance, routine)
  if (move.weapon.signedRotation) {
    const [dx, dy] = calcMoveXY(ctx.state.direction, 1)
    weapon.rotation = Math.atan2(dx, -dy)
  } else {
    weapon.rotation = directionRotation(ctx.state.direction)
  }
  ctx.addMeleeWeapon(weapon)

  function setFrame (frame: MeleeFrame): void {
    pose.frame = 'idx_' + String(frame.sprite).padStart(3, '0')
    pose.waves = frame.waves ?? 0
    ctx.weaponFrame = pose.frame
    ctx.state.attacking = !!frame.attacking
    ctx.cancelable = !!frame.cancelable
    if (frame.resetHits) routine.resetHits(frame.knockBack)
    const hits = frame.hits ?? []
    weapon.hitCircles = move.mirrored ? hits.map(c => ({ ...c, x: -c.x })) : hits
  }

  function remove (): void {
    weapon.kill()
    ctx.state.attacking = false
    ctx.weaponFrame = undefined
  }

  return { weapon, setFrame, remove }
}

export function* playMelee (ctx: ActionContext, move: MeleeMove): Generator<void, void, unknown> {
  const startup = move.startup ?? 0
  ctx.motionFrames = startup + move.frames.reduce((sum, frame) => sum + frame.duration, 0) + move.recovery
  if (move.stopSlide) ctx.slideSpeed = 0
  yield* wait(startup)
  const melee = equipMelee(ctx, move)
  try {
    for (const frame of move.frames) {
      melee.setFrame(frame)
      if (frame.speed) yield* stepIn(ctx, frame.speed, frame.duration)
      else yield* wait(frame.duration)
    }
  } finally {
    melee.remove()
  }
  ctx.cancelable = true
  yield* wait(move.recovery)
}
