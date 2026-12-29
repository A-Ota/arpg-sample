import * as PIXI from "pixi.js"
import { CHARACTER_HIT_CIRCLES, spritesheet, StageMasterBase } from "./StageMasterBase"
import type { Stage } from "../Stage"
import type { TrainingMap } from "./TrainingMaps"
import { Actor } from "../../actor/Actor"
import { Dir8Appearance, SHADOW_TEXTURE_URL } from "../../appearance/Dir8Appearance"
import { circlesOverlap } from "../../Util"
import { wait } from "../../routine/Util"
import { PlayerRoutine } from "../../routine/actor/PlayerRoutine"

// Tiled で作ったマップ（JSON）と、そのマップチップ画像
const MAP_DIR = '/arpg-sample/images/game/04/map/training/'
const MAP_CHIP_URL = MAP_DIR + 'mapchip.png'
const SPIKES_URL = '/arpg-sample/images/game/04/gimik/spikes.json'

// プレイヤーの最大 HP
const PLAYER_HP = 10
// 増援間隔（フレーム）
export const SPAWN_INTERVAL = 60 * 5
// 追跡する敵が増え続けないよう初期配置も含めて上限を設ける
const MAX_ENEMIES = 12

// トレーニング。各マップの通路から敵が順に入ってくる
export class StageMasterSurvival extends StageMasterBase {
  private readonly mapUrl: string

  constructor (private readonly training: TrainingMap) {
    super(String(training.id))
    this.mapUrl = MAP_DIR + 'training-' + training.no + '.json'
  }
  resourceUrls (): (string | PIXI.UnresolvedAsset)[] {
    return [
      ...this.enemyResources(),
      spritesheet('/arpg-sample/images/game/04/actor/alre.json'),
      spritesheet('/arpg-sample/images/game/04/actor/zundamon.json'),
      spritesheet('/arpg-sample/images/game/04/actor/metan.json'),
      spritesheet('/arpg-sample/images/game/04/effect/hit_mark.json'),
      spritesheet(SPIKES_URL),
      this.mapUrl,
      MAP_CHIP_URL,
      MAP_DIR + 'mapchip.json',
      SHADOW_TEXTURE_URL
    ]
  }
  setupField (stage: Stage): void {
    stage.field.loadTiledMap(this.mapUrl, MAP_CHIP_URL)
    {
      const dir8State = { direction: 2 }
      const status = { hp: PLAYER_HP, maxHp: PLAYER_HP }
      const player = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/alre.json', dir8State), new PlayerRoutine(dir8State), CHARACTER_HIT_CIRCLES, status)
      player.position.set(248, 228)
      stage.addActor(player, 'player')
      // 初期配置の敵がいないマップでは、左右の赤線が両方見える位置から始める
      if (!this.training.initial.length) stage.field.follow(player, true)
    }
    for (const { enemy, x, y } of this.training.initial) {
      this.spawnEnemy(stage, enemy, x, y)
    }
  }
  protected *generateUpdate (stage: Stage): Generator<void, void, unknown> {
    const { playBounds } = stage.field
    if (!playBounds) throw new Error('Training map requires four play area corners')
    const { initial, reinforcements } = this.training
    // 16px タイルの中心線上で、カメラが端にあっても絵や影が映らない位置から入る
    const entrances = this.training.entrances.map(({ side, tile }) => {
      const center = (tile + 0.5) * 16
      switch (side) {
        case 'top': return { x: center, y: playBounds.top - 16 }
        case 'bottom': return { x: center, y: playBounds.bottom + 28 }
        case 'left': return { x: playBounds.left - 20, y: center }
        case 'right': return { x: playBounds.right + 20, y: center }
      }
    })
    let next = 0
    let wave = 0
    // 初期配置のないマップは 1 フレーム目から、あるマップは 1 周期待ってから入場
    if (initial.length) yield* wait(SPAWN_INTERVAL - 1)
    while (stage.player?.exists && stage.player.status?.hp !== 0) {
      const enemies = stage.actorsMap.get('enemy')
      if (enemies && enemies.length < MAX_ENEMIES) {
        // 出口に先客が残っていたら、重ならずに出られる次の通路を使う
        for (let i = 0; i < entrances.length; i++) {
          const { x, y } = entrances[next]
          next = (next + 1) % entrances.length
          const circles = CHARACTER_HIT_CIRCLES.map(c => ({ x: x + c.x, y: y + c.y, radius: c.radius }))
          if (enemies.some(enemy => circlesOverlap(circles, enemy.worldHitCircles()))) continue
          this.spawnEnemy(stage, reinforcements[wave], x, y)
          wave = (wave + 1) % reinforcements.length
          break
        }
      }
      yield* wait(SPAWN_INTERVAL)
    }
  }
  // 増援を待っている間に敵が全滅してもトレーニングを続ける
  isClear (): boolean {
    return false
  }
}
