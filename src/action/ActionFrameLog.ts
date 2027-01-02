import type { Actor } from '../actor/Actor'
import type { ActionButton } from '../GamepadSettings'
import type { ActionContext, PlayerAction } from './PlayerAction'

export type ActionEnd = '完了' | 'キャンセル' | '被弾' | '壁反動' | '落下' | '中断'

export type ActionFrameInfo = {
  label: string
  motion: number
  total?: number
  sprite?: string
  circles: number
  hit: boolean
  cancelable: boolean
  charging: boolean
}

// 表示と開発時のログで同じ進行を使う。モーションのフレーム番号は 1 始まり。
export class ActionFrameLog {
  private readonly label: string
  private motion = 0
  private charge = 0
  private hitStop = 0
  private readonly active: { start: number, end: number }[] = []
  weapon?: Actor

  constructor (button: ActionButton, action: PlayerAction, special: boolean, comboIndex: number, private ctx: ActionContext) {
    const variant = special ? ' SP' : action.followUps ? ` ${comboIndex + 1}段目` : ''
    this.label = (action.name ?? button) + variant
  }

  // 衝突判定後に読み取る。武器や行動自体は Vue に渡さない
  snapshot (): ActionFrameInfo {
    return {
      label: this.label, motion: this.motion, total: this.ctx.motionFrames,
      sprite: this.ctx.weaponFrame, circles: this.weapon?.exists ? this.weapon.hitCircles.length : 0,
      hit: this.ctx.hit, cancelable: this.ctx.cancelable || !!this.ctx.movementCancel,
      charging: !!this.ctx.state.specialChargeFrames
    }
  }

  // SP 発動停止は行動開始のフレームから、ヒットストップは命中の次のフレームから数える。
  count (charging: boolean, stopped: boolean): void {
    if (charging) this.charge++
    else if (stopped) this.hitStop++
    else this.motion++
  }

  // 武器はプレイヤーより後に更新される。次の行動更新の直前に、前フレームの判定を読む。
  sampleWeapon (): void {
    if (process.env.NODE_ENV !== 'development' || !this.weapon?.exists || !this.weapon.hitCircles.length) return
    const last = this.active[this.active.length - 1]
    if (last && last.end + 1 >= this.motion) last.end = this.motion
    else this.active.push({ start: this.motion, end: this.motion })
  }

  finish (reason: ActionEnd): void {
    if (process.env.NODE_ENV !== 'development') return
    // 壁反動や被弾では次の更新を待たずに行動が終わる。
    this.sampleWeapon()
    const elapsed = this.motion + this.charge + this.hitStop
    const lines = [
      `[行動] ${this.label}（${reason}）`,
      `モーション ${this.motion}F`,
      `経過 ${elapsed}F（発動停止 ${this.charge}F・ヒットストップ ${this.hitStop}F）`
    ]
    if (this.weapon) {
      const ranges = this.active.map(({ start, end }) => start === end ? `${start}F` : `${start}〜${end}F`)
      lines.push(`近接判定 ${ranges.join('、') || 'なし'}`)
    }
    // eslint-disable-next-line no-console
    console.log(lines.join(' ｜ '))
  }
}
