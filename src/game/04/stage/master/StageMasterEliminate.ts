import * as PIXI from "pixi.js"
import { CHARACTER_HIT_CIRCLES, StageMasterBase } from "./StageMasterBase"
import { STAGES } from "../../scene/Scene"
import type { Stage } from "../Stage"
import { Actor, Z_FLOOR } from "../../actor/Actor"
import { Dir8Appearance, AnimeStepCount, SHADOW_TEXTURE_URL } from "../../appearance/Dir8Appearance"
import { PlayerRoutine } from "../../routine/actor/PlayerRoutine"
import { UroUroRoutine } from "../../routine/actor/UroUroRoutine"
import { SlimeRoutine } from "../../routine/actor/SlimeRoutine"
import { FrameSelectAppearance } from "../../appearance/FrameSelectAppearance"
import { SpikesRoutine } from "../../routine/attack/SpikesRoutine"
import { KNIFE_THROW_URL } from "../../routine/attack/KnifeRoutine"

// Tiled で作ったマップ（JSON）と、そのマップチップ画像
const MAP_DIR = '/arpg-sample/images/game/04/map/'
const MAP_CHIP_URL = MAP_DIR + 'mapchip.png'
const SPIKES_URL = '/arpg-sample/images/game/04/gimik/spikes.json'

// プレイヤーと敵の最大 HP
const PLAYER_HP = 10
const ENEMY_HP = 5

// スプライトシートは各コマのテクスチャもコマ名をキーにして Cache に登録される。
// witch と alre はコマ名（character-{方向}-{コマ}）が同じでキーが衝突するため、JSON の URL を接頭辞にする。
// コード側は sheet.textures（接頭辞なしのコマ名）から引くので影響しない
const spritesheet = (url: string): PIXI.UnresolvedAsset => ({ alias: url, src: url, data: { cachePrefix: `${url}#` } })

// 敵を全滅させるステージ
export class StageMasterEliminate extends StageMasterBase {
  // 旧ステージの URL から開いた場合は森から開始する
  private readonly mapName = (STAGES.find(stage => stage.id === Number(this.stageId)) ?? STAGES[0]).map
  private readonly mapUrl = MAP_DIR + this.mapName + '.json'
  resourceUrls (): (string | PIXI.UnresolvedAsset)[] {
    return [
      spritesheet('/arpg-sample/images/game/04/actor/witch.json'),
      spritesheet('/arpg-sample/images/game/04/actor/alre.json'),
      spritesheet('/arpg-sample/images/game/04/actor/zundamon.json'),
      spritesheet('/arpg-sample/images/game/04/actor/metan.json'),
      spritesheet('/arpg-sample/images/game/04/actor/student.json'),
      spritesheet('/arpg-sample/images/game/04/actor/slime.json'),
      spritesheet('/arpg-sample/images/game/04/attack/long-sword.json'),
      spritesheet('/arpg-sample/images/game/04/attack/long-sword-sp.json'),
      spritesheet('/arpg-sample/images/game/04/attack/knife.json'),
      KNIFE_THROW_URL,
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
    const enemies: [string, number, number, AnimeStepCount?][] = [
      ['/arpg-sample/images/game/04/actor/witch.json', 240, 180],
      ['/arpg-sample/images/game/04/actor/student.json', 260, 120],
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
    {
      const dir8State = { direction: 2 }
      const status = { hp: ENEMY_HP, maxHp: ENEMY_HP }
      const enemy = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/slime.json', dir8State, 2), new SlimeRoutine(dir8State), CHARACTER_HIT_CIRCLES, status)    
      enemy.position.set(280, 140)
      stage.addActor(enemy, 'enemy')
    }
  }
  isClear (stage: Stage): boolean {
    return stage.actorsMap.get('enemy')?.length === 0
  }
}
