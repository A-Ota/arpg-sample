import * as PIXI from "pixi.js"
import { CHARACTER_HIT_CIRCLES, spritesheet, StageMasterBase } from "./StageMasterBase"
import type { Stage } from "../Stage"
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
// 初回と以降の増援間隔（フレーム）
export const SPAWN_INTERVAL = 60 * 5
// 追跡する敵が増え続けないよう初期配置も含めて上限を設ける
const MAX_ENEMIES = 12

// 入口は四方を巡り、増援の 3 体に 1 体はウィッチにする
const REINFORCEMENTS = ['slime', 'slime', 'witch'] as const

// トレーニング。四方の通路から敵が順に入ってくる
export class StageMasterSurvival extends StageMasterBase {
  private readonly mapUrl = MAP_DIR + 'training.json'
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
    }
    this.spawnEnemy(stage, 'witch', 60, 240)
    this.spawnEnemy(stage, 'student', 280, 220)
    this.spawnEnemy(stage, 'slime', 216, 380)
  }
  protected *generateUpdate (stage: Stage): Generator<void, void, unknown> {
    const { playBounds, mapWidth, mapHeight } = stage.field
    if (!playBounds) throw new Error('Training map requires four play area corners')
    // 各通路はマップの中央。カメラが端にあっても初めの一歩で絵や影が映らない位置に置く
    const entrances = [
      { x: mapWidth / 2, y: playBounds.top - 16 },
      { x: mapWidth / 2, y: playBounds.bottom + 28 },
      { x: playBounds.left - 20, y: mapHeight / 2 },
      { x: playBounds.right + 20, y: mapHeight / 2 }
    ]
    let next = 0
    let wave = 0
    // 最初の update が 1 フレーム目なので、初回だけ生成するフレームを待ち時間から引く
    yield* wait(SPAWN_INTERVAL - 1)
    while (stage.player?.exists && stage.player.status?.hp !== 0) {
      const enemies = stage.actorsMap.get('enemy')
      if (enemies && enemies.length < MAX_ENEMIES) {
        // 出口に先客が残っていたら、重ならずに出られる次の通路を使う
        for (let i = 0; i < entrances.length; i++) {
          const { x, y } = entrances[next]
          next = (next + 1) % entrances.length
          const circles = CHARACTER_HIT_CIRCLES.map(c => ({ x: x + c.x, y: y + c.y, radius: c.radius }))
          if (enemies.some(enemy => circlesOverlap(circles, enemy.worldHitCircles()))) continue
          this.spawnEnemy(stage, REINFORCEMENTS[wave], x, y)
          wave = (wave + 1) % REINFORCEMENTS.length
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
