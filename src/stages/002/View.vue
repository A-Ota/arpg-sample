<style scoped lang="scss">

</style>
<template>
  <div style="position: relative;">
    <div style="position: absolute; width: 320px; height: 240px;" ref="pixi_area" >
    </div>
    <div style="position: absolute; left: 10px; top: 10px; background-color: #0000ff66; color: #fff;">矢印キーで移動</div>
  </div>
</template>

<script lang="ts">
import Vue from 'vue'
import * as PIXI from 'pixi.js';
import { createPixiApp } from '@/common/createPixiApp';

class Character extends PIXI.Container {
  private body!: PIXI.Sprite
  private shadow!: PIXI.Graphics
  private animationFrame = 0
  private _currentDirection = 2
  set currentDirection(value: number) {
    this._currentDirection = value
    this.syncTexture()
  }
  get currentDirection() {
    return this._currentDirection
  }
  private animationStep = 0
  constructor(private sheet: PIXI.Spritesheet) {
    super()

    // 本体
    this.body = new PIXI.Sprite(sheet.textures[`character-2-0`])
    this.body.anchor.set(0.5, 0.5)
    this.addChild(this.body)

    // 影
    this.shadow = new PIXI.Graphics();
    this.shadow.ellipse(0, 28, 16, 10).fill({ color: 0x000000, alpha: 1 });
    this.shadow.alpha = 0.5
    this.addChildAt(this.shadow, 0)

  }
  private syncTexture() {
    this.body.texture = this.sheet.textures[`character-${this.currentDirection}-${this.animationStep === 3 ? 1 : this.animationStep}`]
  }
  public update() {
    ++this.animationFrame
    if (this.animationFrame > 30) {
      this.animationFrame = 0
      this.animationStep = (this.animationStep + 1) % 4
      this.syncTexture()
    }
  }
}

const KEY_CODE_LEFT = 37
const KEY_CODE_UP = 38
const KEY_CODE_RIGHT = 39
const KEY_CODE_DOWN = 40

export default Vue.extend({
  data(): { chara: Character | null; pressedKeyCodeSet: Set<number> } {
    return {
      chara: null,
      pressedKeyCodeSet: new Set()
    }
  },
  async mounted() {
    // ルートを離れたら Pixi アプリとキー入力を片付ける。
    // init の完了前に離れた場合に備え、フラグで後続処理を止める。
    let destroyed = false
    let pixiApp: PIXI.Application | null = null
    this.$once('hook:beforeDestroy', () => {
      destroyed = true
      window.onkeydown = null
      window.onkeyup = null
      this.chara = null
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })

    window.onkeydown = this.onKeyDown
    window.onkeyup = this.onKeyUp

    const app = await createPixiApp(this.$refs['pixi_area'] as HTMLElement, { width: 320, height: 240 })
    if (destroyed) {
      app.destroy(true, { children: true })
      return
    }
    pixiApp = app

    // 背景色
    const bg = new PIXI.Sprite(PIXI.Texture.WHITE)
    bg.width = 320
    bg.height = 240
    bg.tint = 0xcccccc
    app.stage.addChild(bg)

    const sheet: PIXI.Spritesheet = await PIXI.Assets.load('/arpg-sample/images/chara01.json')
    if (destroyed) {
      return
    }
    this.chara = new Character(sheet)
    this.chara.position.set(160, 120)
    app.stage.addChild(this.chara)

    // アニメーション開始
    // 読み込み前にキーを押すと chara が null で例外になるため、読み込み後に登録する
    app.ticker.add(() => {
      this.updateCharaState()
      this.chara?.update()
    })
  },
  methods: {
    onKeyDown(event: KeyboardEvent) {
      console.log(event.keyCode)
      this.pressedKeyCodeSet.add(event.keyCode)
    },
    onKeyUp(event: any) {
      this.pressedKeyCodeSet.delete(event.keyCode)
    },
    updateCharaState() {
      const speed = 1
      const slantSpeed = 0.7
      let moveX = 0
      let moveY = 0
      // 向き
      if (this.pressedKeyCodeSet.has(KEY_CODE_LEFT)) {
        if (this.pressedKeyCodeSet.has(KEY_CODE_DOWN)) {
          this.chara!.currentDirection = 1
          moveX = -slantSpeed
          moveY = slantSpeed
        } else if (this.pressedKeyCodeSet.has(KEY_CODE_UP)) {
          this.chara!.currentDirection = 7
          moveX = -slantSpeed
          moveY = -slantSpeed
        } else {
          this.chara!.currentDirection = 4
          moveX = -speed
        }
      }
      else if (this.pressedKeyCodeSet.has(KEY_CODE_RIGHT)) {
        if (this.pressedKeyCodeSet.has(KEY_CODE_DOWN)) {
          this.chara!.currentDirection = 3
          moveX = slantSpeed
          moveY = slantSpeed
        } else if (this.pressedKeyCodeSet.has(KEY_CODE_UP)) {
          this.chara!.currentDirection = 9
          moveX = slantSpeed
          moveY = -slantSpeed
        } else {
          this.chara!.currentDirection = 6
          moveX = +speed
        }
      }
      else if (this.pressedKeyCodeSet.has(KEY_CODE_UP)) {
        this.chara!.currentDirection = 8
        moveY = -speed
      }
      else if (this.pressedKeyCodeSet.has(KEY_CODE_DOWN)) {
        this.chara!.currentDirection = 2
        moveY = speed
      }
      // 移動
      if (moveX != 0) {
        this.chara!.position.x += moveX
      }
      if (moveY != 0) {
        this.chara!.position.y += moveY
      }
    }
  },
  components: {
  },
  computed: {
  },
  props: []
})
</script>