import * as PIXI from "pixi.js"
import { Game } from "../Game"
import { AppearanceBase } from "../appearance/ApppearanceBase"
import { RoutineBase } from "../routine/RoutineBase"

export class Actor extends PIXI.Container {
  // dispose() 済み。Game から外され、以後は更新されない
  public removed = false
  private routineUpdater: Generator | null = null
  private appearanceUpdater: Generator | null = null
  // update() でコルーチンを実行中。実行中のジェネレーターには return() を呼べないので、dispose() の後始末を遅らせる
  private updating = false
  constructor (private appearance: AppearanceBase, private routine: RoutineBase | null, public game: Game) {
    super()
    appearance.setup(this)
    if (this.routine != null) {
      this.routine.actor = this
      this.routineUpdater = this.routine.generateUpdate()
    }
    this.appearanceUpdater = this.appearance.generateUpdate()
  }
  update (delta: number) {
    if (this.removed) {
      return
    }
    this.updating = true
    try {
      this.routineUpdater = step(this.routineUpdater)
      // ルーチンが自分を消した場合は、見た目を更新しない
      if (!this.removed) {
        this.appearanceUpdater = step(this.appearanceUpdater)
      }
    } finally {
      this.updating = false
    }
    if (this.removed) {
      this.finalize()
    }
  }
  // コルーチンを終わらせ（ルーチン側の finally が実行される）、Pixi オブジェクトを破棄する。何度呼んでもよい
  dispose () {
    if (this.removed) {
      return
    }
    this.removed = true
    if (!this.updating) {
      this.finalize()
    }
  }
  private finalize () {
    const routineUpdater = this.routineUpdater
    const appearanceUpdater = this.appearanceUpdater
    this.routineUpdater = null
    this.appearanceUpdater = null
    routineUpdater?.return(undefined)
    appearanceUpdater?.return(undefined)
    // テクスチャは Assets のキャッシュを共有しているので破棄しない（children のみ）
    this.destroy({ children: true })
  }
}

// ジェネレーターを 1 フレーム進める。終わったら null を返す
function step (generator: Generator | null): Generator | null {
  if (generator == null) {
    return null
  }
  return generator.next().done ? null : generator
}
