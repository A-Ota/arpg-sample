// 1F に 1 ポイント回復する。半目盛りの消費も整数で扱う
export const STAMINA_SEGMENTS = 6
export const STAMINA_PER_SEGMENT = 60 * 2
export const MAX_STAMINA = STAMINA_SEGMENTS * STAMINA_PER_SEGMENT

export type Stamina = {
  points: number
  burnout: boolean
}

// 残量が足りなくても技は成立し、使い切った時点で次の行動を制限する
export function spendStamina (stamina: Stamina, segments: 1 | 0.5): void {
  stamina.points = Math.max(0, stamina.points - segments * STAMINA_PER_SEGMENT)
  if (stamina.points === 0) stamina.burnout = true
}

export function recoverStamina (stamina: Stamina): void {
  if (stamina.points === MAX_STAMINA) return
  stamina.points = Math.min(MAX_STAMINA, stamina.points + 1)
  if (stamina.points === MAX_STAMINA) stamina.burnout = false
}
