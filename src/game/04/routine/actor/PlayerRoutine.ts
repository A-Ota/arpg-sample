import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_DASH, KEY_CODE_RIGHT, KEY_CODE_A, KEY_CODE_B, KEY_CODE_UP, GAME_PAD_DOWN, GAME_PAD_LEFT, GAME_PAD_RIGHT, GAME_PAD_A, GAME_PAD_B, GAME_PAD_UP, getStage } from "../../stage/Stage"
import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"
import { calcMoveXY, Dir8State } from "../../Util"
import { LongSwordRoutine } from "../attack/LongSwordRoutine"
import { KnifeRoutine } from "../attack/KnifeRoutine"
import { WeaponAppearance } from "../../appearance/WeaponAppearance"
import { wait } from "../Util"

// 通常の移動速度と、Shift を押している間のダッシュ速度（1 フレームあたりのピクセル数）
const WALK_SPEED = 1.4
const DASH_SPEED = 1.4 * 3

export class PlayerRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  constructor (private dir8State: Dir8State) {
    super()
  }
  // 押されている方向キー（またはゲームパッドの十字キー）から向き（テンキー配置）を求める。押されていなければ null
  private readDirection (): number | null {
    const input = getStage().input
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
    const speed = getStage().input.isPressing(KEY_CODE_DASH) ? DASH_SPEED : WALK_SPEED
    const [moveX, moveY] = calcMoveXY(direction, speed)
    this.actor.move(moveX, moveY)
    this.dir8State.direction = direction
  }
  private *swingLongSword (): Generator<void, void, unknown> {
    const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/long-sword.json', this.dir8State), new LongSwordRoutine(this.actor, this.dir8State))
    weapon.position.set(this.actor.x, this.actor.y)
    getStage().addActor(weapon, 'playerShot')
    yield* wait(2)
    this.dir8State.attacking = true
    yield* wait(10)
    this.dir8State.attacking = false
    const input = getStage().input
    for (let i = 0; i < 8; i++) {
      if (input.isPressed(KEY_CODE_A) || input.isPressedGamepad(GAME_PAD_A)) {
        console.log('Attack button pressed during swing')
      }
      yield
    }
    // yield* wait(8)
  }
  private *stabKnife (): Generator<void, void, unknown> {
    const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/knife.json', this.dir8State), new KnifeRoutine(this.actor, this.dir8State))
    weapon.position.set(this.actor.x, this.actor.y)
    getStage().addActor(weapon, 'playerShot')
    this.dir8State.attacking = true
    yield* wait(8)
    this.dir8State.attacking = false
    yield* wait(6)
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      this.move()
      const input = getStage().input
      if (input.isPressed(KEY_CODE_A) || input.isPressedGamepad(GAME_PAD_A)) {
        yield* this.swingLongSword()
      } else if (input.isPressed(KEY_CODE_B) || input.isPressedGamepad(GAME_PAD_B)) {
        yield* this.stabKnife()
      }
      yield
    }
  }
}
