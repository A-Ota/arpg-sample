import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_DASH, KEY_CODE_RIGHT, KEY_CODE_L_SHOT, KEY_CODE_R_SHOT, KEY_CODE_UP, GAME_PAD_DOWN, GAME_PAD_LEFT, GAME_PAD_RIGHT, GAME_PAD_L_SHOT, GAME_PAD_R_SHOT, GAME_PAD_UP } from "../Game"
import { Actor } from "../actor/Actor"
import { Dir8State } from "../appearance/Dir8Appearance"
import { LaserAppearance } from "../appearance/LaserAppearance"
import { RotateAppearance } from "../appearance/RotateAppearance"
import { SimpleAppearance } from "../appearance/SimpleAppearance"
import { InputManager } from "../useInputManager"
import { BulletRoutine } from "./BulletRoutine"
import { LaserRoutine } from "./LaserRoutine"
import { RoutineBase } from "./RoutineBase"
import { calcMoveXY } from "./Util"

// 通常の移動速度と、Shift を押している間のダッシュ速度（1 フレームあたりのピクセル数）
const WALK_SPEED = 1
const DASH_SPEED = 10

export class PlayerRoutine extends RoutineBase {
  constructor (private inputManager: InputManager, private dir8State: Dir8State) {
    super()
  }
  // 押されている方向キー（またはゲームパッドの十字キー）から向き（テンキー配置）を求める。押されていなければ null
  private readDirection (): number | null {
    const input = this.inputManager
    const left = input.isPressing(KEY_CODE_LEFT) || input.isPressingGamepad(GAME_PAD_LEFT)
    const right = input.isPressing(KEY_CODE_RIGHT) || input.isPressingGamepad(GAME_PAD_RIGHT)
    const up = input.isPressing(KEY_CODE_UP) || input.isPressingGamepad(GAME_PAD_UP)
    const down = input.isPressing(KEY_CODE_DOWN) || input.isPressingGamepad(GAME_PAD_DOWN)
    if (left) {
      return down ? 1 : up ? 7 : 4
    }
    if (right) {
      return down ? 3 : up ? 9 : 6
    }
    if (up) {
      return 8
    }
    if (down) {
      return 2
    }
    return null
  }
  // 方向キーに従って移動し、向きを dir8State に書き込む。Shift を押している間はダッシュ
  private move (): void {
    const direction = this.readDirection()
    if (direction == null) {
      return
    }
    const speed = this.inputManager.isPressing(KEY_CODE_DASH) ? DASH_SPEED : WALK_SPEED
    const [moveX, moveY] = calcMoveXY(direction, speed)
    this.actor.x += moveX
    this.actor.y += moveY
    this.dir8State.direction = direction
  }
  *generateNormalShot () {
    yield
    let nextFireFrame = 0
    while (true) {
      if (nextFireFrame === 0) {
        const bullet = new Actor(new SimpleAppearance('/arpg-sample/images/game/02/shot_red.png'), new BulletRoutine(), this.actor.game)
        bullet.position.set(this.actor.x, this.actor.y)
        this.actor.game.addActor(bullet, 'playerShot')
        nextFireFrame = 4
      } else {
        nextFireFrame--
      }
      yield
    }
  }
  *generateWideShot () {
    yield
    let nextFireFrame = 0
    while (true) {
      if (nextFireFrame === 0) {
        const bullet = new Actor(new RotateAppearance('/arpg-sample/images/game/02/shot_blue.png', 10), new BulletRoutine(), this.actor.game)
        bullet.position.set(this.actor.x + 10, this.actor.y)
        this.actor.game.addActor(bullet, 'playerShot')
        nextFireFrame = 4
      } else {
        nextFireFrame--
      }
      yield
    }
  }
  *generateLaser (): any {
    let bullet = null
    while (true) {
      const buttonState = yield
      if (buttonState === 'pressed') {
        if (bullet == null) {
          bullet = new Actor(new LaserAppearance(this.actor), new LaserRoutine(this.actor), this.actor.game)
          bullet.position.set(this.actor.x, this.actor.y)
          this.actor.game.addActor(bullet, 'playerShot')
        }
      } else if (buttonState === 'released') {
        if (bullet != null) {
          this.actor.game.removeActor(bullet, 'playerShot')
          bullet = null
        }
      }
    }
  }
  *generateUpdate () {
    const lFire = this.generateNormalShot()
    lFire.next()
    const rFire = this.generateLaser()
    rFire.next()
    while (true) {
      this.move()
      if (this.inputManager.isPressing(KEY_CODE_L_SHOT) || this.inputManager.isPressingGamepad(GAME_PAD_L_SHOT)) {
        lFire.next()
      }
      else if (this.inputManager.isPressed(KEY_CODE_R_SHOT) || this.inputManager.isPressedGamepad(GAME_PAD_R_SHOT)) {
        rFire.next('pressed')
      }
      else if (this.inputManager.isPressing(KEY_CODE_R_SHOT) || this.inputManager.isPressingGamepad(GAME_PAD_R_SHOT)) {
        rFire.next('pressing')
      }
      else if (this.inputManager.isReleased(KEY_CODE_R_SHOT) || this.inputManager.isReleasedGamepad(GAME_PAD_R_SHOT)) {
        // ボタンが離されたときにレーザーを消す
        rFire.next('released')
      }
      yield
    }
  }
}
