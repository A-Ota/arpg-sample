import * as PIXI from "pixi.js"
import { Actor } from "./actor/Actor"

type ActorGroup = 'player' | 'playerShot' | 'enemy' | 'enemyShot' | 'effect'

export const KEY_CODE_LEFT = 37
export const KEY_CODE_UP = 38
export const KEY_CODE_RIGHT = 39
export const KEY_CODE_DOWN = 40
export const KEY_CODE_L_SHOT = 90
export const KEY_CODE_R_SHOT = 88
export const KEY_CODE_DASH = 16 // Shift
export const GAME_PAD_L_SHOT = 0
export const GAME_PAD_R_SHOT = 1
export const GAME_PAD_UP = 12
export const GAME_PAD_RIGHT = 15
export const GAME_PAD_DOWN = 13
export const GAME_PAD_LEFT = 14

// ゲーム内で PIXI.Sprite.from(url) に渡す画像。
// v8 の Sprite.from(文字列) は Assets のキャッシュを引くだけなので、ゲーム開始前に PIXI.Assets.load() で読み込んでおく
export const RESOURCE_URLS = [
  '/arpg-sample/images/game/02/fighter_a.png',
  '/arpg-sample/images/game/02/shot_red.png',
  '/arpg-sample/images/game/02/shot_blue.png',
  '/arpg-sample/images/game/02/laser_red_1.png',
  '/arpg-sample/images/game/02/laser_red_2.png',
  'https://pixijs.io/examples/examples/assets/bunny.png',
  '/arpg-sample/images/game/03/actor/witch.json',
  '/arpg-sample/images/game/03/actor/alre.json'
]

export class Game {
  public stage!: PIXI.Container
  public actorsMap: Map<ActorGroup, Actor[]> = new Map([
    ['player', []],
    ['playerShot', []],
    ['enemy', []],
    ['enemyShot', []],
    ['effect', []]
  ])
  constructor () {
  }
  public addActor (actor: Actor, actorGroup: ActorGroup) {
    const actors = this.actorsMap.get(actorGroup)
    if (actors != null) {
      actors.push(actor)
      this.stage.addChild(actor)
    }
  }
  // 存在しない状態にするだけ。配列やステージから外して破棄するのは update の最後（sweep）
  public removeActor (actor: Actor) {
    actor.kill()
  }
  update (delta: number) {
    this.actorsMap.forEach(actors => actors.forEach(actor => actor.update(delta)))
    // 衝突判定。このフレームで消えた Actor は判定しない
    this.actorsMap.get('playerShot')!.forEach(playerShot => {
      this.actorsMap.get('enemy')!.forEach(enemy => {
        if (!playerShot.exists || !enemy.exists) {
          return
        }
        if (playerShot.getBounds().containsPoint(enemy.x, enemy.y)) {
          this.removeActor(playerShot)
          this.removeActor(enemy)
        }
      })
    })
    this.sweep()
  }
  // 存在しなくなった Actor を配列とステージから外し、後始末する。
  // finalize でルーチンの finally が走り、別の Actor が消されることがある（プレイヤー → レーザーなど）ので、なくなるまで繰り返す
  private sweep () {
    let deadActors = this.takeDeadActors()
    while (deadActors.length > 0) {
      deadActors.forEach(actor => {
        this.stage.removeChild(actor)
        actor.finalize()
      })
      deadActors = this.takeDeadActors()
    }
  }
  // 存在しなくなった Actor を配列から取り除いて返す
  private takeDeadActors (): Actor[] {
    const deadActors: Actor[] = []
    this.actorsMap.forEach((actors, group) => {
      if (actors.some(actor => !actor.exists)) {
        deadActors.push(...actors.filter(actor => !actor.exists))
        this.actorsMap.set(group, actors.filter(actor => actor.exists))
      }
    })
    return deadActors
  }
}