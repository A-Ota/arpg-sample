import { sound } from '@pixi/sound'
import { Assets } from 'pixi.js'

const VOLUME = { impact: 0.8, slash: 0.6, 'stage-clear': 0.68 }
type StageSound = keyof typeof VOLUME
export type HitSound = Exclude<StageSound, 'stage-clear'>

// @pixi/sound の登録先は他のゲームと共通なので、別名に game04 を付ける
const alias = (name: string): string => 'game04-' + name
const clips = Object.keys(VOLUME).map(name => ({
  alias: alias(name),
  src: '/arpg-sample/sounds/game/04/' + name + '.mp3'
}))

export async function loadStageSounds (): Promise<void> {
  // 音声だけ読み込めない環境でもステージを開始する
  await Promise.all(clips.map(clip => Assets.load(clip).catch(error => console.warn(error))))
}

// ステージを直接開くと、クリックを経ずにキーボードだけで遊び始める場合がある
export function resumeStageAudio (): void {
  if (sound.useLegacy) return
  const context = sound.context.audioContext
  if (context.state === 'suspended') context.resume().catch(error => console.warn(error))
}

export function playStageSound (name: StageSound): void {
  // 操作前の音は貯めず、初回の入力で AudioContext が再開するまでの音は鳴らす
  if (!sound.useLegacy && sound.context.audioContext.state !== 'running' && !navigator.userActivation?.isActive) return
  const id = alias(name)
  if (sound.exists(id)) sound.play(id, { volume: VOLUME[name] })
}

export function stopStageSounds (): void {
  for (const clip of clips) {
    if (sound.exists(clip.alias)) sound.stop(clip.alias)
  }
}
