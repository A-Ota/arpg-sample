<template>
  <div ref="pixiArea"></div>
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { createPixiApp } from '@/common/createPixiApp'
import useInputManager from './useInputManager'
import { Game } from './Game'

export default defineComponent({
  setup () {
    const pixiArea = ref<HTMLElement>()
    // キー入力の登録と解除は Vue のライフサイクルに合わせるため View 側で作る
    const inputManager = useInputManager()
    let game: Game | null = null
    // アンマウント時に Pixi アプリを片付ける。
    // init や読み込みの完了前に離れた場合に備え、フラグで後続処理を止める。
    let destroyed = false
    let pixiApp: PIXI.Application | null = null
    onUnmounted(() => {
      destroyed = true
      game?.dispose()
      game = null
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })
    onMounted(async () => {
      // ドット絵をぼかさずに拡大する（テクスチャは nearest、解像度は devicePixelRatio）
      const app = await createPixiApp(pixiArea.value!, {
        width: 640,
        height: 480,
        preserveDrawingBuffer: true,
        backgroundColor: 0x004400
      })
      if (destroyed) {
        app.destroy(true, { children: true })
        return
      }
      pixiApp = app
      await Game.loadResources()
      if (destroyed) {
        return
      }
      game = new Game(app, inputManager);
      (window as any).app = app
    })
    return {
      pixiArea
    }
  }
})
</script>
