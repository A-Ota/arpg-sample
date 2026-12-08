export interface Size {
  width: number
  height: number
}

// 追従カメラ。対象が画面の端から margin 以内に入ったらスクロールし、世界の外は映さない。
// offsetX / offsetY は世界を描くコンテナに設定する位置（スクロール量の符号を反転したもの）
export class Camera {
  public offsetX = 0
  public offsetY = 0

  constructor(private readonly screen: Size, private readonly world: Size, private readonly margin = 96) {}

  public follow(target: { x: number; y: number } | null) {
    this.offsetX = this.followAxis(this.offsetX, target?.x, this.screen.width, this.world.width)
    this.offsetY = this.followAxis(this.offsetY, target?.y, this.screen.height, this.world.height)
  }

  private followAxis(offset: number, targetPos: number | undefined, screenSize: number, worldSize: number): number {
    if (targetPos != null) {
      const onScreen = targetPos + offset
      if (onScreen > screenSize - this.margin) {
        offset = -(targetPos - (screenSize - this.margin))
      } else if (onScreen < this.margin) {
        offset = -(targetPos - this.margin)
      }
    }
    return Math.floor(Math.min(0, Math.max(-(worldSize - screenSize), offset)))
  }
}
