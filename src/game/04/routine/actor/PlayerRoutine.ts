import * as PIXI from "pixi.js"
import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_RIGHT, KEY_CODE_A, KEY_CODE_B, KEY_CODE_X, KEY_CODE_Y, KEY_CODE_SHIFT, KEY_CODE_UP, GAME_PAD_DOWN, GAME_PAD_LEFT, GAME_PAD_RIGHT, GAME_PAD_A, GAME_PAD_B, GAME_PAD_X, GAME_PAD_Y, GAME_PAD_UP, getStage } from "../../stage/Stage"
import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"
import { calcMoveXY, Dir8State } from "../../Util"
import { LongSwordRoutine } from "../attack/LongSwordRoutine"
import { KnifeRoutine } from "../attack/KnifeRoutine"
import { WeaponAppearance } from "../../appearance/WeaponAppearance"
import { wait } from "../Util"
import { step } from "../../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { FallRoutine } from "../interrupt/FallRoutine"
import { PitFallRoutine } from "../interrupt/PitFallRoutine"

// 通常の移動速度（1 フレームあたりのピクセル数）
const WALK_SPEED = 1.5
// ダッシュの速度（1 フレームあたりのピクセル数）、速度を保つフレーム数、その後に毎フレーム掛ける減速率。
// 押したフレームを 1 フレーム目として、1〜8 フレーム目は 4.5、9〜12 フレーム目は 3.6 → 2.9 → 2.3 → 1.8 と減速し、
// 歩きの速度を下回る 13 フレーム目に終わる（約 47 ピクセル）。
// ダッシュ中にジャンプすると、空中でもこの速度の変化を同じフレームから続ける
const DASH_SPEED = WALK_SPEED * 3
const DASH_FULL_FRAMES = 12
const DASH_DECAY = 0.8
// ダッシュ中に出した攻撃の滑り。その時点のダッシュの速度で滑り出し、
// 毎フレームこの率を掛けて減速し、SLIDE_MIN_SPEED を下回ったら止まる（速度 4.5 からなら約 26 ピクセル滑る）
const SLIDE_DECAY = 0.85
const SLIDE_MIN_SPEED = 0.5

// ヒットの何フレーム前までに押された攻撃を連撃として受け付けるか
const RESERVE_FRAMES_BEFORE_HIT = 4
// 通常攻撃どうしをキャンセルで繋げられる回数（1 なら 2 連撃まで）。必殺技へのキャンセルは数に入れない
const MAX_CHAIN_COUNT = 1
// 2 撃目の踏み込みの速度（1 フレームあたりのピクセル数）とフレーム数
const STEP_IN_SPEED = 5
const STEP_IN_FRAMES = 4
// 必殺技の発動フレームを含めて停止するフレーム数
const SPECIAL_CHARGE_FRAMES = 18
// 必殺技の踏み込みの速度（1 フレームあたりのピクセル数）。フレーム数は 2 撃目と同じで、約 32 ピクセル進む（2 撃目は約 20 ピクセル）
const SPECIAL_STEP_IN_SPEED = 8
// ジャンプの初速（1 フレームあたりのピクセル数）、重力（1 フレームごとに速度から引くピクセル数）、頂点で高さを保つフレーム数。
// 押したフレームを 1 フレーム目として、1〜12 フレーム目に上昇（最高 約 25 ピクセル）、13〜16 フレーム目に頂点で滞空、
// 17〜26 フレーム目に下降し、27 フレーム目に着地する
const JUMP_SPEED = 4
const JUMP_GRAVITY = 0.35
const JUMP_APEX_HANG_FRAMES = 5
// 穴に落ちて復帰したときに受けるダメージ
const PIT_FALL_DAMAGE = 2

// 攻撃に使う武器。必殺技は通常攻撃と別の武器として扱う
type Weapon = 'longSword' | 'longSwordSpecial' | 'knife'

// ダッシュの frame フレーム目（1 始まり）の速度
const dashSpeedAt = (frame: number): number => frame <= DASH_FULL_FRAMES ? DASH_SPEED : DASH_SPEED * DASH_DECAY ** (frame - DASH_FULL_FRAMES)

export class PlayerRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  // 進行中の攻撃。null なら攻撃していない
  private attack: Generator | null = null
  // 進行中（または最後）の攻撃の武器
  private attackWeapon: Weapon | null = null
  // 進行中の攻撃がキャンセルで何回繋がったか（0 なら 1 撃目）
  private chainCount = 0
  // 進行中の攻撃をキャンセルして次の攻撃を出せる
  private attackCancelable = false
  // 攻撃がヒットしたか
  private hasAttackHit = false
  // 押されたがまだ出していない攻撃（先行入力）。
  // ヒット前は RESERVE_FRAMES_BEFORE_HIT フレームで消え、ヒット後は攻撃が終わるまで残る
  private reservedAttack: Weapon | null = null
  // reservedAttack が消えるまでの残りフレーム数（ヒットストップ中とヒット後は減らない）
  private reservedFrames = 2
  // 進行中のジャンプ。null でなければジャンプ状態（移動だけ受け付け、攻撃やジャンプの入力は捨てる）。
  // 高さは見た目のためだけに dir8State.jumpHeight へ書き、判定には使わない
  private jump: Generator | null = null
  // ジャンプ中に被弾した。上昇と頂点の滞空を打ち切り、すぐに下降させる
  private jumpHit = false
  // ダッシュの次に進むフレーム（1 始まり）。0 ならダッシュしていない。
  // 地上ではダッシュ状態（向きは固定、攻撃とジャンプだけ受け付ける）、空中では慣性として進む
  private dashFrame = 0
  // ダッシュの向き（テンキー配置）。空中では方向キーで dir8State の向きが変わるので、慣性の向きはこちらで持つ
  private dashDirection = 2
  // ダッシュ中に出した攻撃で滑る速度（1 フレームあたりのピクセル数）。向いている方向へ進む
  private slideSpeed = 0
  // 最後に穴の外にいた位置。穴に落ちたらここに戻る。毎フレームの最初に書き込むので、初期値は使われない
  private groundPosition: PIXI.PointData = { x: 0, y: 0 }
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
  // 方向キーに従って移動し、向きを dir8State に書き込む
  private move (): void {
    const direction = this.readDirection()
    if (direction == null) {
      return
    }
    const [moveX, moveY] = calcMoveXY(direction, WALK_SPEED)
    this.actor.move(moveX, moveY)
    this.dir8State.direction = direction
  }
  // 押された攻撃ボタンに対応する武器。押されていなければ null。
  // 必殺技かどうかはボタンを押した瞬間の SHIFT で決まり、先行入力の間に離しても変わらない
  private readAttack (): Weapon | null {
    const input = getStage().input
    if (input.isPressed(KEY_CODE_A) || input.isPressedGamepad(GAME_PAD_A)) {
      return input.isPressing(KEY_CODE_SHIFT) ? 'longSwordSpecial' : 'longSword'
    }
    if (input.isPressed(KEY_CODE_B) || input.isPressedGamepad(GAME_PAD_B)) {
      return 'knife'
    }
    return null
  }
  // ジャンプボタンが押されたか
  private readJump (): boolean {
    const input = getStage().input
    return input.isPressed(KEY_CODE_X) || input.isPressedGamepad(GAME_PAD_X)
  }
  // ダッシュボタンが押されたか
  private readDash (): boolean {
    const input = getStage().input
    return input.isPressed(KEY_CODE_Y) || input.isPressedGamepad(GAME_PAD_Y)
  }
  // ダッシュを 1 フレーム進め、そのフレームの速度を返す。次のフレームの速度が歩きより遅くなるなら、このフレームで終える
  private advanceDash (): number {
    const speed = dashSpeedAt(this.dashFrame)
    this.dashFrame = dashSpeedAt(this.dashFrame + 1) < WALK_SPEED ? 0 : this.dashFrame + 1
    return speed
  }
  // 地上のダッシュ。方向キーを無視してダッシュの向きへ進む
  private runDash (): void {
    const [moveX, moveY] = calcMoveXY(this.dashDirection, this.advanceDash())
    this.actor.move(moveX, moveY)
  }
  // 空中の移動。ダッシュの慣性と方向キーの移動を足し、速さは慣性と歩きの速い方までに抑える。
  // ダッシュの後半に跳んでも歩きながらのジャンプより遅くならず、慣性と同じ向きに入れてもダッシュより速くならない
  private moveInAir (): void {
    const [inertiaX, inertiaY] = this.dashFrame > 0 ? calcMoveXY(this.dashDirection, this.advanceDash()) : [0, 0]
    const direction = this.readDirection()
    const [inputX, inputY] = direction != null ? calcMoveXY(direction, WALK_SPEED) : [0, 0]
    if (direction != null) {
      this.dir8State.direction = direction
    }
    const moveX = inertiaX + inputX
    const moveY = inertiaY + inputY
    const length = Math.hypot(moveX, moveY)
    const limit = Math.max(Math.hypot(inertiaX, inertiaY), Math.hypot(inputX, inputY))
    const rate = length > limit ? limit / length : 1
    this.actor.move(moveX * rate, moveY * rate)
  }
  // 上昇 → 頂点で滞空 → 下降の順に高さを更新する。高さが 0 以下になったフレームで着地して終わる。
  // jumpHit が立ったら上昇・滞空を次のフレームで打ち切り、その時点の高さから速度 0 で落ち始める
  private *leap (): Generator<void, void, unknown> {
    let height = 0
    let speed = JUMP_SPEED
    try {
      while (speed > 0 && !this.jumpHit) {
        height += speed
        this.dir8State.jumpHeight = height
        yield
        speed -= JUMP_GRAVITY
      }
      for (let i = 0; i < JUMP_APEX_HANG_FRAMES && !this.jumpHit; i++) {
        yield
      }
      speed = Math.min(speed, 0)
      while (true) {
        speed -= JUMP_GRAVITY
        height += speed
        if (height <= 0) {
          return
        }
        this.dir8State.jumpHeight = height
        yield
      }
    } finally {
      this.dir8State.jumpHeight = 0
    }
  }
  // 被弾（DamagedRoutine の割り込み）は攻撃側の onHit で入り、その後にこの onHit が呼ばれる。
  // ダッシュと滑りは被弾で打ち切る。
  // 割り込み中はこのルーチンが止まり、ジャンプも空中で止まってしまうので、下降に切り替えたジャンプを FallRoutine として割り込みに並べて進める
  onHit (): void {
    if (!this.actor.isInterruptedBy(DamagedRoutine)) {
      return
    }
    this.dashFrame = 0
    this.slideSpeed = 0
    if (this.jump == null) {
      return
    }
    this.jumpHit = true
    this.actor.interrupt(new FallRoutine(this.jump))
    this.jump = null
  }
  // ジャンプ中は穴の上を飛び越えられる。着地した位置が穴なら、着地したフレームで落ちる
  holdsPitFall (): boolean {
    return this.jump != null
  }
  // 攻撃中なら取りやめ（武器は finally で消える）、先行入力・ダッシュ・滑りも捨ててから落ちる。復帰後は何もしていない状態から再開する
  onFallIntoPit (): void {
    this.attack?.return(undefined)
    this.attack = null
    this.reservedAttack = null
    this.dashFrame = 0
    this.slideSpeed = 0
    this.actor.interrupt(new PitFallRoutine(this.dir8State, { position: this.groundPosition, damage: PIT_FALL_DAMAGE }))
  }
  // 攻撃 1 回分のジェネレーターを返す
  private startAttack (weapon: Weapon, chainCount: number): Generator<void, void, unknown> {
    switch (weapon) {
      case 'longSword':
        return this.swingLongSword(chainCount === 1, false)
      case 'longSwordSpecial':
        return this.swingLongSword(false, true)
      case 'knife':
        return this.stabKnife()
    }
  }
  // 進行中の攻撃をキャンセルして next に繋げられるか。必殺技には通常の長剣の何撃目からでも繋がる
  private canChainTo (next: Weapon | null): boolean {
    if (!this.attackCancelable || !this.hasAttackHit) {
      return false
    }
    if (next === 'longSwordSpecial') {
      return this.attackWeapon === 'longSword'
    }
    return next === this.attackWeapon && this.chainCount < MAX_CHAIN_COUNT
  }
  // 向いている方向へ踏み込む
  private *stepIn (speed: number): Generator<void, void, unknown> {
    for (let i = 0; i < STEP_IN_FRAMES; i++) {
      const [moveX, moveY] = calcMoveXY(this.dir8State.direction, speed)
      this.actor.move(moveX, moveY)
      yield
    }
  }
  // 武器の Actor を出す。キャンセルされても finally で消す。
  // 2 撃目（mirrored）は踏み込みつつ逆向きに振る。必殺技（special）は 2 撃目より深く踏み込み、他の攻撃ではキャンセルできない
  private *swingLongSword (mirrored: boolean, special: boolean): Generator<void, void, unknown> {
    if (special) {
      // 停止中は generateUpdate が攻撃を進めないので、次にここへ戻るのは停止が明けたフレーム。
      // 武器の生成と踏み込みを同時に始めるため、その直前で止める
      this.dir8State.specialChargeFrames = SPECIAL_CHARGE_FRAMES
      getStage().hitStop(SPECIAL_CHARGE_FRAMES)
      try {
        yield
      } finally {
        this.dir8State.specialChargeFrames = 0
      }
    }
    const jsonPath = special ? '/arpg-sample/images/game/04/attack/long-sword-sp.json' : '/arpg-sample/images/game/04/attack/long-sword.json'
    const weapon = new Actor(new WeaponAppearance(jsonPath, this.dir8State, mirrored), new LongSwordRoutine(this.actor, this.dir8State, mirrored, () => {
      this.hasAttackHit = true
    }))
    weapon.position.set(this.actor.x, this.actor.y)
    getStage().addActor(weapon, 'playerShot')
    try {
      if (special) {
        yield* this.stepIn(SPECIAL_STEP_IN_SPEED)
      } else {
        yield* mirrored ? this.stepIn(STEP_IN_SPEED) : wait(STEP_IN_FRAMES)
      }
      this.dir8State.attacking = true
      yield* wait(10)
      this.dir8State.attacking = false
      this.attackCancelable = !special
      yield* wait(mirrored || special ? 16 : 11)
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
      yield* wait(9)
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
        // 前のフレームの終わりに穴の外にいたなら、そこを復帰位置にする（穴の上を飛び越えている間は更新しない）
        if (!getStage().field.isPit(this.actor)) {
          this.groundPosition = { x: this.actor.x, y: this.actor.y }
        }
        // ジャンプ中に押された攻撃は先行入力にも残さない（着地と同時に出ないようにする）
        const pressed = this.jump == null ? this.readAttack() : null
        if (pressed != null) {
          this.reservedAttack = pressed
          this.reservedFrames = RESERVE_FRAMES_BEFORE_HIT
        }
        // ヒットストップ中は武器と一緒に止まり、押された攻撃だけ覚えておく
        if (getStage().hitStopFrame > 0) {
          yield
          continue
        }
        // ジャンプ中は移動だけ（ダッシュの慣性があれば乗せる）。着地したフレームまではジャンプ状態として扱う。
        // ダッシュは 12 フレームで終わり、ジャンプより必ず先に切れるので、着地後に慣性は残らない
        if (this.jump != null) {
          this.jump = step(this.jump)
          this.moveInAir()
          yield
          continue
        }
        const next = this.reservedAttack
        // ヒットした攻撃がキャンセルできるようになったら、同じ武器の攻撃か必殺技に限り今の攻撃を終わらせて繋ぐ（finally で武器が消える）
        let chained = false
        if (this.attack != null && this.canChainTo(next)) {
          this.attack.return(undefined)
          this.attack = null
          chained = true
        }
        if (this.attack != null) {
          this.attack = step(this.attack)
        }
        // 攻撃していない（このフレームで終わった場合を含む）なら、次の攻撃・ジャンプを出すか、ダッシュを続けるか、移動する
        if (this.attack == null) {
          // 攻撃が終わったら滑りも止める
          this.slideSpeed = 0
          if (next != null) {
            // ダッシュ中に出した攻撃は、ダッシュを打ち切ってその時点の速度で滑り出す
            if (this.dashFrame > 0) {
              this.slideSpeed = dashSpeedAt(this.dashFrame)
              this.dashFrame = 0
            }
            this.reservedAttack = null
            this.attackWeapon = next
            this.chainCount = chained ? this.chainCount + 1 : 0
            this.attack = step(this.startAttack(next, this.chainCount))
          } else if (this.readJump()) {
            // ジャンプは攻撃していないときだけ出せる。押したフレームから浮いて移動する。ダッシュ中ならダッシュの続きを慣性として乗せる
            this.jumpHit = false
            this.jump = step(this.leap())
            this.moveInAir()
          } else if (this.dashFrame > 0) {
            // ダッシュ中は方向キーを無視して、押した時点の向きへ走り続ける
            this.runDash()
          } else if (this.readDash()) {
            // ダッシュは攻撃していないときだけ出せる。押した時点の方向キー（押していなければ今の向き）へ、押したフレームから走る
            this.dir8State.direction = this.readDirection() ?? this.dir8State.direction
            this.dashDirection = this.dir8State.direction
            this.dashFrame = 1
            this.runDash()
          } else {
            this.move()
          }
        } else if (!this.hasAttackHit && --this.reservedFrames < 0) {
          // ヒットしないまま受付時間が過ぎた先行入力は捨てる（当たり判定はこの後なので、このフレームのヒットにも間に合う）
          this.reservedAttack = null
        }
        // ダッシュの慣性が残っていれば、攻撃中も滑りながら減速する（連撃に繋いでも続く）
        if (this.attack != null && this.slideSpeed > 0 && getStage().hitStopFrame === 0) {
          const [moveX, moveY] = calcMoveXY(this.dir8State.direction, this.slideSpeed)
          this.actor.move(moveX, moveY)
          this.slideSpeed = this.slideSpeed * SLIDE_DECAY < SLIDE_MIN_SPEED ? 0 : this.slideSpeed * SLIDE_DECAY
        }
        yield
      }
    } finally {
      this.attack?.return(undefined)
      this.jump?.return(undefined)
    }
  }
}
