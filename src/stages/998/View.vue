<style scoped lang="scss">
.button {
  margin: 4px;
}
</style>
<template>
  <div style="position: relative;">
    <div style="width: 640px; height: 480px;" ref="pixi_area">
    </div>
  </div>
</template>

<script lang="ts">
// 高速歩きで壁にぶつかった場合、移動しないのではなくx, yについて移動できるところまで戻してあげる。
import Vue from "vue"
import * as PIXI from "pixi.js"
import { CompositeTilemap } from '@pixi/tilemap'
import { createPixiApp } from "@/common/createPixiApp"

export default Vue.extend({
  data(): {
    frame: number;
    } {
    return {
      frame: 0
    }
  },
  async mounted() {
    // ルートを離れたら Pixi アプリとタイルアニメのタイマーを片付ける。
    // init の完了前に離れた場合に備え、フラグで後続処理を止める。
    let destroyed = false
    let pixiApp: PIXI.Application | null = null
    let animTimerId: number | null = null
    this.$once("hook:beforeDestroy", () => {
      destroyed = true
      if (animTimerId != null) {
        window.clearInterval(animTimerId)
        animTimerId = null
      }
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })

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

    const [atlas, buttonTexture] = await Promise.all([
      PIXI.Assets.load<PIXI.Spritesheet>('/arpg-sample/images/stages/998/atlas.json'),
      PIXI.Assets.load<PIXI.Texture>('/arpg-sample/images/stages/998/button.png')
    ])
    if (destroyed) {
      return
    }

    const tilemap = new CompositeTilemap()
    app.stage.addChild(tilemap)
    this.buildTilemap(tilemap, atlas, buttonTexture)
    // タイルアニメのフレーム送り（CompositeTilemap.tileAnim はレンダラー共通の値より優先される）
    animTimerId = window.setInterval(() => {
      tilemap.tileAnim = [this.frame, this.frame]
      this.frame++
    }, 400)

    // メインループ
    app.ticker.add(this.update)
  },
  methods: {
    update() {
      this.frame++
    },
    buildTilemap(tilemap: CompositeTilemap, atlas: PIXI.Spritesheet, buttonTexture: PIXI.Texture) {
      //Clear everything, like a PIXI.Graphics
      tilemap.clear();
      const textures = atlas.textures

      const size = 32;
      // if you are too lazy, just specify filename and pixi will find it in cache
      for (let i = 0; i < 7; i++)
          for (let j = 0; j < 5; j++) {
              tilemap.tile("grass.png", i * size, j * size);
              if (i % 2 == 1 && j % 2 == 1)
                  tilemap.tile("tough.png", i * size, j * size);
          }

      // if you are lawful citizen, please use textures from
      tilemap.tile(textures["brick.png"], 2 * size, 2 * size);
      tilemap.tile(textures["brick_wall.png"], 2 * size, 3 * size);

      //chest will be animated!
      //old way: animate on rebuild
      // tilemap.tile(textures[frame % 2 == 0 ? "chest.png" : "red_chest.png"], 4 * size, 4 * size);

      // new way: animate on shader: 2 frames , X offset is 32 , "red_chest" is exactly 34 pixels right in the atlas
      tilemap.tile(textures["chest.png"], 4 * size, 4 * size).tileAnimX(34, 2);

      // button does not appear in the atlas, but tilemap wont surrender, it will create second layer for special for buttons
      // buttons will appear above everything
      tilemap.tile(buttonTexture, 6 * size, 2 * size);
      // rotations:
      // @pixi/tilemap v5 はテクスチャの rotate を見ないので、tile の options で rotate を渡す。
      // rotate % 4 が 2 のとき（90 度回転）はタイルの幅と高さを入れ替える
      const origTex = textures["chest.png"];
      for (let i = 0; i < 8; i++) {
          const rotate = i * 2;
          const swap = rotate % 4 == 2;
          tilemap.tile(origTex, i % 4 * size, (i >> 2) * size + 5 * size, {
              rotate,
              tileWidth: swap ? origTex.orig.height : origTex.orig.width,
              tileHeight: swap ? origTex.orig.width : origTex.orig.height
          });
      }
    }
  },
  components: {},
  computed: {},
  props: []
})
</script>