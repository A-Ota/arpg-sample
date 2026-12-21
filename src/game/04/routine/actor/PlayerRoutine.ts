import * as PIXI from "pixi.js"
import { KEY_CODE_LEFT, KEY_CODE_DOWN, KEY_CODE_DASH, KEY_CODE_RIGHT, KEY_CODE_A, KEY_CODE_B, KEY_CODE_X, KEY_CODE_UP, GAME_PAD_DOWN, GAME_PAD_LEFT, GAME_PAD_RIGHT, GAME_PAD_A, GAME_PAD_B, GAME_PAD_X, GAME_PAD_UP, getStage } from "../../stage/Stage"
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

// 通常の移動速度と、Shift を押している間のダッシュ速度（1 フレームあたりのピクセル数）
const WALK_SPEED = 1.5
const DASH_SPEED = WALK_SPEED * 3

// ヒットの何フレーム前までに押された攻撃を連撃として受け付けるか
const RESERVE_FRAMES_BEFORE_HIT = 4
// キャンセルで繋げられる回数（1 なら 2 連撃まで）
const MAX_CHAIN_COUNT = 1
// 2 撃目の踏み込みの速度（1 フレームあたりのピクセル数）とフレーム数
const STEP_IN_SPEED = 5
const STEP_IN_FRAMES = 4
// ジャンプの初速（1 フレームあたりのピクセル数）、重力（1 フレームごとに速度から引くピクセル数）、頂点で高さを保つフレーム数。
// 押したフレームを 1 フレーム目として、1〜12 フレーム目に上昇（最高 約 25 ピクセル）、13〜16 フレーム目に頂点で滞空、
// 17〜26 フレーム目に下降し、27 フレーム目に着地する
const JUMP_SPEED = 4
const JUMP_GRAVITY = 0.35
const JUMP_APEX_HANG_FRAMES = 5
// 穴に落ちて復帰したときに受けるダメージ
const PIT_FALL_DAMAGE = 2

// 攻撃に使う武器
type Weapon = 'longSword' | 'knife'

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
  // 押された攻撃ボタンに対応する武器。押されていなければ null
  private readAttack (): Weapon | null {
    const input = getStage().input
    if (input.isPressed(KEY_CODE_A) || input.isPressedGamepad(GAME_PAD_A)) {
      return 'longSword'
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
  // 割り込み中はこのルーチンが止まり、ジャンプも空中で止まってしまうので、下降に切り替えたジャンプを FallRoutine として割り込みに並べて進める
  onHit (): void {
    if (this.jump == null || !this.actor.isInterruptedBy(DamagedRoutine)) {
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
  // 攻撃中なら取りやめ（武器は finally で消える）、先行入力も捨ててから落ちる。復帰後は何もしていない状態から再開する
  onFallIntoPit (): void {
    this.attack?.return(undefined)
    this.attack = null
    this.reservedAttack = null
    this.actor.interrupt(new PitFallRoutine(this.dir8State, { position: this.groundPosition, damage: PIT_FALL_DAMAGE }))
  }
  // 攻撃 1 回分のジェネレーターを返す
  private startAttack (weapon: Weapon, chainCount: number): Generator<void, void, unknown> {
    switch (weapon) {
      case 'longSword':
        return this.swingLongSword(chainCount)
      case 'knife':
        return this.stabKnife()
    }
  }
  // 向いている方向へ踏み込む
  private *stepIn (): Generator<void, void, unknown> {
    for (let i = 0; i < STEP_IN_FRAMES; i++) {
      const [moveX, moveY] = calcMoveXY(this.dir8State.direction, STEP_IN_SPEED)
      this.actor.move(moveX, moveY)
      yield
    }
  }
  // 武器の Actor を出す。キャンセルされても finally で消す。
  // 2 撃目は踏み込みつつ逆向きに振る
  private *swingLongSword (chainCount: number): Generator<void, void, unknown> {
    const mirrored = chainCount === 1
    const weapon = new Actor(new WeaponAppearance('/arpg-sample/images/game/04/attack/long-sword.json', this.dir8State, mirrored), new LongSwordRoutine(this.actor, this.dir8State, mirrored, () => {
      this.hasAttackHit = true
    }))
    weapon.position.set(this.actor.x, this.actor.y)
    getStage().addActor(weapon, 'playerShot')
    try {
      yield* mirrored ? this.stepIn() : wait(STEP_IN_FRAMES)
      this.dir8State.attacking = true
      yield* wait(10)
      this.dir8State.attacking = false
      this.attackCancelable = true
      yield* wait(chainCount === 1 ? 16 : 11)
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
        // ジャンプ中は移動だけ。着地したフレームまではジャンプ状態として扱う
        if (this.jump != null) {
          this.jump = step(this.jump)
          this.move()
          yield
          continue
        }
        const next = this.reservedAttack
        // ヒットした攻撃がキャンセルできるようになったら、同じ武器の攻撃に限り今の攻撃を終わらせて繋ぐ（finally で武器が消える）
        let chained = false
        if (this.attack != null && this.attackCancelable && this.hasAttackHit && next === this.attackWeapon && this.chainCount < MAX_CHAIN_COUNT) {
          this.attack.return(undefined)
          this.attack = null
          chained = true
        }
        if (this.attack != null) {
          this.attack = step(this.attack)
        }
        // 攻撃していない（このフレームで終わった場合を含む）なら、次の攻撃を出すか移動する
        if (this.attack == null) {
          if (next != null) {
            this.reservedAttack = null
            this.attackWeapon = next
            this.chainCount = chained ? this.chainCount + 1 : 0
            this.attack = step(this.startAttack(next, this.chainCount))
          } else {
            // ジャンプは攻撃していないときだけ出せる。押したフレームから浮き、移動もする
            if (this.readJump()) {
              this.jumpHit = false
              this.jump = step(this.leap())
            }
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
      this.jump?.return(undefined)
    }
  }
}
