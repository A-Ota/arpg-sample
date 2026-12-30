import { PitFallRoutine } from "../interrupt/PitFallRoutine"
import { ContactChaseRoutine } from "./ContactChaseRoutine"

export class SlimeRoutine extends ContactChaseRoutine {
  // 穴に落ちたら縮んで消える
  onFallIntoPit (): void {
    this.actor.interrupt(new PitFallRoutine(this.dir8State))
  }
}
