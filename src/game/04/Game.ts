import * as PIXI from "pixi.js"
import { Actor } from "./actor/Actor"
import { Field, MAP_TEXTURE_URL } from "./field/Field"
import { circlesOverlap } from "./Util"
import { InputManager } from "./useInputManager"

type ActorGroup = 'player' | 'playerShot' | 'enemy' | 'enemyShot' | 'effect'

export const KEY_CODE_LEFT = 37
export const KEY_CODE_UP = 38
export const KEY_CODE_RIGHT = 39
export const KEY_CODE_DOWN = 40
export const KEY_CODE_L_SHOT = 90
export const KEY_CODE_R_SHOT = 88
export const KEY_CODE_DASH = 16 // Shift
export const KEY_CODE_DEBUG = 112 // F1
export const KEY_CODE_SLOW = 113 // F2
export const GAME_PAD_L_SHOT = 0
export const GAME_PAD_R_SHOT = 1
export const GAME_PAD_UP = 12
export const GAME_PAD_RIGHT = 15
export const GAME_PAD_DOWN = 13
export const GAME_PAD_LEFT = 14

// スプライトシートは各コマのテクスチャもコマ名をキーにして Cache に登録される。
// witch と alre はコマ名（character-{方向}-{コマ}）が同じでキーが衝突するため、JSON の URL を接頭辞にする。
// コード側は sheet.textures（接頭辞なしのコマ名）から引くので影響しない
const spritesheet = (url: string): PIXI.UnresolvedAsset => ({ alias: url, src: url, data: { cachePrefix: `${url}#` } })

// ゲーム内で PIXI.Sprite.from(url) に渡す画像。
// v8 の Sprite.from(文字列) は Assets のキャッシュを引くだけなので、ゲーム開始前に PIXI.Assets.load() で読み込んでおく
export const RESOURCE_URLS: (string | PIXI.UnresolvedAsset)[] = [
  '/arpg-sample/images/game/02/fighter_a.png',
  '/arpg-sample/images/game/02/shot_red.png',
  '/arpg-sample/images/game/02/shot_blue.png',
  '/arpg-sample/images/game/02/laser_red_1.png',
  '/arpg-sample/images/game/02/laser_red_2.png',
  spritesheet('/arpg-sample/images/game/04/actor/witch.json'),
  spritesheet('/arpg-sample/images/game/04/actor/alre.json'),
  spritesheet('/arpg-sample/images/game/04/actor/student.json'),
  spritesheet('/arpg-sample/images/game/04/attack/long-sword.json'),
  spritesheet('/arpg-sample/images/game/04/effect/hit_mark.json'),
  MAP_TEXTURE_URL,
]

let current: Game | null = null

// どこからでも現在の Game を取得する。生成前や View を離れた後に呼ぶのはバグなので例外にする
export const getGame = (): Game => {
  if (current == null) {
    throw new Error('Game is not created')
  }
  return current
}

export class Game {
  // デバッグ表示（当たり判定など）。F1 で切り替える
  public debug = false
  // スロー再生（0.2 倍速）。F2 で切り替える
  public slow = false
  // マップと Actor をまとめたもの
  public field = new Field()
  public actorsMap: Map<ActorGroup, Actor[]> = new Map([
    ['player', []],
    ['playerShot', []],
    ['enemy', []],
    ['enemyShot', []],
    ['effect', []]
  ])
  constructor (stage: PIXI.Container, public input: InputManager) {
    current = this
    stage.addChild(this.field)
  }
  // View を離れるときに呼ぶ。以後 getGame() は例外になる
  dispose () {
    current = null
  }
  public addActor (actor: Actor, actorGroup: ActorGroup) {
    const actors = this.actorsMap.get(actorGroup)
    if (actors != null) {
      actors.push(actor)
      this.field.addActor(actor)
    }
  }
  // 存在しない状態にするだけ。配列やステージから外して破棄するのは update の最後（sweep）
  public removeActor (actor: Actor) {
    actor.kill()
  }
  update () {
    if (this.input.isPressed(KEY_CODE_DEBUG)) {
      this.debug = !this.debug
    }
    if (this.input.isPressed(KEY_CODE_SLOW)) {
      this.slow = !this.slow
    }
    this.actorsMap.forEach(actors => actors.forEach(actor => actor.update()))
    // 衝突判定。このフレームで消えた Actor は判定しない
    this.actorsMap.get('playerShot')!.forEach(playerShot => {
      this.actorsMap.get('enemy')!.forEach(enemy => {
        if (!playerShot.exists || !enemy.exists) {
          return
        }
        // フィールド上の座標（hitCircles）どうしで判定する。getBounds() は画面上の座標なので使わない
        if (circlesOverlap(playerShot.worldHitCircles(), enemy.worldHitCircles())) {
          playerShot.hit(enemy)
          enemy.hit(playerShot)
        }
      })
    })
    this.sweep()

    this.field.follow(this.actorsMap.get('player')![0])
  }
  // 存在しなくなった Actor を配列とステージから外し、後始末する。
  // finalize でルーチンの finally が走り、別の Actor が消されることがある（プレイヤー → レーザーなど）ので、なくなるまで繰り返す
  private sweep () {
    let deadActors: Actor[]
    do {
      deadActors = []
      this.actorsMap.forEach((actors, group) => {
        deadActors.push(...actors.filter(actor => !actor.exists))
        this.actorsMap.set(group, actors.filter(actor => actor.exists))
      })
      deadActors.forEach(actor => {
        this.field.removeActor(actor)
        actor.finalize()
      })
    } while (deadActors.length > 0)
  }
}
