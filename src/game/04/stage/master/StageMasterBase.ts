import * as PIXI from "pixi.js"
import type { Stage } from "../Stage"

// キャラ同士の当たり判定に使う円（Actor の中心に半径 12）
export const CHARACTER_HIT_CIRCLES = [{ x: 0, y: 0, radius: 12 }]

// ステージごとのマップ・キャラ配置・ルールを決める。ルール（敵全滅、ゴール到達など）ごとに派生クラスを作る
export abstract class StageMasterBase {
  constructor (public stageId: string) {
  }
  // ステージ開始前に PIXI.Assets.load() で読み込むもの
  abstract resourceUrls (): (string | PIXI.UnresolvedAsset)[]
  // 読み込み後に呼ばれ、マップを敷いて開始時のキャラを配置する
  abstract setupField (stage: Stage): void
  // クリア状態チェック
  abstract isClear (stage: Stage): boolean
}
