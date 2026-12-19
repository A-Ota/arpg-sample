import { AppearanceBase } from "./ApppearanceBase"

// 何も表示しない見た目。当たり判定だけを持つ Actor に使う（当たり判定のデバッグ表示は AppearanceBase が描く）
export class EmptyAppearance extends AppearanceBase {
  protected setup (): void {
    // 表示物なし
  }
}
