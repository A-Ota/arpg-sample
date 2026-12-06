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
import { Character, PlayerRoutine, UroUroRoutine } from '@/stages/012/Character'
import { Field } from '@/stages/012/Field'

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

    // 画像は Texture、Tiled の JSON（マップチップ定義とマップ）はオブジェクトとして読み込まれる
    const [textures, json] = await Promise.all([
      PIXI.Assets.load<PIXI.Texture>([
        "/arpg-sample/images/stages/009/chara01.png",
        "/arpg-sample/images/stages/009/chara02.png",
        "/arpg-sample/images/stages/012/mapchip.png"
      ]),
      PIXI.Assets.load([
        "/arpg-sample/images/stages/012/mapchip.json",
        "/arpg-sample/images/stages/012/map01.json"
      ])
    ])
    if (destroyed) {
      return
    }

    // RenderTextureに必要な画像すべてを描き込む
    const renderTexture = PIXI.RenderTexture.create({ width: 1024, height: 1024 })

    // mapchipを描き込む
    const spriteMapChip = new PIXI.Sprite(textures["/arpg-sample/images/stages/012/mapchip.png"])
    app.renderer.render({ container: spriteMapChip, target: renderTexture, clear: false })
    // chara01を書き込む
    const sprite01 = new PIXI.Sprite(textures["/arpg-sample/images/stages/009/chara01.png"])
    sprite01.position.set(256, 0)
    app.renderer.render({ container: sprite01, target: renderTexture, clear: false })
    // chara02を書き込む
    const sprite02 = new PIXI.Sprite(textures["/arpg-sample/images/stages/009/chara02.png"])
    sprite02.position.set(256 + 192, 0)
    app.renderer.render({ container: sprite02, target: renderTexture, clear: false })
    // 描き込み用のスプライトは不要になるので破棄する（元のテクスチャは Assets のキャッシュに残す）
    spriteMapChip.destroy()
    sprite01.destroy()
    sprite02.destroy()


    // フィールド
    this.field = new Field(
      renderTexture,
      json["/arpg-sample/images/stages/012/mapchip.json"],
      json["/arpg-sample/images/stages/012/map01.json"])
    app.stage.addChild(this.field)

    // プレイヤー
    const chara1 = new Character(renderTexture, new PIXI.Point(256, 0), new PlayerRoutine(this.pressedKeyCodeSet))
    chara1.x = 200
    chara1.y = 120
    this.field.addCharacter(chara1, true)

    // NPC
    for (let i = 0; i < 1000; ++i) {
      const npc = new Character(renderTexture, new PIXI.Point(256 + 192, 0), new UroUroRoutine())
      npc.currentDirection = 4
      this.field.addCharacter(npc)
      for(;;) {
        npc.x = 32 + 16 * Math.floor(Math.random() * (this.field!.horizontalGridNum - 4))
        npc.y = 32 + 16 * Math.floor(Math.random() * (this.field!.verticalGridNum - 4))
        npc.update()
        const [hit, x, y] = this.field.hitWall(npc, 0, 0)
        if (!hit) {
          break;
        } else {
          console.log(hit)
        }
      }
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