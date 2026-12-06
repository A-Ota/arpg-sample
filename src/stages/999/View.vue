<style scoped lang="scss">
.button {
  margin: 4px;
}
</style>
<template>
  <div style="position: relative;">
    <div style="width: 640px; height: 480px;" ref="pixi_area">
    </div>
    <div v-if="isDebugMode" style="position: absolute; left: 4px; top: 4px; color: #fff;">{{ (1000 / fpsCounter.averageMs).toFixed(2) }} fps</div>
    <div style="margin: 4px;">矢印キーで8方向に移動</div>
          <b-button
        style="margin: 8px;"
        @click="onClickToggleDebugMode"
      >{{ isDebugMode ? 'デバッグ非表示' : 'デバッグ表示' }}</b-button>
    
  </div>
</template>

<script lang="ts">
// 高速歩きで壁にぶつかった場合、移動しないのではなくx, yについて移動できるところまで戻してあげる。
import Vue from "vue"
import * as PIXI from "pixi.js"
import { createPixiApp } from "@/common/createPixiApp"
import { Character, PlayerRoutine, UroUroRoutine } from '@/stages/999/Character'
import { Field } from '@/stages/999/Field'

class FpsCounter {
  private ms = 0
  private counter = 0
  public averageMs = 0
  constructor(private oldNow = performance.now()) {}
  public checkPoint() {
    const now = performance.now()
    this.ms += (now - this.oldNow)
    this.oldNow = now
    ++this.counter
    if (this.counter >= 60) {
      this.averageMs = this.ms / this.counter
      this.counter = 0
      this.ms = 0
    }
  }
}

export default Vue.extend({
  data(): {
    field: Field | null;
    pressedKeyCodeSet: Set<number>;
    fpsCounter: FpsCounter;
    isDebugMode: boolean;
    frame: number;
    } {
    return {
      field: null,
      pressedKeyCodeSet: new Set(),
      fpsCounter: new FpsCounter(),
      isDebugMode: true,
      frame: 0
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

    const app = await createPixiApp(this.$refs["pixi_area"] as HTMLElement, { width: 640, height: 480 })
    if (destroyed) {
      app.destroy(true, { children: true })
      return
    }
    pixiApp = app
    app.ticker.maxFPS = 240
    app.ticker.minFPS = 240

    // 背景色
    const bg = new PIXI.Sprite(PIXI.Texture.WHITE)
    bg.width = 640
    bg.height = 480
    bg.tint = 0xcccccc
    app.stage.addChild(bg)

    const mapchipTexture = await PIXI.Assets.load<PIXI.Texture>("/arpg-sample/images/stages/999/mapchip.png")
    if (destroyed) {
      return
    }

    // フィールド
    this.field = new Field(mapchipTexture)
    app.stage.addChild(this.field)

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
      this.fpsCounter.checkPoint()
      if (this.field != null) {
        // タイルアニメのフレーム送り（CompositeTilemap.tileAnim はレンダラー共通の値より優先される）
        this.field.setTileAnimFrame(this.frame)
        this.field.update()
        this.frame++
      }
    },
    onClickToggleDebugMode() {
      this.isDebugMode = !this.isDebugMode
    }
  },
  components: {},
  computed: {},
  props: []
})
</script>