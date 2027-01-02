import { RoutineBase } from "./RoutineBase"
import { wait } from "./Util"

export class EmptyRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  constructor (private lifeTime: number | null = null) {
    super()
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    if (this.lifeTime === null) {
      while (true) {
        yield
      }
    } else {
      yield* wait(this.lifeTime)
    }
    this.actor.kill()
  }
}
