<style scoped lang="scss">
.overlay {
  pointer-events: none;
}
</style>
<template>
  <canvas class="overlay" ref="canvasRef" />
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { Transition, preloadAsync } from './Transition'
import { setTransition } from './Scene'

// シーンの上に重ねる幕。シーンが切り替わっても作り直さないよう、ルートの View.vue に置く
export default defineComponent({
  props: {
    width: { type: Number, required: true },
    height: { type: Number, required: true }
  },
  setup (props) {
    const canvasRef = ref<HTMLCanvasElement | null>(null)
    let app: PIXI.Application | null = null
    let transition: Transition | null = null
    // init や読み込みの完了前にアンマウントされた場合に備え、フラグで後続処理を止める
    let destroyed = false
    const update = (ticker: PIXI.Ticker) => {
      transition!.update(ticker.deltaTime)
    }
    onMounted(async () => {
      await preloadAsync()
      if (destroyed) {
        return
      }
      const newApp = new PIXI.Application()
      await newApp.init({
        width: props.width,
        height: props.height,
        canvas: canvasRef.value!,
        backgroundAlpha: 0,
        preference: 'webgl'
      })
      if (destroyed) {
        newApp.destroy(true, { children: true })
        return
      }
      app = newApp
      transition = new Transition(app.renderer, props.width, props.height)
      app.stage.addChild(transition)
      app.ticker.add(update)
      setTransition(transition)
    })
    onUnmounted(() => {
      destroyed = true
      setTransition(null)
      app?.destroy(true, { children: true })
      app = null
      transition = null
    })
    return {
      canvasRef
    }
  }
})
</script>
