import * as PIXI from 'pixi.js'
import { ease } from 'pixi-ease'
import StageScene from './StageScene'
import Button from './Button'
import { TutorialModal } from './TutorialModal'
import { sound } from '@pixi/sound'

// みかんで使う画像。v8 の Sprite.from / Texture.from(URL) は Assets のキャッシュを引くだけなので、
// シーンを作る前に View.vue で Assets.load(MIKAN_TEXTURE_URLS) しておく。画像を追加したらここにも追加する
export const MIKAN_TEXTURE_URLS = [
  'btn_finish.png',
  'btn_howto.png',
  'btn_share.png',
  'btn_start.png',
  'clear.png',
  'dohyou.png',
  'gauge.png',
  'gauge_bg.png',
  'gauge_fg.png',
  'gauge_recover.png',
  'mikan.png',
  'sara.png',
  'spotlight.png',
  'timeup.png',
  'title_a.png',
  'title_b.png',
  'tutorial1.png',
  'tutorial2.png',
  'yane.png'
].map(name => `/arpg-sample/images/mikan/${name}`)

// 効果音の登録。再訪時に同じ alias を登録し直さないよう、未登録のものだけ追加する
const SOUNDS: Record<string, string> = {
  clear: '/arpg-sample/sounds/quiz1.wav',
  set: '/arpg-sample/sounds/cursor_01.wav',
  drop: '/arpg-sample/sounds/drop3.mp3',
  finish: '/arpg-sample/sounds/finish.mp3'
}
const registerSounds = () => {
  Object.keys(SOUNDS).forEach(alias => {
    if (!sound.exists(alias)) {
      sound.add(alias, SOUNDS[alias])
    }
  })
}

export default class Scene extends PIXI.Container {
  private bg!: PIXI.Sprite
  private fg!: PIXI.Sprite
  constructor () {
    super()
    this.initialize()
  }

  initialize () {
    registerSounds()

    // 背景（土俵 → 屋根の順に重ね、その上にタイトルとボタンを置く）
    this.bg = PIXI.Sprite.from('/arpg-sample/images/mikan/dohyou.png')
    this.addChild(this.bg)

    // 背景
    this.fg = PIXI.Sprite.from('/arpg-sample/images/mikan/yane.png')
    this.fg.anchor.x = 0.5
    this.fg.x = 1280 / 2
    this.addChild(this.fg)
    this.startOpening()
  }

  private startOpening() {
    ease.add(this.bg, { y: -(1280 - 720) }, { duration: 9000, ease: 'linear' })
    ease.add(this.fg, { y: -(1280 - 500) }, { duration: 9000, ease: 'linear' })
    const titleA = PIXI.Sprite.from('/arpg-sample/images/mikan/title_a.png')
    titleA.position.set(50, 50)
    const titleB = PIXI.Sprite.from('/arpg-sample/images/mikan/title_b.png')
    titleB.position.set(1000, 124)
    this.addChild(titleA)
    this.addChild(titleB)
    const startButton = new Button('/arpg-sample/images/mikan/btn_start.png')
    startButton.x = 1280 / 2
    startButton.y = 450
    this.addChild(startButton)
    startButton.clicked = this.onTouchStart.bind(this)
    const howtoButton = new Button('/arpg-sample/images/mikan/btn_howto.png')
    howtoButton.x = 1280 / 2
    howtoButton.y = 600
    howtoButton.clicked = this.onTouchHowto.bind(this)
    this.addChild(howtoButton)
  }

  private onTouchStart() {
    (window as any).app.stage.removeChildren()
    ;(window as any).app.stage.addChild(new StageScene())
  }

  private onTouchHowto() {
    const tutorialModal = new TutorialModal()
    this.addChild(tutorialModal)
  }
}