import { Dir8State } from "../appearance/Dir8Appearance"
import { RoutineBase } from "./RoutineBase"

export class UroUroRoutine extends RoutineBase {
  private counter = 0
  constructor (private dir8State: Dir8State) {
    super()
  }

  *generateUpdate () {
    while (true) {
      this.dir8State.direction = this.counter % 100 < 50 ? 2 : 6
      this.counter++
      yield
    }
  }
}
