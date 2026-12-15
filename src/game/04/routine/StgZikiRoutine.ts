import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_RIGHT, KEY_CODE_L_SHOT, KEY_CODE_R_SHOT, KEY_CODE_UP, GAME_PAD_DOWN, GAME_PAD_LEFT, GAME_PAD_RIGHT, GAME_PAD_L_SHOT, GAME_PAD_R_SHOT, GAME_PAD_UP, getGame } from "../Game"
import { Actor } from "../actor/Actor"
import { LaserAppearance } from "../appearance/LaserAppearance"
import { RotateAppearance } from "../appearance/RotateAppearance"
import { SimpleAppearance } from "../appearance/SimpleAppearance"
import { BulletRoutine } from "./BulletRoutine"
import { LaserRoutine } from "./LaserRoutine"
import { RoutineBase } from "./RoutineBase"

export class StgZikiRoutine extends RoutineBase {
  *generateNormalShot () {
    yield
    let nextFireFrame = 0
    while (true) {
      if (nextFireFrame === 0) {
        const bullet = new Actor(new SimpleAppearance('/arpg-sample/images/game/02/shot_red.png'), new BulletRoutine())
        bullet.position.set(this.actor.x, this.actor.y)
        getGame().addActor(bullet, 'playerShot')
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
        const bullet = new Actor(new RotateAppearance('/arpg-sample/images/game/02/shot_blue.png', 10), new BulletRoutine())
        bullet.position.set(this.actor.x + 10, this.actor.y)
        getGame().addActor(bullet, 'playerShot')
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
          laser = new Actor(new LaserAppearance(this.actor), new LaserRoutine(this.actor))
          laser.position.set(this.actor.x, this.actor.y)
          getGame().addActor(laser, 'playerShot')
        } else if (!pressing && laser != null) {
          getGame().removeActor(laser)
          laser = null
        }
      }
    } finally {
      // ルーチンが終わったら（Actor の finalize や return() でも）レーザーを残さない
      if (laser != null) {
        getGame().removeActor(laser)
      }
    }
  }
  protected *generateUpdate () {
    const lFire = this.generateNormalShot()
    const rFire = this.generateLaser()
    const input = getGame().input
    try {
      lFire.next()
      // 最初の next() に渡した値は捨てられるので、値を送らずに最初の yield まで進めておく
      rFire.next()
      while (true) {
        if (input.isPressing(KEY_CODE_LEFT) || input.isPressingGamepad(GAME_PAD_LEFT)) {
          this.actor.x -= 2
        }
        if (input.isPressing(KEY_CODE_RIGHT) || input.isPressingGamepad(GAME_PAD_RIGHT)) {
          this.actor.x += 2
        }
        if (input.isPressing(KEY_CODE_UP) || input.isPressingGamepad(GAME_PAD_UP)) {
          this.actor.y -= 2
        }
        if (input.isPressing(KEY_CODE_DOWN) || input.isPressingGamepad(GAME_PAD_DOWN)) {
          this.actor.y += 2
        }
        if (input.isPressing(KEY_CODE_L_SHOT) || input.isPressingGamepad(GAME_PAD_L_SHOT)) {
          lFire.next()
        }
        // ショットとは独立して毎フレーム送る（ショット中に押した・離した場合も取りこぼさない）
        rFire.next(input.isPressing(KEY_CODE_R_SHOT) || input.isPressingGamepad(GAME_PAD_R_SHOT))
        yield
      }
    } finally {
      // 子のコルーチンも終わらせる（generateLaser の finally でレーザーが消える）
      lFire.return(undefined)
      rFire.return(undefined)
    }
  }
}
