import * as PIXI from "pixi.js"
import { Game } from "../Game"
import { AppearanceBase } from "../appearance/ApppearanceBase"
import { RoutineBase } from "../routine/RoutineBase"

export class Actor extends PIXI.Container {
  // ゲームに存在している。kill() で false になり、以後は更新されない。
  // 実際の後始末（finalize）は Game.update の最後でまとめて行う
  public exists = true
  private routineUpdater: Generator | null = null
  private appearanceUpdater: Generator | null = null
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
    if (!this.exists) {
      return
    }
    this.routineUpdater = step(this.routineUpdater)
    // ルーチンが自分を消した場合は、見た目を更新しない
    if (this.exists) {
      this.appearanceUpdater = step(this.appearanceUpdater)
    }
  }
  // 存在しない状態にする。何度呼んでもよい。
  // ルーチンの実行中に自分を消すこともあるので、ここではジェネレーターに触らない（実行中のジェネレーターに return() は呼べない）
  kill () {
    this.exists = false
  }
  // Game が更新ループの外で呼ぶ。コルーチンを終わらせ（ルーチン側の finally が実行される）、Pixi オブジェクトを破棄する
  finalize () {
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
