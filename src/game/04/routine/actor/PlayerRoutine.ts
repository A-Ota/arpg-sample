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

// ヒットの何フレーム前までに押された攻撃を連撃として受け付けるか
const RESERVE_FRAMES_BEFORE_HIT = 4

// 攻撃を始める関数。呼ぶと攻撃 1 回分のジェネレーターを返す
type Attack = () => Generator<void, void, unknown>

export class PlayerRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  // 進行中の攻撃。null なら攻撃していない
  private attack: Generator | null = null
  // 進行中の攻撃をキャンセルして次の攻撃を出せる
  private attackCancelable = false
  // 攻撃がヒットしたか
  private hasAttackHit = false
  // 押されたがまだ出していない攻撃（先行入力）。
  // ヒット前は RESERVE_FRAMES_BEFORE_HIT フレームで消え、ヒット後は攻撃が終わるまで残る
  private reservedAttack: Attack | null = null
  // reservedAttack が消えるまでの残りフレーム数（ヒットストップ中とヒット後は減らない）
  private reservedFrames = 2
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
  // 押された攻撃ボタンに対応する攻撃。押されていなければ null
  private readAttack (): Attack | null {
    const input = getStage().input
    if (input.isPressed(KEY_CODE_A) || input.isPressedGamepad(GAME_PAD_A)) {
      return () => this.swingLongSword()
    }
    if (input.isPressed(KEY_CODE_B) || input.isPressedGamepad(GAME_PAD_B)) {
      return () => this.stabKnife()
    }
    return null
  }
  // 武器の Actor を出す。キャンセルされても finally で消す
  private *swingLongSword (): Generator<void, void, unknown> {
    const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/long-sword.json', this.dir8State), new LongSwordRoutine(this.actor, this.dir8State, () => {
      this.hasAttackHit = true
    }))
    weapon.position.set(this.actor.x, this.actor.y)
    getStage().addActor(weapon, 'playerShot')
    try {
      yield* wait(2)
      this.dir8State.attacking = true
      yield* wait(10)
      this.dir8State.attacking = false
      this.attackCancelable = true
      yield* wait(8)
    } finally {
      weapon.kill()
      this.dir8State.attacking = false
      this.attackCancelable = false
      this.hasAttackHit = false
    }
  }
  private *stabKnife (): Generator<void, void, unknown> {
    const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/knife.json', this.dir8State), new KnifeRoutine(this.actor, this.dir8State))
    weapon.position.set(this.actor.x, this.actor.y)
    getStage().addActor(weapon, 'playerShot')
    try {
      this.dir8State.attacking = true
      yield* wait(8)
      this.dir8State.attacking = false
      yield* wait(6)
    } finally {
      weapon.kill()
      this.dir8State.attacking = false
      this.attackCancelable = false
      this.hasAttackHit = false
    }
  }
  protected *generateUpdate (): Generator<void, void, unknown> {
    try {
      while (true) {
        const pressed = this.readAttack()
        if (pressed != null) {
          this.reservedAttack = pressed
          this.reservedFrames = RESERVE_FRAMES_BEFORE_HIT
        }
        // ヒットストップ中は武器と一緒に止まり、押された攻撃だけ覚えておく
        if (getStage().hitStopFrame > 0) {
          yield
          continue
        }
        const next = this.reservedAttack
        // ヒットした攻撃がキャンセルできるようになったら、今の攻撃を終わらせる（finally で武器が消える）
        if (this.attack != null && this.attackCancelable && this.hasAttackHit && next != null) {
          this.attack.return(undefined)
          this.attack = null
        }
        if (this.attack != null) {
          this.attack = step(this.attack)
        }
        // 攻撃していない（このフレームで終わった場合を含む）なら、次の攻撃を出すか移動する
        if (this.attack == null) {
          if (next != null) {
            this.reservedAttack = null
            this.attack = step(next())
          } else {
            this.move()
          }
        } else if (!this.hasAttackHit && --this.reservedFrames < 0) {
          // ヒットしないまま受付時間が過ぎた先行入力は捨てる（当たり判定はこの後なので、このフレームのヒットにも間に合う）
          this.reservedAttack = null
        }
        yield
      }
    } finally {
      this.attack?.return(undefined)
    }
  }
}
