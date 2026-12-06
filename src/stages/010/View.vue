<style scoped lang="scss">
.button {
  margin: 4px;
}
</style>
<template>
  <div style="position: relative;">
    <div style="width: 640px; height: 480px;" ref="pixi_area">
    </div>
    <div v-if="true" style="position: absolute; left: 4px; top: 4px; color: #fff;">{{ (1000 / fpsCounter.averageMs).toFixed(2) }} fps</div>
    <!--
    <b-button
      style="margin: 8px;"
      @click="onClickToggleDebugMode"
    >{{ isDebugMode ? 'デバッグ非表示' : 'デバッグ表示' }}</b-button>
    -->
  </div>
</template>

<script lang="ts">
// 高速歩きで壁にぶつかった場合、移動しないのではなくx, yについて移動できるところまで戻してあげる。
import Vue from "vue"
import * as PIXI from "pixi.js"
import { createPixiApp } from "@/common/createPixiApp"
import { Character, PlayerRoutine, UroUroRoutine } from '@/stages/010/Character'
import { Field } from '@/stages/010/Field'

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
    npc: Character | null;
    isDebugMode: boolean;
    } {
    return {
      field: null,
      pressedKeyCodeSet: new Set(),
      fpsCounter: new FpsCounter(),
      npc: null,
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
      this.npc = null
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
    app.ticker.maxFPS = 60
    app.ticker.minFPS = 60

    // 背景色
    const bg = new PIXI.Sprite(PIXI.Texture.WHITE)
    bg.width = 320
    bg.height = 240
    bg.tint = 0xcccccc
    app.stage.addChild(bg)

    const [mapchipTexture, chara01Texture, chara02Texture] = await Promise.all([
      PIXI.Assets.load<PIXI.Texture>("/arpg-sample/images/stages/009/mapchip.png"),
      PIXI.Assets.load<PIXI.Texture>("/arpg-sample/images/stages/009/chara01.png"),
      PIXI.Assets.load<PIXI.Texture>("/arpg-sample/images/stages/009/chara02.png")
    ])
    if (destroyed) {
      return
    }

    // RenderTextureに必要な画像すべてを描き込む
    const renderTexture = PIXI.RenderTexture.create({ width: 512, height: 512 })
    // mapchipを描き込む
    const spriteMapChip = new PIXI.Sprite(mapchipTexture)
    app.renderer.render({ container: spriteMapChip, target: renderTexture, clear: false })
    // chara01を書き込む
    const sprite01 = new PIXI.Sprite(chara01Texture)
    sprite01.position.set(0, 128)
    app.renderer.render({ container: sprite01, target: renderTexture, clear: false })
    // chara02を書き込む
    const sprite02 = new PIXI.Sprite(chara02Texture)
    sprite02.position.set(192, 128)
    app.renderer.render({ container: sprite02, target: renderTexture, clear: false })
    // 描き込み用のスプライトは不要になるので破棄する（元のテクスチャは Assets のキャッシュに残す）
    spriteMapChip.destroy()
    sprite01.destroy()
    sprite02.destroy()

    // フィールド
    this.field = new Field(renderTexture)
    app.stage.addChild(this.field)

    // NPC
    for (let i = 0; i < 200; ++i) {
      this.npc = new Character(renderTexture, Math.random() < 0.5 ? new PIXI.Point(0, 128) : new PIXI.Point(192, 128), new UroUroRoutine())
      this.npc.x = 16 + 16 * Math.floor(Math.random() * (this.field!.horizontalGridNum - 2));
      this.npc.y = 16 + 16 * Math.floor(Math.random() * (this.field!.verticalGridNum - 2));
      this.npc.currentDirection = 4
      this.field.addCharacter(this.npc)
    }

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
        this.field.update()
      }
    },
    onClickToggleDebugMode() {
      this.isDebugMode = !this.isDebugMode
      this.field!.setDebugMode(this.isDebugMode)
    }
  },
  components: {},
  computed: {},
  props: []
})
</script>