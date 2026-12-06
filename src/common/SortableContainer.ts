import * as PIXI from 'pixi.js'

/**
 * zIndex で子を並べ替えるコンテナ（stage 005 の SortableParticleContainer の代替）。
 *
 * v5 の zOrder の代わりに v8 標準の zIndex を使う。
 * zIndex が同じ子は追加順を保つ（Array.prototype.sort は安定ソート）。
 * sortableChildren が true なので描画時にも自動で並べ替わるが、
 * 既存コードとの互換のため sortChildren() を明示的に呼んでもよい。
 */
export class SortableContainer extends PIXI.Container {
  constructor(options?: PIXI.ContainerOptions) {
    super(options)
    this.sortableChildren = true
  }

  public addChildZ<T extends PIXI.Container>(child: T, zIndex: number): T {
    child.zIndex = zIndex || 0
    return this.addChild(child)
  }
}
