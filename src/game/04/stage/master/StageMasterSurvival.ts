import * as PIXI from "pixi.js"
import { CHARACTER_HIT_CIRCLES, StageMasterBase } from "./StageMasterBase"
import type { Stage } from "../Stage"
import { Actor } from "../../actor/Actor"
import { Dir8Appearance, AnimeStepCount, SHADOW_TEXTURE_URL } from "../../appearance/Dir8Appearance"
import { circlesOverlap } from "../../Util"
import { wait } from "../../routine/Util"
import { PlayerRoutine } from "../../routine/actor/PlayerRoutine"
import { UroUroRoutine } from "../../routine/actor/UroUroRoutine"
import { SlimeRoutine } from "../../routine/actor/SlimeRoutine"
import { KNIFE_THROW_URL } from "../../routine/attack/KnifeRoutine"

// Tiled で作ったマップ（JSON）と、そのマップチップ画像
const MAP_DIR = '/arpg-sample/images/game/04/map/training/'
const MAP_CHIP_URL = MAP_DIR + 'mapchip.png'
const SLIME_URL = '/arpg-sample/images/game/04/actor/slime.json'
const SPIKES_URL = '/arpg-sample/images/game/04/gimik/spikes.json'

// プレイヤーと敵の最大 HP
const PLAYER_HP = 10
const ENEMY_HP = 5
// 初回と以降の増援間隔（フレーム）
export const SPAWN_INTERVAL = 60 * 5
// 追跡する敵が増え続けないよう初期配置も含めて上限を設ける
const MAX_ENEMIES = 12

// スプライトシートは各コマのテクスチャもコマ名をキーにして Cache に登録される。
// witch と alre はコマ名（character-{方向}-{コマ}）が同じでキーが衝突するため、JSON の URL を接頭辞にする。
// コード側は sheet.textures（接頭辞なしのコマ名）から引くので影響しない
const spritesheet = (url: string): PIXI.UnresolvedAsset => ({ alias: url, src: url, data: { cachePrefix: `${url}#` } })

// トレーニング。四方の通路からスライムが順に入ってくる
export class StageMasterSurvival extends StageMasterBase {
  private readonly mapUrl = MAP_DIR + 'training.json'
  resourceUrls (): (string | PIXI.UnresolvedAsset)[] {
    return [
      spritesheet('/arpg-sample/images/game/04/actor/witch.json'),
      spritesheet('/arpg-sample/images/game/04/actor/alre.json'),
      spritesheet('/arpg-sample/images/game/04/actor/zundamon.json'),
      spritesheet('/arpg-sample/images/game/04/actor/metan.json'),
      spritesheet('/arpg-sample/images/game/04/actor/student.json'),
      spritesheet(SLIME_URL),
      spritesheet('/arpg-sample/images/game/04/attack/long-sword.json'),
      spritesheet('/arpg-sample/images/game/04/attack/long-sword-sp.json'),
      spritesheet('/arpg-sample/images/game/04/attack/knife.json'),
      KNIFE_THROW_URL,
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
    const enemies: [string, number, number, AnimeStepCount?][] = [
      ['/arpg-sample/images/game/04/actor/witch.json', 60, 240],
      ['/arpg-sample/images/game/04/actor/student.json', 280, 220],
      // ['/arpg-sample/images/game/04/actor/slime.json', 280, 140, 2],
      // ['/arpg-sample/images/game/04/actor/zundamon.json', 140, 140],
      // ['/arpg-sample/images/game/04/actor/metan.json', 120, 170]
    ]
    enemies.forEach(([url, x, y, animeStepCount]) => {
      const dir8State = { direction: 2 }
      const status = { hp: ENEMY_HP, maxHp: ENEMY_HP }
      const enemy = new Actor(new Dir8Appearance(url, dir8State, animeStepCount),new UroUroRoutine(dir8State), CHARACTER_HIT_CIRCLES, status)
      enemy.position.set(x, y)
      stage.addActor(enemy, 'enemy')
    })
    this.spawnSlime(stage, 216, 380)
  }
  private spawnSlime (stage: Stage, x: number, y: number): void {
    const dir8State = { direction: 2 }
    const status = { hp: ENEMY_HP, maxHp: ENEMY_HP }
    const slime = new Actor(new Dir8Appearance(SLIME_URL, dir8State, 2), new SlimeRoutine(dir8State), CHARACTER_HIT_CIRCLES, status)
    slime.position.set(x, y)
    stage.addActor(slime, 'enemy')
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
          this.spawnSlime(stage, x, y)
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
