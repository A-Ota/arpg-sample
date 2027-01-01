import * as PIXI from "pixi.js"
import { CHARACTER_HIT_CIRCLES, spritesheet, StageMasterBase } from "./StageMasterBase"
import { STAGES } from "../../scene/Scene"
import type { Stage } from "../Stage"
import { Actor, Z_FLOOR } from "../../actor/Actor"
import { Dir8Appearance, SHADOW_TEXTURE_URL } from "../../appearance/Dir8Appearance"
import { PlayerRoutine } from "../../routine/actor/PlayerRoutine"
import { FrameSelectAppearance } from "../../appearance/FrameSelectAppearance"
import { SpikesRoutine } from "../../routine/attack/SpikesRoutine"

// Tiled で作ったマップ（JSON）と、そのマップチップ画像
const MAP_DIR = '/arpg-sample/images/game/04/map/'
const MAP_CHIP_URL = MAP_DIR + 'mapchip.png'
const SPIKES_URL = '/arpg-sample/images/game/04/gimik/spikes.json'

// プレイヤーの最大 HP
const PLAYER_HP = 10

// 敵を全滅させるステージ
export class StageMasterEliminate extends StageMasterBase {
  // 旧ステージの URL から開いた場合は森から開始する
  private readonly mapName = (STAGES.find(stage => stage.id === Number(this.stageId)) ?? STAGES[0]).map
  private readonly mapUrl = MAP_DIR + this.mapName + '.json'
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
      MAP_DIR + 'objects.json',
      SHADOW_TEXTURE_URL
    ]
  }
  setupField (stage: Stage): void {
    stage.field.loadTiledMap(this.mapUrl, MAP_CHIP_URL)
    // 床のトゲ。マップのタイル（16px）2×2 に合わせて置き、右へいくほど 20 フレームずつ遅れて出る
    const sewers = this.mapName === 'sewers'
    const spikeY = sewers ? 112 : 144
    const spikes: [number, number, number][] = [
      [304, spikeY, 90],
      [336, spikeY, 110],
      [368, spikeY, 130]
    ]
    spikes.forEach(([x, y, startFrames]) => {
      const frameState = { frame: 'spikes-down' }
      const spike = new Actor(new FrameSelectAppearance(SPIKES_URL, frameState), new SpikesRoutine(frameState, startFrames))
      spike.position.set(x, y)
      spike.zOffset = Z_FLOOR
      stage.addActor(spike, 'enemyShot')
    })
    {
      const dir8State = { direction: 2 }
      const status = { hp: PLAYER_HP, maxHp: PLAYER_HP }
      const player = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/alre.json', dir8State), new PlayerRoutine(dir8State), CHARACTER_HIT_CIRCLES, status)
      if (sewers) player.position.set(144, 144)
      else player.position.set(290, 200)
      stage.addActor(player, 'player')
    }
    // 下水道では開幕に少し歩いて間合いを取り、左右の火柱も通る通路から撃つ
    if (sewers) this.spawnEnemy(stage, { enemy: 'witch', level: 2, x: 304, y: 144 })
    else this.spawnEnemy(stage, { enemy: 'witch', level: 1, x: 240, y: 180 })
    this.spawnEnemy(stage, { enemy: 'student', x: 260, y: 120 })
    if (sewers) this.spawnEnemy(stage, { enemy: 'slime', x: 288, y: 104 })
    else this.spawnEnemy(stage, { enemy: 'slime', x: 280, y: 140 })
    // 水面を横切ってプレイヤーに近づく位置から飛ばす
    if (sewers) this.spawnEnemy(stage, { enemy: 'bat', x: 256, y: 88 })
    else this.spawnEnemy(stage, { enemy: 'bat', x: 296, y: 320 })
  }
  isClear (stage: Stage): boolean {
    return stage.actorsMap.get('enemy')?.length === 0
  }
}
