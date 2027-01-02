import { ContactChaseRoutine } from "./ContactChaseRoutine"

export class BatRoutine extends ContactChaseRoutine {
  // 飛行中は追跡時もノックバックが終わった時も穴に落ちない
  holdsPitFall (): boolean {
    return true
  }
}
