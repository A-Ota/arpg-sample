import * as PIXI from "pixi.js"
import { MoveCommand, MoveResult, NO_MOVE, Routine, RoutineGenerator } from '@/game/03/routine'

// キャラクター
export class Character {
  public x = 0
  public y = 0
  public hitCircle: PIXI.Circle = new PIXI.Circle(0, 0, 12)
  public hitRect: PIXI.Rectangle = new PIXI.Rectangle(-12, -12, 24, 24)
  private animationFrame = 0
  private _currentDirection = 2
  // ルーチンが要求した、このフレームの行動（Field が衝突判定をして確定させる）
  public preUpdateInfo: MoveCommand | null = null
  // 直前のフレームの行動の結果（次の preUpdate でルーチンに渡す）
  public moveResult: MoveResult = NO_MOVE
  private routineIterator: RoutineGenerator | null = null
  public bodySprite!: PIXI.Sprite
  public shadowSprite!: PIXI.Sprite
  public debugCircle!: PIXI.Graphics
  public debugRect!: PIXI.Graphics
  set currentDirection(value: number) {
    this._currentDirection = value
    this.syncTexture()
  }
  get currentDirection() {
    return this._currentDirection
  }
  private animationStep = 0
  constructor(private sheet: PIXI.Spritesheet, shadowTexture: PIXI.Texture, routine: Routine | null = null) {
    // 体（スプライトシートの character-{方向}-{コマ} を使う）
    this.bodySprite = new PIXI.Sprite(sheet.textures['character-2-0'])
    this.setRoutine(routine)
    this.bodySprite.anchor.set(0.5, 1)

    // 影
    this.shadowSprite = PIXI.Sprite.from(shadowTexture)
    this.shadowSprite.alpha = 0.5
    this.shadowSprite.anchor.set(0.5, 0.5)

    // 当たり判定
    this.debugCircle = new PIXI.Graphics()
    this.debugCircle.alpha = 0.7
    this.debugCircle.circle(0, 0, 11).stroke({ width: 2, color: 0xFF5555, alpha: 1 })
    this.debugRect = new PIXI.Graphics()
    this.debugRect.alpha = 0.7
    this.debugRect.rect(this.hitRect.x, this.hitRect.y, this.hitRect.width, this.hitRect.height).stroke({ width: 2, color: 0x5555FF, alpha: 1 })
  }
  private syncTexture() {
    this.bodySprite.texture = this.sheet.textures[`character-${this.currentDirection}-${this.animationStep === 3 ? 1 : this.animationStep}`]
  }
  // ルーチンを差し替える。実行中のルーチンは return() で終わらせる（ルーチン側の finally が実行される）
  public setRoutine(routine: Routine | null) {
    this.routineIterator?.return()
    this.routineIterator = routine != null ? routine(this) : null
    this.moveResult = NO_MOVE
  }
  // ルーチンを 1 フレーム進め、このフレームの行動を preUpdateInfo に入れる
  public preUpdate() {
    if (this.routineIterator == null) {
      return
    }
    // 直前の行動の結果を yield の戻り値として渡す（初回の next() に渡した値は捨てられる）
    const step = this.routineIterator.next(this.moveResult)
    if (step.done) {
      this.routineIterator = null
      return
    }
    this.preUpdateInfo = step.value
  }
  public update() {
    [this.bodySprite.x, this.bodySprite.y] = [this.x, this.y + 8]
    ;[this.shadowSprite.x, this.shadowSprite.y] = [this.x, this.y]
    ;[this.hitCircle.x, this.hitCircle.y] = [this.x, this.y]
    ;[this.debugCircle.x, this.debugCircle.y] = [this.x, this.y]
    ;[this.hitRect.x, this.hitRect.y] = [this.x - 12, this.y - 12]
    ;[this.debugRect.x, this.debugRect.y] = [this.x, this.y]
    this.bodySprite.zIndex = this.bodySprite.position.y
    ++this.animationFrame
    if (this.animationFrame > 30) {
      this.animationFrame = 0
      this.animationStep = (this.animationStep + 1) % 4
      this.syncTexture()
    }
  }
}
