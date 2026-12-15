import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_DASH, KEY_CODE_RIGHT, KEY_CODE_L_SHOT, KEY_CODE_R_SHOT, KEY_CODE_UP, GAME_PAD_DOWN, GAME_PAD_LEFT, GAME_PAD_RIGHT, GAME_PAD_L_SHOT, GAME_PAD_R_SHOT, GAME_PAD_UP } from "../Game"
import { Actor } from "../actor/Actor"
import { LaserAppearance } from "../appearance/LaserAppearance"
import { InputManager } from "../useInputManager"
import { LaserRoutine } from "./LaserRoutine"
import { RoutineBase } from "./RoutineBase"
import { calcMoveXY, Dir8State } from "../Util"
import { WeaponRoutine } from "./WeaponRoutine"
import { WeaponAppearance } from "../appearance/WeaponAppearance"
import { wait } from "./Util"

// 通常の移動速度と、Shift を押している間のダッシュ速度（1 フレームあたりのピクセル数）
const WALK_SPEED = 1.6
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
    this.actor.move(moveX, moveY)
    this.dir8State.direction = direction
  }
  private *swingWeapon (): Generator<void, void, unknown> {
    const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/long-sword.json', this.dir8State), new WeaponRoutine(this.actor, this.dir8State), this.actor.game)
    weapon.position.set(this.actor.x, this.actor.y)
    this.actor.game.addActor(weapon, 'playerShot')
    yield* wait(10)
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      this.move()
      if (this.inputManager.isPressed(KEY_CODE_L_SHOT) || this.inputManager.isPressedGamepad(GAME_PAD_L_SHOT)) {
        yield* this.swingWeapon()
      }
      yield
    }
  }
}
