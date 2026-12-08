import { Character } from '@/game/03/Character'
import { RectLike, sweepCircle, sweepRect } from '@/game/03/collision'

// ゲームの世界。キャラと壁を持ち、1 フレームごとにキャラの行動を確定させる。Pixi に依存しない。
export class World {
  public readonly characters: Character[] = []

  constructor(public readonly walls: readonly RectLike[]) {}

  public addCharacter(character: Character) {
    this.characters.push(character)
  }

  // 1 フレーム進める
  public step() {
    // 全キャラが同じ状態の世界を見て行動を決めてから、順に確定させる
    const commands = this.characters.map(character => character.think())
    this.characters.forEach((character, i) => {
      const command = commands[i]
      if (command == null) {
        character.stay()
        return
      }
      // X → Y の順に 1 軸ずつ動かす。ぶつかる場合は接する位置で止まり、もう片方の軸は動けるので壁やキャラに沿って滑る
      const movedX = this.limitMove(character, character.x, character.y, 'x', command.moveX)
      const movedY = this.limitMove(character, character.x + movedX, character.y, 'y', command.moveY)
      character.move(command, movedX, movedY)
    })
  }

  // 位置 (x, y) のキャラを指定の軸方向に distance だけ動かすとき、他キャラと壁にぶつからずに進める距離を返す
  private limitMove(target: Character, x: number, y: number, axis: 'x' | 'y', distance: number): number {
    if (distance === 0) {
      return 0
    }
    const [dx, dy] = axis === 'x' ? [distance, 0] : [0, distance]
    // 他キャラ（円）。このフレームで先に動いたキャラは移動後の位置で判定される
    const circle = { x, y, radius: target.hitRadius }
    let rate = 1
    this.characters.forEach(other => {
      if (other !== target) {
        rate = Math.min(rate, sweepCircle(circle, dx, dy, other.hitCircle))
      }
    })
    // 壁（矩形）
    return sweepRect(target.hitRectAt(x, y), axis, distance * rate, this.walls)
  }
}
