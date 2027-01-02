import * as PIXI from "pixi.js"
import { Actor } from "../../actor/Actor"
import { Dir8Appearance, SHADOW_TEXTURE_URL } from "../../appearance/Dir8Appearance"
import { RodAppearance } from "../../appearance/WeaponAppearance"
import { BatRoutine } from "../../routine/actor/BatRoutine"
import { SlimeRoutine } from "../../routine/actor/SlimeRoutine"
import { UroUroRoutine } from "../../routine/actor/UroUroRoutine"
import { WitchRoutine } from "../../routine/actor/WitchRoutine"
import { FIREBALL, FIREWALL } from "../../routine/attack/FireballRoutine"
import { step } from "../../Util"
import type { Stage } from "../Stage"

const ACTOR_DIR = '/arpg-sample/images/game/04/actor/'
const MAP_DIR = '/arpg-sample/images/game/04/map/'
const MAP_CHIP_URL = MAP_DIR + 'mapchip.png'
export const SPIKES_URL = '/arpg-sample/images/game/04/gimik/spikes.json'
const ENEMY_HP = 5
const enemies = {
  witch: { animation: 'walk', routine: WitchRoutine },
  student: { animation: 'walk', routine: UroUroRoutine },
  slime: { animation: 'hop', routine: SlimeRoutine },
  bat: { animation: 'flap', routine: BatRoutine }
} as const
export type EnemyType = keyof typeof enemies
export type EnemySpec =
  | { enemy: 'witch'; level: 1 | 2 | 3 }
  | { enemy: Exclude<EnemyType, 'witch'>; level?: never }

// witch と alre などで同名のコマが Cache に登録されるため、シートごとに接頭辞を付ける
export const spritesheet = (url: string): PIXI.UnresolvedAsset => ({ alias: url, src: url, data: { cachePrefix: `${url}#` } })

// キャラ同士の当たり判定に使う円（Actor の中心に半径 12）
export const CHARACTER_HIT_CIRCLES = [{ x: 0, y: 0, radius: 12 }]

// ステージごとのマップ・キャラ配置・ルールを決める。ルール（敵全滅、ゴール到達など）ごとに派生クラスを作る
export abstract class StageMasterBase {
  protected abstract readonly mapName: string
  private updater: Generator | null = null

  constructor (public stageId: string) {
  }
  get mapUrl (): string {
    return MAP_DIR + this.mapName + '.json'
  }
  // ステージ開始前に PIXI.Assets.load() で読み込むもの
  resourceUrls (): (string | PIXI.UnresolvedAsset)[] {
    return [
      ...this.enemyResources(),
      spritesheet(ACTOR_DIR + 'alre.json'),
      spritesheet(ACTOR_DIR + 'zundamon.json'),
      spritesheet(ACTOR_DIR + 'metan.json'),
      spritesheet('/arpg-sample/images/game/04/effect/hit_mark.json'),
      spritesheet(SPIKES_URL),
      MAP_CHIP_URL,
      MAP_DIR + 'mapchip.json',
      SHADOW_TEXTURE_URL
    ]
  }
  // プレイヤーの装備にかかわらず、ウィッチの杖・火球・火柱も読み込む
  protected enemyResources (): PIXI.UnresolvedAsset[] {
    return [...Object.keys(enemies).map(name => ACTOR_DIR + name + '.json'), RodAppearance.URL, FIREBALL.url, FIREWALL.url].map(spritesheet)
  }
  protected spawnEnemy (stage: Stage, spec: EnemySpec & PIXI.PointData): void {
    const { enemy: name, level, x, y } = spec
    const { animation, routine: Routine } = enemies[name]
    const state = { direction: 2 }
    const appearance = new Dir8Appearance(ACTOR_DIR + name + '.json', state, animation)
    const enemy = new Actor(appearance, new Routine(state), CHARACTER_HIT_CIRCLES, { hp: ENEMY_HP, maxHp: ENEMY_HP, enemy: name, level })
    enemy.position.set(x, y)
    stage.addActor(enemy, 'enemy')
  }
  // タイルマップを読み込んだ後に、ステージごとのキャラや仕掛けを配置する
  protected abstract setupField (stage: Stage): void
  // 増援など、時間経過で動く仕掛けがあるステージだけ実装する
  protected generateUpdate? (stage: Stage): Generator<void, void, unknown>
  // クリア状態チェック
  abstract isClear (stage: Stage): boolean

  start (stage: Stage): void {
    stage.field.loadTiledMap(this.mapUrl, MAP_CHIP_URL)
    this.setupField(stage)
    this.updater = this.generateUpdate?.(stage) ?? null
  }
  update (): void {
    this.updater = step(this.updater)
  }
  finalize (): void {
    this.updater?.return(undefined)
    this.updater = null
  }
}
