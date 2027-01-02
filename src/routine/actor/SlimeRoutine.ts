import type { Actor } from "../../actor/Actor"
import { PitFallRoutine } from "../interrupt/PitFallRoutine"
import { ContactChaseRoutine } from "./ContactChaseRoutine"

// 体の直径 24px に 8px の余裕を持たせ、仲間の近くでだけ横にずれる
const AVOID_SLIME_DISTANCE = 32

export class SlimeRoutine extends ContactChaseRoutine {
  // 仲間を遠くから大回りしない。実際の接触は距離にかかわらず Actor.move で止める
  protected readonly avoidEnemy = (enemy: Actor): boolean =>
    enemy.status?.enemy !== 'slime' || Math.hypot(enemy.x - this.actor.x, enemy.y - this.actor.y) < AVOID_SLIME_DISTANCE

  // 穴に落ちたら縮んで消える
  onFallIntoPit (): void {
    this.actor.interrupt(new PitFallRoutine(this.dir8State))
  }
}
