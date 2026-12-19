import { Actor, Z_FRONT } from "../actor/Actor"
import { SpriteSheetAppearance } from "../appearance/SpriteSheetAppearance"
import { getStage } from "../stage/Stage"
import { contactPoint, findOverlap } from "../Util"
import { EmptyRoutine } from "./EmptyRoutine"

export function* wait (frames: number): Generator<void, void, unknown> {
  for (let i = 0; i < frames; ++i) {
    yield
  }
}

// 攻撃側と受ける側の当たった位置（重なっている円どうしの接点）にヒットマークを出す。
// Stage が重なりを確認してから呼ぶ onHit の中で使うので、組は必ず見つかる
export function spawnHitMark (attacker: Actor, target: Actor): void {
  const [mine, others] = findOverlap(attacker.worldHitCircles(), target.worldHitCircles())!
  const { x, y } = contactPoint(mine, others)
  const hitMark = new Actor(new SpriteSheetAppearance('/arpg-sample/images/game/04/effect/hit_mark.json', 2), new EmptyRoutine(16))
  hitMark.position.set(x, y)
  hitMark.scale.set(0.7)
  hitMark.zOffset = Z_FRONT
  getStage().addActor(hitMark, 'effect')
}
