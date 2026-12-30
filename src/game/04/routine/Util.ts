import { Actor, Z_FRONT } from "../actor/Actor"
import { SpriteSheetAppearance } from "../appearance/SpriteSheetAppearance"
import { getStage } from "../stage/Stage"
import type { HitSound } from "../stage/StageSounds"
import { contactPoint, findOverlap } from "../Util"
import { EmptyRoutine } from "./EmptyRoutine"

export function* wait (frames: number): Generator<void, void, unknown> {
  for (let i = 0; i < frames; ++i) {
    yield
  }
}

// 飛び道具が壁やプレイ範囲の端に達したら false。壁のときだけ接触した辺にヒットマークを出す
export function moveShot (shot: Actor, dx: number, dy: number): boolean {
  const blocked = { x: 0, y: 0 }
  if (shot.move(dx, dy, blocked)) {
    spawnHitMarkAt({
      x: shot.x + Math.sign(blocked.x) * shot.hitSize / 2,
      y: shot.y + Math.sign(blocked.y) * shot.hitSize / 2
    })
    return false
  }
  return isInPlayArea(shot)
}

export function isInPlayArea ({ x, y }: { x: number, y: number }): boolean {
  const { playBounds, mapWidth, mapHeight } = getStage().field
  const { left, top, right, bottom } = playBounds ?? { left: 0, top: 0, right: mapWidth, bottom: mapHeight }
  return x >= left && x < right && y >= top && y < bottom
}

// 攻撃側と受ける側の当たった位置にヒットマークを出し、命中音を予約する。
// Stage が重なりを確認してから呼ぶ onHit の中で使うので、組は必ず見つかる
export function spawnHitMark (attacker: Actor, target: Actor, sound: HitSound = 'impact'): void {
  const [mine, others] = findOverlap(attacker.worldHitCircles(), target.worldHitCircles())!
  spawnHitMarkAt(contactPoint(mine, others))
  getStage().hitSounds.add(sound)
}

// 壁への接触でも同じ演出を使う。ダメージやヒットストップは命中した相手に応じて呼び出し側で決める
export function spawnHitMarkAt ({ x, y }: { x: number, y: number }): void {
  const hitMark = new Actor(new SpriteSheetAppearance('/arpg-sample/images/game/04/effect/hit_mark.json', 2, { updateDuringHitstop: true }), new EmptyRoutine(16))
  hitMark.position.set(x, y)
  hitMark.scale.set(0.7)
  hitMark.zOffset = Z_FRONT
  hitMark.updateZIndex()
  getStage().addActor(hitMark, 'effect')
}
