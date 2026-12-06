<style scoped lang="scss">
.root {
  >.canvas {
    max-width: 100%;
    max-height: 100vh;
    vertical-align: bottom;
  }
}
</style>
<template>
  <div class="root">
    <canvas class="canvas" width="1280" height="720" ref="canvasRef"></canvas>
  </div>
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import { ease } from 'pixi-ease'
import * as PIXI from 'pixi.js'
import TitleScene, { MIKAN_TEXTURE_URLS } from './TitleScene'

export default defineComponent({
  props: {
  },
  components: {
  },
  setup () {
    const canvasRef = ref()
    let app: PIXI.Application | null = null
    let destroyed = false
    onMounted(async () => {
      const pixiApp = new PIXI.Application()
      // テンプレートの <canvas> に描く。resolution と scaleMode は移行前と同じく指定しない
      await pixiApp.init({
        canvas: canvasRef.value,
        width: 1280,
        height: 720,
        backgroundAlpha: 0,
        autoStart: true,
        preserveDrawingBuffer: true,
        preference: 'webgl'
      })
      if (destroyed) {
        pixiApp.destroy(false, { children: true })
        return
      }
      app = pixiApp
      app.ticker.maxFPS = 60
      app.ticker.minFPS = 60

      // v8 の Sprite.from(URL) はキャッシュを引くだけなので、シーンを作る前に画像を読み込む
      await PIXI.Assets.load(MIKAN_TEXTURE_URLS)
      if (destroyed) {
        return
      }
      const scene = new TitleScene()
      app.stage.addChild(scene)
      ;(window as any).app = app
    })
    onUnmounted(() => {
      destroyed = true
      // 繰り返しのアニメーション（タイムアップ表示やスポットライト）を止める
      ease.removeAll()
      if (app != null) {
        // canvas は Vue が管理するので残す。StageScene は destroy で共有 ticker から外れる
        app.destroy(false, { children: true })
        app = null
      }
      if ((window as any).app != null) {
        delete (window as any).app
      }
    })
    return {
      canvasRef
    }
  }
})
</script>
