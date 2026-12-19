import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_DASH, KEY_CODE_RIGHT, KEY_CODE_A, KEY_CODE_B, KEY_CODE_UP, GAME_PAD_DOWN, GAME_PAD_LEFT, GAME_PAD_RIGHT, GAME_PAD_A, GAME_PAD_B, GAME_PAD_UP, getStage } from "../../stage/Stage"
import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"
import { calcMoveXY, Dir8State } from "../../Util"
import { LongSwordRoutine } from "../attack/LongSwordRoutine"
import { KnifeRoutine } from "../attack/KnifeRoutine"
import { WeaponAppearance } from "../../appearance/WeaponAppearance"
import { wait } from "../Util"
import { step } from "../../Util"


// 通常の移動速度と、Shift を押している間のダッシュ速度（1 フレームあたりのピクセル数）
const WALK_SPEED = 1.4
const DASH_SPEED = 1.4 * 3

type WeaponType = 'long-sword' | 'knife'

export class WeaponActionRoutine {
  private updater: Generator | null = null
  public cancelable = false

  constructor(private parent: PlayerRoutine, private weaponType: WeaponType) {
    this.updater = this.generateUpdate()
  }
  update (): void {
    this.updater = step(this.updater)
  }
  get finished (): boolean {
    return this.updater == null
  }
  public *generateUpdate (): Generator<void, void, unknown> {
    switch (this.weaponType) {
      case 'long-sword': {
        const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/long-sword.json', this.parent.dir8State), new LongSwordRoutine(this.parent.actor, this.parent.dir8State))
        weapon.position.set(this.parent.actor.x, this.parent.actor.y)
        getStage().addActor(weapon, 'playerShot')
        yield* wait(2)
        this.parent.dir8State.attacking = true
        yield* wait(10)
        this.parent.dir8State.attacking = false
        this.cancelable = true
        yield* wait(8)
      }
        break
      case 'knife': {
        const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/knife.json', this.parent.dir8State), new KnifeRoutine(this.parent.actor, this.parent.dir8State))
        weapon.position.set(this.parent.actor.x, this.parent.actor.y)
        getStage().addActor(weapon, 'playerShot')
        this.parent.dir8State.attacking = true
        yield* wait(8)
        this.parent.dir8State.attacking = false
        yield* wait(6)
      }
        break
    }
  }
  finalize (): void {
    const updater = this.updater
    this.updater = null
    updater?.return(undefined)
  }
}

export class PlayerRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  constructor (public dir8State: Dir8State) {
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
  private weaponActionRoutine: WeaponActionRoutine | null = null
  protected *generateUpdate (): Generator<void, void, unknown> {
    while (true) {
      const input = getStage().input
      if (this.weaponActionRoutine != null) {
        if (this.weaponActionRoutine.finished) {
          this.weaponActionRoutine = null
        } else {
          if (this.weaponActionRoutine.cancelable) {
            if (input.isPressed(KEY_CODE_A) || input.isPressedGamepad(GAME_PAD_A)) {
              this.weaponActionRoutine.finalize()
              this.weaponActionRoutine = new WeaponActionRoutine(this, 'long-sword')
            } else if (input.isPressed(KEY_CODE_B) || input.isPressedGamepad(GAME_PAD_B)) {
              this.weaponActionRoutine.finalize()
              this.weaponActionRoutine = new WeaponActionRoutine(this, 'knife')
            }
            this.weaponActionRoutine.update()
          } else {
            this.weaponActionRoutine.update()
          }
        }
      } else {
        if (input.isPressed(KEY_CODE_A) || input.isPressedGamepad(GAME_PAD_A)) {
          this.weaponActionRoutine = new WeaponActionRoutine(this, 'long-sword')
        } else if (input.isPressed(KEY_CODE_B) || input.isPressedGamepad(GAME_PAD_B)) {
          this.weaponActionRoutine = new WeaponActionRoutine(this, 'knife')
        } else {
          this.move()
        }
      }
      yield
    }
  }
}
