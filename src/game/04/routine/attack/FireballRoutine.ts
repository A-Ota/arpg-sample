import type { PointData } from 'pixi.js'
import { Actor, Z_FRONT } from '../../actor/Actor'
import { SpriteSheetAppearance } from '../../appearance/SpriteSheetAppearance'
import { getStage } from '../../stage/Stage'
import { DamagedRoutine } from '../interrupt/DamagedRoutine'
import { KnockBackRoutine } from '../interrupt/KnockBackRoutine'
import { RoutineBase } from '../RoutineBase'
import { moveShot, spawnHitMark } from '../Util'

// 杖先までの距離と火柱の間隔（ピクセル）、同じ敵への再命中までの時間（フレーム）
const RELEASE_OFFSET = 10
const WALL_SPACING = 26
const WALL_HIT_INTERVAL = 30

// 半径（ピクセル）、平均速度（ピクセル/フレーム）、飛行・停止時間（フレーム）、弾ごとの命中上限
export const FIREBALL = {
  url: '/arpg-sample/images/game/04/attack/fireball.json',
  anchorY: 11 / 32, radius: 8, speed: 4, flight: 40, hold: 0, damage: 2,
  decelerate: false, maxHits: 1
}
export const FIREWALL = {
  url: '/arpg-sample/images/game/04/attack/firewall.json',
  anchorY: 48 / 64, radius: 12, speed: 4, flight: 12, hold: 120, damage: 1,
  decelerate: true, maxHits: 2
}
// ウィッチは離れて撃つので、火柱も通常弾と同じく杖先から 128px 先まで飛ばす
const WITCH_FLIGHT = { speed: FIREBALL.speed * 2 / 3, flight: 48 }
const WITCH_FIREBALL = { ...FIREBALL, ...WITCH_FLIGHT }
const WITCH_FIREWALL = { ...FIREWALL, ...WITCH_FLIGHT }

type FireCast =
  | { group: 'playerShot', origin: PointData, wall: boolean, onHit: () => void }
  | { group: 'enemyShot', origin: PointData, wall: boolean }

export function shootFire (caster: Actor, [dx, dy]: [number, number], cast: FireCast): void {
  const { wall } = cast
  const spec = cast.group === 'enemyShot'
    ? (wall ? WITCH_FIREWALL : WITCH_FIREBALL)
    : (wall ? FIREWALL : FIREBALL)
  // 隣り合う火柱に同時に触れても、同じ敵への命中間隔は 3 本で共有する
  const nextHit = wall ? new WeakMap<Actor, number>() : undefined
  for (const offset of wall ? [-WALL_SPACING, 0, WALL_SPACING] : [0]) {
    // 火球は炎の芯を中心に回転。火柱はどの方向へ飛ばしても地面から上に立てる
    const appearance = new SpriteSheetAppearance(spec.url, 2, { anchorY: spec.anchorY })
    const routine = new FireballRoutine(cast, spec, dx * spec.speed, dy * spec.speed, nextHit)
    const shot = new Actor(appearance, routine, [{ x: 0, y: 0, radius: spec.radius }])
    shot.position.set(caster.x, caster.y)
    if (!wall) shot.rotation = Math.atan2(dx, -dy)
    shot.zOffset = Z_FRONT
    shot.hitSize = spec.radius * 2
    shot.passThroughActors = true
    getStage().addActor(shot, cast.group)
    // 杖先や左右の火柱を壁の向こうに出さないよう、初期位置までの移動にも壁判定を通す
    if (!moveShot(shot, dx * RELEASE_OFFSET, dy * RELEASE_OFFSET) ||
        (offset !== 0 && !moveShot(shot, -dy * offset, dx * offset))) {
      shot.kill()
    }
  }
}

class FireballRoutine extends RoutineBase {
  private frame = 0
  private hits = 0

  constructor (private cast: FireCast, private spec: typeof FIREBALL, private dx: number, private dy: number,
    private nextHit?: WeakMap<Actor, number>) {
    super()
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    const { flight, hold, decelerate } = this.spec
    for (; this.frame < flight + hold; this.frame++) {
      if (this.frame < flight) {
        // 速度を 2 倍から 0 まで等減速。各フレームの中点の速度を使い、等速時と同じ距離で止める
        const rate = decelerate ? 2 * (1 - (this.frame + 0.5) / flight) : 1
        if (!moveShot(this.actor, this.dx * rate, this.dy * rate)) break
      }
      // 残り10Fでフェードアウト
      if (flight + hold - this.frame <= 10) {
        this.actor.alpha = (flight + hold - this.frame) / 10
      }
      yield
    }
    this.actor.kill()
  }

  onHit (other: Actor): void {
    if (this.nextHit) {
      if (this.frame < (this.nextHit.get(other) ?? 0)) return
      this.nextHit.set(other, this.frame + WALL_HIT_INTERVAL)
    }
    spawnHitMark(this.actor, other)
    if (this.cast.group === 'playerShot') {
      this.cast.onHit()
      getStage().comboSystem.recordHit(other)
    }
    other.interrupt(new DamagedRoutine(this.spec.damage))
    other.interrupt(new KnockBackRoutine(this.actor, 'normal', this.cast.origin))
    getStage().hitStop(6)
    // 再命中待ちで除外された接触は数えず、上限に達した柱だけ消す
    if (++this.hits >= this.spec.maxHits) this.actor.kill()
  }
}
