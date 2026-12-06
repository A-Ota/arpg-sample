<style scoped lang="scss">
.button {
  margin: 4px;
}
</style>
<template>
  <div style="position: relative;">
    <div style="width: 640px; height: 480px;" ref="pixi_area">
    </div>
    <div style="position: absolute; left: 4px; top: 4px; color: #fff;">{{ (1000 / fpsCounter.averageMs).toFixed(2) }} fps</div>
    <b-button
      style="margin: 8px;"
      @click="onClickNormalContainer"
    >Container</b-button>
    <b-button
      style="margin: 8px;"
      @click="onClickParticleContainer"
    >ParticleContainer</b-button>
    <b-button
      style="margin: 8px;"
      @click="onClickPixiTilemap"
    >PixiTilemap</b-button>
    <b-form-input id="object-count" type="number" v-model="objectCount"></b-form-input>
  </div>
</template>

<script lang="ts">
// 高速歩きで壁にぶつかった場合、移動しないのではなくx, yについて移動できるところまで戻してあげる。
import Vue from "vue"
import * as PIXI from "pixi.js"
import { CompositeTilemap } from '@pixi/tilemap'
import { createPixiApp } from "@/common/createPixiApp"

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
    pressedKeyCodeSet: Set<number>;
    fpsCounter: FpsCounter;
    isDebugMode: boolean;
    container: PIXI.Container | null;
    normalContainer: PIXI.Container | null;
    particleContainer: PIXI.ParticleContainer | null;
    tilemapContainer: CompositeTilemap | null;
    texture: PIXI.Texture | null;
    objectCount: number;
    step: number;
    } {
    return {
      pressedKeyCodeSet: new Set(),
      fpsCounter: new FpsCounter(),
      isDebugMode: false,
      container: null,
      normalContainer: null,
      particleContainer: null,
      tilemapContainer: null,
      texture: null,
      objectCount: 1000,
      step: 0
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
      this.container = null
      this.normalContainer = null
      this.particleContainer = null
      this.tilemapContainer = null
      this.texture = null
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
    // app.ticker.maxFPS = 60
    // app.ticker.minFPS = 60

    const texture = await PIXI.Assets.load<PIXI.Texture>("/arpg-sample/images/stages/997/happa.png")
    if (destroyed) {
      return
    }
    this.texture = texture

    // ルートコンテナ
    this.container = new PIXI.Container()
    app.stage.addChild(this.container)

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
      switch(this.step) {
        case 0:
          this.container!.x -= 1
          if (this.container!.x <= -640) {
            this.step = 1
          }
        break;
        case 1:
          this.container!.y -= 1
          if (this.container!.y <= -480) {
            this.step = 2
          }
        break;
        case 2:
          this.container!.x += 1
          if (this.container!.x >= 0) {
            this.step = 3
          }
        break;
        case 3:
          this.container!.y += 1
          if (this.container!.y >= 0) {
            this.step = 0
          }
        break;
      }
    },
    onClickNormalContainer() {
      if (this.texture == null || this.container == null) {
        return
      }
      this.clearContainers()
      this.normalContainer = new PIXI.Container()
      this.container.addChild(this.normalContainer)
      for (let i = 0; i < this.objectCount; ++i) {
        const happaSprite = new PIXI.Sprite(this.texture)
        happaSprite.x = Math.random() * 640 * 2
        happaSprite.y = Math.random() * 480 * 2
        this.normalContainer.addChild(happaSprite)
      }
    },
    onClickParticleContainer() {
      if (this.texture == null || this.container == null) {
        return
      }
      this.clearContainers()
      // v8 の ParticleContainer は Sprite を保持できないので、Particle を addParticle で追加する
      this.particleContainer = new PIXI.ParticleContainer({ texture: this.texture })
      this.container.addChild(this.particleContainer)
      for (let i = 0; i < this.objectCount; ++i) {
        const happaParticle = new PIXI.Particle({
          texture: this.texture,
          x: Math.random() * 640 * 2,
          y: Math.random() * 480 * 2
        })
        this.particleContainer.addParticle(happaParticle)
      }
    },
    onClickPixiTilemap() {
      if (this.texture == null || this.container == null) {
        return
      }
      this.clearContainers()
      this.tilemapContainer = new CompositeTilemap([this.texture.source])
      this.container.addChild(this.tilemapContainer)
      for (let i = 0; i < this.objectCount; ++i) {
        this.tilemapContainer.tile(this.texture, Math.random() * 640 * 2, Math.random() * 480 * 2)
      }
    },
    clearContainers() {
      // destroy で親からも外れる
      if (this.normalContainer != null) {
        this.normalContainer.destroy({ children: true })
        this.normalContainer = null
      }
      if (this.particleContainer != null) {
        this.particleContainer.destroy()
        this.particleContainer = null
      }
      if (this.tilemapContainer != null) {
        this.tilemapContainer.destroy()
        this.tilemapContainer = null
      }
    }
  },
  components: {},
  computed: {},
  props: []
})
</script>