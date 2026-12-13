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
import { WeaponRoutine } from "./WeaponRoutine"
import { WeaponAppearance } from "../appearance/WeaponAppearance"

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
  // 毎フレーム、ボタンが押されているかどうかを next() で受け取り、押されている間だけレーザーを出す。
  // 押した瞬間・離した瞬間ではなく今の状態で決めるので、入力を取りこぼしても次のフレームで正しい状態に戻る
  *generateLaser (): Generator<void, void, boolean> {
    let laser: Actor | null = null
    try {
      while (true) {
        const pressing = yield
        // 衝突判定など外から消された場合は、作り直せるようにする
        if (laser != null && !laser.exists) {
          laser = null
        }
        if (pressing && laser == null) {
          laser = new Actor(new LaserAppearance(this.actor), new LaserRoutine(this.actor), this.actor.game)
          laser.position.set(this.actor.x, this.actor.y)
          this.actor.game.addActor(laser, 'playerShot')
        } else if (!pressing && laser != null) {
          this.actor.game.removeActor(laser)
          laser = null
        }
      }
    } finally {
      // ルーチンが終わったら（Actor の finalize や return() でも）レーザーを残さない
      if (laser != null) {
        this.actor.game.removeActor(laser)
      }
    }
  }
  private swingWeapon (): void {
    const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/long-sword.json'), new WeaponRoutine(this.actor), this.actor.game)
    weapon.position.set(this.actor.x, this.actor.y)
    this.actor.game.addActor(weapon, 'playerShot')
  }
  *generateUpdate () {
    while (true) {
      this.move()
      if (this.inputManager.isPressed(KEY_CODE_L_SHOT) || this.inputManager.isPressedGamepad(GAME_PAD_L_SHOT)) {
        this.swingWeapon()
      }
      yield
    }
    /*
    const lFire = this.generateNormalShot()
    const rFire = this.generateLaser()
    try {
      lFire.next()
      // 最初の next() に渡した値は捨てられるので、値を送らずに最初の yield まで進めておく
      rFire.next()
      while (true) {
        this.move()
        if (this.inputManager.isPressing(KEY_CODE_L_SHOT) || this.inputManager.isPressingGamepad(GAME_PAD_L_SHOT)) {
          lFire.next()
        }
        // ショットとは独立して毎フレーム送る（ショット中に押した・離した場合も取りこぼさない）
        rFire.next(this.inputManager.isPressing(KEY_CODE_R_SHOT) || this.inputManager.isPressingGamepad(GAME_PAD_R_SHOT))
        yield
      }
    } finally {
      // 子のコルーチンも終わらせる（generateLaser の finally でレーザーが消える）
      lFire.return(undefined)
      rFire.return(undefined)
    }
    */
  }
}
