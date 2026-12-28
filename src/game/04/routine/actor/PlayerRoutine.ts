import * as PIXI from "pixi.js"
import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_RIGHT, KEY_CODE_A, KEY_CODE_B, KEY_CODE_X, KEY_CODE_Y, KEY_CODE_SPECIAL, KEY_CODE_UP, getStage } from "../../stage/Stage"
import { Actor } from "../../actor/Actor"
import { RoutineBase } from "../RoutineBase"
import { calcMoveXY, Dir8State } from "../../Util"
import { LongSwordRoutine, SWORD_RUSH_FRAMES, SWORD_SWING_FRAMES } from "../attack/LongSwordRoutine"
import { KnifeRoutine, throwKnife } from "../attack/KnifeRoutine"
import { LongSwordSpecialAppearance, WeaponAppearance } from "../../appearance/WeaponAppearance"
import { spawnHitMarkAt, wait } from "../Util"
import { step } from "../../Util"
import { DamagedRoutine } from "../interrupt/DamagedRoutine"
import { FallRoutine } from "../interrupt/FallRoutine"
import { PitFallRoutine } from "../interrupt/PitFallRoutine"
import { WeaponRecoilRoutine } from "../interrupt/WeaponRecoilRoutine"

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
const KNIFE_STEP_IN_SPEED = 2
const STEP_IN_FRAMES = 4
// ナイフを突く姿勢を取るフレーム数。7〜9 フレーム目に判定があり、10 フレーム目から次の攻撃に繋げる
const KNIFE_STAB_FRAMES = 8
// 突きの後の硬直（フレーム）。2 撃目を出し切った後は、次の初撃がのけぞり中に繋がらない長さにする
const KNIFE_RECOVERY_FRAMES = 9
const KNIFE_SECOND_RECOVERY_FRAMES = 14
// 投げナイフの間隔（フレーム）と、進行方向の左右にずらす距離（ピクセル）
const KNIFE_THROW_INTERVAL = 6
const KNIFE_THROW_OFFSET = 4
// 1 投ごとの攻撃ポーズと、2 投を終えた後の硬直（フレーム）
const KNIFE_THROW_POSE_FRAMES = 4
const KNIFE_THROW_RECOVERY_FRAMES = 16
// 必殺技の発動フレームを含めて停止するフレーム数
const SPECIAL_CHARGE_FRAMES = 20
// 長剣の必殺技の速度（ピクセル/フレーム）。8 フレームで 20 ピクセル踏み込んで止まり、振り切ったまま 80 ピクセル突進する
const SWORD_STEP_SPEEDS = [8, 4, 2, 2, 1, 1, 1, 1]
const SWORD_RUSH_SPEED = 8
// ジャンプの初速（1 フレームあたりのピクセル数）、重力（1 フレームごとに速度から引くピクセル数）、頂点で高さを保つフレーム数。
// 押したフレームを 1 フレーム目として、1〜12 フレーム目に上昇（最高 約 25 ピクセル）、13〜16 フレーム目に頂点で滞空、
// 17〜26 フレーム目に下降し、27 フレーム目に着地する
const JUMP_SPEED = 4
const JUMP_GRAVITY = 0.35
const JUMP_APEX_HANG_FRAMES = 5
// 穴に落ちて復帰したときに受けるダメージ
const PIT_FALL_DAMAGE = 2

type Weapon = 'longSword' | 'knife'
type Attack = { weapon: Weapon, special: boolean }
// 命中は攻撃ごとに記録する。前の技の投げナイフが遅れて当たっても次の技には引き継がない
type AttackState = Attack & { hit: boolean, cancelable: boolean }

// ダッシュの frame フレーム目（1 始まり）の速度
const dashSpeedAt = (frame: number): number => frame <= DASH_FULL_FRAMES ? DASH_SPEED : DASH_SPEED * DASH_DECAY ** (frame - DASH_FULL_FRAMES)

export class PlayerRoutine extends RoutineBase {
  public readonly updateDuringHitstop = true
  // 進行中の攻撃。null なら攻撃していない
  private attack: Generator | null = null
  private attackState: AttackState | null = null
  // 通常攻撃どうしをキャンセルで繋いだ回数（0 なら 1 撃目）
  private chainCount = 0
  // 押されたがまだ出していない攻撃（先行入力）。
  // ヒット前は RESERVE_FRAMES_BEFORE_HIT フレームで消え、ヒット後は攻撃が終わるまで残る
  private reservedAttack: Attack | null = null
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
    const left = input.isPressing(KEY_CODE_LEFT)
    const right = input.isPressing(KEY_CODE_RIGHT)
    const up = input.isPressing(KEY_CODE_UP)
    const down = input.isPressing(KEY_CODE_DOWN)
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
  // 押された攻撃ボタンに対応する攻撃。押されていなければ null。
  // 攻撃ボタンを押した瞬間に必殺技かどうかを決める。先行入力の間に必殺技ボタンを離しても変わらない
  private readAttack (): Attack | null {
    const input = getStage().input
    if (input.isPressed(KEY_CODE_A)) {
      return { weapon: 'longSword', special: input.isPressing(KEY_CODE_SPECIAL) }
    }
    if (input.isPressed(KEY_CODE_B)) {
      return { weapon: 'knife', special: input.isPressing(KEY_CODE_SPECIAL) }
    }
    return null
  }
  // ジャンプボタンが押されたか
  private readJump (): boolean {
    return getStage().input.isPressed(KEY_CODE_X)
  }
  // ダッシュボタンが押されたか
  private readDash (): boolean {
    return getStage().input.isPressed(KEY_CODE_Y)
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
  // 被弾・落下・武器が壁に弾かれたときの割り込みが終わった後に攻撃の途中から再開しないようにする。
  // 攻撃の finally で武器と攻撃ポーズを片付け、先行入力と移動の慣性も捨てる
  private cancelGroundActions (): void {
    this.attack?.return(undefined)
    this.attack = null
    this.reservedAttack = null
    this.dashFrame = 0
    this.slideSpeed = 0
  }
  // 被弾（DamagedRoutine の割り込み）は攻撃側の onHit で入り、その後にこの onHit が呼ばれる。
  // 割り込み中はこのルーチンが止まり、ジャンプも空中で止まってしまうので、下降に切り替えたジャンプを FallRoutine として割り込みに並べて進める
  onHit (): void {
    if (!this.actor.isInterruptedBy(DamagedRoutine)) {
      return
    }
    this.cancelGroundActions()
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
  onFallIntoPit (): void {
    this.cancelGroundActions()
    this.actor.interrupt(new PitFallRoutine(this.dir8State, { position: this.groundPosition, damage: PIT_FALL_DAMAGE }))
  }
  private *startAttack (attack: Attack): Generator<void, void, unknown> {
    const state = { ...attack, hit: false, cancelable: false }
    this.attackState = state
    try {
      if (state.special) {
        yield* this.specialAttack(state)
      } else {
        const second = this.chainCount === 1
        yield* state.weapon === 'longSword' ? this.swingLongSword(state, second) : this.stabKnife(state, second)
      }
    } finally {
      this.attackState = null
      this.dir8State.attacking = false
    }
  }
  private *specialAttack (state: AttackState): Generator<void, void, unknown> {
    // 発動演出の間は generateUpdate が攻撃を進めない。停止が明けたフレームから技の終了まで無敵
    this.dir8State.specialChargeFrames = SPECIAL_CHARGE_FRAMES
    getStage().hitStop(SPECIAL_CHARGE_FRAMES)
    try {
      yield
    } finally {
      this.dir8State.specialChargeFrames = 0
    }
    const wasInvincible = this.actor.invincible
    this.actor.invincible = true
    try {
      yield* state.weapon === 'longSword' ? this.swingLongSword(state, false) : this.throwKnives(state)
    } finally {
      this.actor.invincible = wasInvincible
    }
  }
  // 通常攻撃からはどの必殺技へも、必殺技からは別の武器の必殺技へだけ繋がる
  private canChainTo (next: Attack | null): boolean {
    const current = this.attackState
    if (!current?.cancelable || !current.hit || next == null) {
      return false
    }
    if (next.special) {
      return !current.special || next.weapon !== current.weapon
    }
    return !current.special && next.weapon === current.weapon && this.chainCount < MAX_CHAIN_COUNT
  }
  // 向いている方向へ踏み込む
  private *stepIn (speed: number, frames = STEP_IN_FRAMES): Generator<void, void, unknown> {
    for (let i = 0; i < frames; i++) {
      const [moveX, moveY] = calcMoveXY(this.dir8State.direction, speed)
      this.actor.move(moveX, moveY)
      yield
    }
  }
  // 手に持って振る武器だけが対象。壁に弾かれたら技の finally で武器を消し、必殺技の無敵も解除する
  private addMeleeWeapon (weapon: Actor): void {
    weapon.position.set(this.actor.x, this.actor.y)
    weapon.onShotHitWall = point => {
      spawnHitMarkAt(point)
      this.cancelGroundActions()
      this.actor.interrupt(new WeaponRecoilRoutine())
    }
    getStage().addActor(weapon, 'playerShot')
  }
  // 2 撃目（mirrored）は踏み込みつつ逆向きに振る。必殺技は振り切ってからもう一度踏み込む
  private *swingLongSword (state: AttackState, mirrored: boolean): Generator<void, void, unknown> {
    const { special } = state
    const appearance = special
      ? new LongSwordSpecialAppearance(this.dir8State)
      : new WeaponAppearance('/arpg-sample/images/game/04/attack/long-sword.json', this.dir8State, mirrored)
    const weapon = new Actor(appearance, new LongSwordRoutine(this.actor, this.dir8State, mirrored, () => {
      state.hit = true
    }, special))
    this.addMeleeWeapon(weapon)
    try {
      if (special) {
        yield* this.rushLongSword(state)
      } else {
        yield* mirrored ? this.stepIn(STEP_IN_SPEED) : wait(STEP_IN_FRAMES)
        this.dir8State.attacking = true
        yield* wait(10)
        state.cancelable = true
      }
      this.dir8State.attacking = false
      yield* wait(mirrored || special ? 16 : 11)
    } finally {
      weapon.kill()
    }
  }
  private *rushLongSword (state: AttackState): Generator<void, void, unknown> {
    // ダッシュから出しても、振り切ったところで確実に止まる
    this.slideSpeed = 0
    this.dir8State.attacking = true
    try {
      yield* this.stepIn(SWORD_RUSH_SPEED, SWORD_RUSH_FRAMES)
    } finally {
      this.dir8State.attacking = false
    }
    yield* wait(4)
    state.cancelable = true
    yield* wait(12)
  }
  private *stabKnife (state: AttackState, second: boolean): Generator<void, void, unknown> {
    const weapon = new Actor(
      new WeaponAppearance('/arpg-sample/images/game/04/attack/knife.json', this.dir8State, second),
      new KnifeRoutine(this.actor, this.dir8State, () => {
        state.hit = true
      })
    )
    this.addMeleeWeapon(weapon)
    try {
      this.dir8State.attacking = true
      if (second) {
        yield* this.stepIn(KNIFE_STEP_IN_SPEED)
      }
      yield* wait(second ? KNIFE_STAB_FRAMES - STEP_IN_FRAMES : KNIFE_STAB_FRAMES)
      this.dir8State.attacking = false
      state.cancelable = true
      yield* wait(second ? KNIFE_SECOND_RECOVERY_FRAMES : KNIFE_RECOVERY_FRAMES)
    } finally {
      weapon.kill()
    }
  }
  // どちらかが命中すれば、2 本とも投げ終わった後の硬直をキャンセルできる。飛んでいる弾は残す
  private *throwKnives (state: AttackState): Generator<void, void, unknown> {
    for (const offset of [-KNIFE_THROW_OFFSET, KNIFE_THROW_OFFSET]) {
      this.dir8State.attacking = true
      throwKnife(this.actor, this.dir8State.direction, offset, () => {
        state.hit = true
      })
      yield* wait(KNIFE_THROW_POSE_FRAMES)
      this.dir8State.attacking = false
      yield* wait(KNIFE_THROW_INTERVAL - KNIFE_THROW_POSE_FRAMES)
    }
    state.cancelable = true
    yield* wait(KNIFE_THROW_RECOVERY_FRAMES)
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
        // キャンセル時は今の技の finally で武器や無敵状態を片付けてから次の技を開始する
        let chained = false
        if (this.attack != null && this.canChainTo(next)) {
          this.attack.return(undefined)
          this.attack = null
          // 先行入力していても、向きはキャンセル成立時の方向キーで決める
          this.dir8State.direction = this.readDirection() ?? this.dir8State.direction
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
            this.chainCount = chained && !next.special ? this.chainCount + 1 : 0
            this.attack = step(this.startAttack(next))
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
        } else if (!this.attackState?.hit && --this.reservedFrames < 0) {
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
