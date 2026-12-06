
<style lang="scss">
.transition-canvas-root {
  pointer-events: none;
}
</style>
<template>
  <canvas class="transition-canvas-root" ref="canvasRef" style="width: 100%; height: 100%;" />
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref, watch } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { TransitionObject, preloadAsync } from '@/stages/016/Overlay'
import { createNamespacedHelpers } from 'vuex-composition-helpers'
import { STAGE_016_TRANSITION_STATE } from '@/store/stages/mutation-types'
const { useGetters: useStagesGetters } = createNamespacedHelpers('stages')

export default defineComponent({
  props: {
  },
  setup (props, context) {
    const { stage016TransitionState } = useStagesGetters([STAGE_016_TRANSITION_STATE])
    const canvasRef = ref<HTMLCanvasElement | null>(null)
    let app: PIXI.Application | null = null
    let transition: TransitionObject | null = null
    let tmpDelta = 0
    // init の完了前にアンマウントされた場合に備え、フラグで後続処理を止める
    let destroyed = false
    // v8 の ticker コールバックは Ticker を受け取るので、deltaTime を使う
    const update = (ticker: PIXI.Ticker) => {
      if (transition == null) {
        return
      }
      tmpDelta += ticker.deltaTime
      if (tmpDelta >= 1) {
        tmpDelta = (tmpDelta - 1) % 1
        transition.update()
      }
    }
    onMounted(async () => {
      await preloadAsync()
      const canvas = canvasRef.value
      if (destroyed || canvas == null || canvas.parentElement == null) {
        return
      }
      const rect = canvas.parentElement.getBoundingClientRect()
      // 既存の canvas を使うので createPixiApp は使わない。v5 と同じく resolution は既定（1）のまま
      const newApp = new PIXI.Application()
      await newApp.init({
        width: rect.width,
        height: rect.height,
        canvas,
        backgroundAlpha: 0,
        preference: 'webgl'
      })
      if (destroyed) {
        newApp.destroy(true, { children: true })
        return
      }
      app = newApp
      transition = new TransitionObject(app.renderer, rect.width, rect.height)
    })
    onUnmounted(() => {
      destroyed = true
      PIXI.Ticker.shared.remove(update)
      if (app != null) {
        // WebGL コンテキストの破棄（WEBGL_lose_context）は v8 の renderer.destroy が行う
        // transition はステージから外れている場合があるので、個別に破棄する
        if (transition != null && transition.parent == null) {
          transition.destroy({ children: true })
        }
        app.destroy(true, {
          children: true
        })
        app = null
        transition = null
      }
    })
    watch(() => [stage016TransitionState.value],
      ([newTransitionState]: Array<any>, [oldTransitionState]: Array<any>) => {
        console.log(newTransitionState)
        if (app == null || transition == null) {
          return
        }
        if (!oldTransitionState.state && newTransitionState.state) {
          app.stage.addChild(transition)
          PIXI.Ticker.shared.add(update)
          transition.start(newTransitionState.resolve)
        } else if (oldTransitionState.state && !newTransitionState.state) {
          transition.finish(() => {
            if (app == null || transition == null) {
              return
            }
            app.stage.removeChild(transition)
            PIXI.Ticker.shared.remove(update)
          })
        }
      }
    )
    return {
      canvasRef
    }
  }
})
</script>
