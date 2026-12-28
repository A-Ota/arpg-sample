import type { PointData } from "pixi.js"
import { RoutineBase } from "../RoutineBase"
import { Dir8State } from "../../Util"
import { PitFallRoutine } from "../interrupt/PitFallRoutine"
import { Actor } from "../../actor/Actor"
import { EmptyAppearance } from "../../appearance/EmptyAppearance"
import { getStage } from "../../stage/Stage"
import { ChasePath } from "../../stage/ChasePath"
import { BodyAttackRoutine } from "../attack/BodyAttackRoutine"

const WALK_SPEED = 0.6 // ピクセル/フレーム
const REPATH_FRAMES = 10 // 迂回中に経路を見直す間隔（フレーム）
// 右から時計回りに 45 度ずつ、テンキーの向きに対応させる
const DIRECTIONS = [6, 3, 2, 1, 4, 7, 8, 9]

export class SlimeRoutine extends RoutineBase {
  constructor (private dir8State: Dir8State) {
    super()
  }

  // 穴に落ちたら縮んで消える
  onFallIntoPit (): void {
    this.actor.interrupt(new PitFallRoutine(this.dir8State))
  }

  // 経路の角で行き過ぎないように、残り距離が 1 歩に満たなければそこまで進む
  private moveToward (target: PointData): boolean {
    const dx = target.x - this.actor.x
    const dy = target.y - this.actor.y
    const distance = Math.hypot(dx, dy)
    if (distance === 0) return false
    const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
    this.dir8State.direction = DIRECTIONS[(sector + 8) % 8]
    const rate = Math.min(1, WALK_SPEED / distance)
    const blocked = this.actor.move(dx * rate, dy * rate)
    return !blocked && distance > WALK_SPEED
  }

  protected *generateUpdate (): Generator<void, void, unknown> {
    // 当たるだけでダメージを受けるように、生まれた瞬間に体当たりの攻撃判定を纏う。スライムが消えたら（finally）一緒に消す
    const bodyAttack = new Actor(new EmptyAppearance(), new BodyAttackRoutine(this.actor))
    bodyAttack.position.set(this.actor.x, this.actor.y)
    const stage = getStage()
    stage.addActor(bodyAttack, 'enemyShot')
    try {
      const path = new ChasePath(stage.field, this.actor.hitSize)
      let target: PointData | null = null
      let remaining = 0
      while (true) {
        const player = stage.player
        if (!player?.exists) {
          remaining = 0
          yield
          continue
        }
        // 見通せるときは毎フレーム追尾し、迂回中も曲がり角に着いたらすぐに次の進路を選ぶ
        if (remaining === 0) {
          const enemies = stage.actorsMap.get('enemy') ?? []
          target = path.waypoint(this.actor, player, enemies)
          remaining = target === player ? 1 : REPATH_FRAMES
          // 先着した敵がプレイヤーを囲んでも、後続は地形に沿って近づく。敵との接触は move で止まる
          if (!target && enemies.length > 1) target = path.waypoint(this.actor, player, [])
        }
        remaining--
        if (target && !this.moveToward(target)) remaining = 0
        const { x, y } = this.actor
        yield
        // ノックバックで経路を外れたときは、復帰した位置から引き直す
        if (this.actor.x !== x || this.actor.y !== y) remaining = 0
      }
    } finally {
      bodyAttack.kill()
    }
  }
}
