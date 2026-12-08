<style scoped lang="scss">
</style>
<template>
  <div style="position: relative;">
    <div style="position: absolute; width: 320px; height: 240px;" ref="pixi_area">
      <div
        style="position: absolute; left: 8px; top: 8px; background-color: #0000ff66; color: #fff;"
      >矢印キーで移動 / Shift でダッシュ</div>
      <b-button
        style="position: absolute; bottom: 8px; right: 8px;"
        tabindex="-1"
        @click="onClickToggleDebugMode"
      >{{ isDebugMode ? 'デバッグ非表示' : 'デバッグ表示' }}</b-button>
    </div>
  </div>
</template>

<script lang="ts">
import Vue from "vue"
import * as PIXI from "pixi.js"
import { Character } from '@/game/03/Character'
import { playerRoutine, uroUroRoutine } from '@/game/03/routine'
import { Field } from '@/game/03/Field'
import { createPixiApp } from "@/common/createPixiApp"

export default Vue.extend({
  data(): {
    field: Field | null;
    pressedKeyCodeSet: Set<number>;
    isDebugMode: boolean;
    } {
    return {
      field: null,
      pressedKeyCodeSet: new Set(),
      isDebugMode: false
    }
  },
  async mounted() {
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

    const [allTexture, alreSheet, witchSheet] = await Promise.all([
      PIXI.Assets.load<PIXI.Texture>("/arpg-sample/images/stages/007/all.png"),
      PIXI.Assets.load<PIXI.Spritesheet>("/arpg-sample/images/alre.json"),
      PIXI.Assets.load<PIXI.Spritesheet>("/arpg-sample/images/witch.json")
    ])
    if (destroyed) {
      return
    }
    // フィールド
    this.field = new Field(allTexture, app.ticker)
    app.stage.addChild(this.field)
    this.field.setDebugMode(this.isDebugMode)

    // キャラの影
    const shadowTexture = new PIXI.Texture({ source: allTexture.source, frame: new PIXI.Rectangle(0, 224, 32, 32) })

    // プレイヤー
    const chara1 = new Character(alreSheet, shadowTexture, playerRoutine(this.pressedKeyCodeSet))
    chara1.x = 200
    chara1.y = 160
    this.field.addCharacter(chara1, true)
    // NPC
    const chara2 = new Character(witchSheet, shadowTexture, uroUroRoutine())
    chara2.x = 240
    chara2.y = 180
    this.field.addCharacter(chara2)

    // メインループ
    app.ticker.add(this.update)
  },
  methods: {
    onKeyDown(event: KeyboardEvent) {
      // 矢印キーでボタンへフォーカスが移ったりページがスクロールしたりしないようにする
      if (event.keyCode >= 37 && event.keyCode <= 40) {
        event.preventDefault()
      }
      this.pressedKeyCodeSet.add(event.keyCode)
    },
    onKeyUp(event: any) {
      this.pressedKeyCodeSet.delete(event.keyCode)
    },
    update() {
      if (this.field != null) {
        this.field.update()
      }
    },
    onClickToggleDebugMode(event?: MouseEvent) {
      // クリック後にボタンがフォーカスを持ち続けないようにする
      ;(event?.currentTarget as HTMLElement | null)?.blur()
      this.isDebugMode = !this.isDebugMode
      this.field?.setDebugMode(this.isDebugMode)
    }
  },
  components: {},
  computed: {},
  props: []
})
</script>