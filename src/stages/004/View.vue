<style scoped lang="scss">
</style>
<template>
  <div style="position: relative;">
    <div style="position: absolute; width: 320px; height: 240px;" ref="pixi_area"></div>
    <div
      style="position: absolute; left: 10px; top: 10px; background-color: #0000ff66; color: #fff;"
    >矢印キーで移動</div>
  </div>
</template>

<script lang="ts">
import Vue from "vue"
import * as PIXI from "pixi.js"
import { Character, PlayerRoutine, UroUroRoutine } from '@/stages/004/Character'
import { Field } from '@/stages/004/Field'
import { createPixiApp } from "@/common/createPixiApp"

export default Vue.extend({
  data(): {
    field: Field | null;
    pressedKeyCodeSet: Set<number>;
    id: number;
    } {
    return {
      field: null,
      pressedKeyCodeSet: new Set(),
      id: 0
    }
  },
  async mounted() {
    this.id = Math.floor(Math.random() * 100)

    // ルートを離れたら Pixi アプリとキー入力を片付ける。
    // init の完了前に離れた場合に備え、フラグで後続処理を止める。
    let destroyed = false
    let pixiApp: PIXI.Application | null = null
    this.$once("hook:beforeDestroy", () => {
      destroyed = true
      window.onkeydown = null
      window.onkeyup = null
      this.field = null
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })

    window.onkeydown = this.onKeyDown
    window.onkeyup = this.onKeyUp

    const app = await createPixiApp(this.$refs["pixi_area"] as HTMLElement, { width: 320, height: 240 })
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

    const [sheet1, sheet2, mapchipTexture] = await Promise.all([
      PIXI.Assets.load<PIXI.Spritesheet>("/arpg-sample/images/chara01.json"),
      PIXI.Assets.load<PIXI.Spritesheet>("/arpg-sample/images/chara02.json"),
      PIXI.Assets.load<PIXI.Texture>("/arpg-sample/images/mapchip.png")
    ])
    if (destroyed) {
      return
    }
    // フィールド
    this.field = new Field(mapchipTexture)
    app.stage.addChild(this.field)
    // プレイヤー
    const chara1 = new Character(sheet1, new PlayerRoutine(this.pressedKeyCodeSet))
    chara1.position.set(180, 110)
    this.field.addCharacter(chara1, true)
    // NPC
    const chara2 = new Character(sheet2, new UroUroRoutine())
    chara2.position.set(140, 90)
    this.field.addCharacter(chara2)

    // FPSカウンタ
    /*
    const fpsCounter = new FpsText(app.ticker)
    fpsCounter.position.set(4, 220)
    app.stage.addChild(fpsCounter)
    */

    // メインループ
    app.ticker.add(this.update)
  },
  methods: {
    onKeyDown(event: KeyboardEvent) {
      this.pressedKeyCodeSet.add(event.keyCode)
    },
    onKeyUp(event: any) {
      this.pressedKeyCodeSet.delete(event.keyCode)
    },
    update() {
      if (this.field != null) {
        this.field.update()
      }
    }
  },
  components: {},
  computed: {},
  props: []
})
</script>