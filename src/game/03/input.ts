// キーボード入力。DOM のイベントを受けてキーの状態を持ち、ゲーム側はフレーム単位で読む。
//
// 毎フレーム、ゲームの更新が終わったら endFrame() を呼ぶ。
// isPressed / isReleased は「前回の endFrame() から今回までに押された・離された」を表す。

export const KEY_CODE = {
  SHIFT: 16,
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40
} as const

// ルーチンなど、入力を読むだけの側に渡すインターフェース
export interface InputReader {
  // 押し続けている
  isPressing(keyCode: number): boolean
  // このフレームで押された
  isPressed(keyCode: number): boolean
  // このフレームで離された
  isReleased(keyCode: number): boolean
}

export class KeyboardInput implements InputReader {
  private nowPressed = new Set<number>()
  private lastPressed = new Set<number>()
  private target: Window | null = null

  // preventDefaultKeyCodes: ブラウザ既定の動作（スクロールやフォーカス移動）を止めるキー
  constructor(private readonly preventDefaultKeyCodes: readonly number[] = []) {}

  public attach(target: Window = window) {
    this.detach()
    this.target = target
    target.addEventListener('keydown', this.onKeyDown)
    target.addEventListener('keyup', this.onKeyUp)
    target.addEventListener('blur', this.onBlur)
  }

  public detach() {
    if (this.target == null) {
      return
    }
    this.target.removeEventListener('keydown', this.onKeyDown)
    this.target.removeEventListener('keyup', this.onKeyUp)
    this.target.removeEventListener('blur', this.onBlur)
    this.target = null
    this.reset()
  }

  public endFrame() {
    this.lastPressed = new Set(this.nowPressed)
  }

  public isPressing(keyCode: number) {
    return this.nowPressed.has(keyCode)
  }

  public isPressed(keyCode: number) {
    return this.nowPressed.has(keyCode) && !this.lastPressed.has(keyCode)
  }

  public isReleased(keyCode: number) {
    return !this.nowPressed.has(keyCode) && this.lastPressed.has(keyCode)
  }

  public reset() {
    this.nowPressed.clear()
    this.lastPressed.clear()
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (this.preventDefaultKeyCodes.includes(event.keyCode)) {
      event.preventDefault()
    }
    this.nowPressed.add(event.keyCode)
  }

  private onKeyUp = (event: KeyboardEvent) => {
    this.nowPressed.delete(event.keyCode)
  }

  // ウィンドウからフォーカスが外れると keyup が届かないため、押しっぱなし扱いにならないよう全て離す
  private onBlur = () => {
    this.nowPressed.clear()
  }
}
