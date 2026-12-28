<style scoped lang="scss">
.stage {
  position: relative;
  width: 640px;
  height: 480px;
}
.stage-buttons {
  position: absolute;
  top: 8px;
  right: 8px;
}
</style>
<template>
  <div class="stage">
    <div ref="pixiArea"></div>
    <div class="stage-buttons">
      <button @click="onClear">クリア</button>
      <button @click="onGameOver">ゲームオーバー</button>
      <button type="button" :disabled="!ready || ended" @click="onRetry">リトライ</button>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { createPixiApp } from '@/common/createPixiApp'
import useInputManager from '../useInputManager'
import { changeScene, openCurtain, session, STAGES } from './Scene'
import { equipActions } from '../action/Loadout'
import { Stage } from '../stage/Stage'

export default defineComponent({
  props: {
    // ルートの :id。文字列で渡ってくる
    id: { type: String, required: true }
  },
  setup (props) {
    const pixiArea = ref<HTMLElement>()
    const ready = ref(false)
    const ended = ref(false)
    // キー入力の登録と解除は Vue のライフサイクルに合わせるため View 側で作る
    const inputManager = useInputManager()
    let stage: Stage | null = null
    // アンマウント時に Pixi アプリを片付ける。
    // init や読み込みの完了前に離れた場合に備え、フラグで後続処理を止める。
    let destroyed = false
    let pixiApp: PIXI.Application | null = null
    // destroy(true) は Pixi 全体で共有するプール（Batcher の Batch など）まで解放し、
    // 動き続けている Overlay の描画が壊れるので、removeView だけを指定する
    const destroyOptions: PIXI.RendererDestroyOptions = { removeView: true }
    onUnmounted(() => {
      destroyed = true
      stage?.dispose()
      stage = null
      pixiApp?.destroy(destroyOptions, { children: true })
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
        app.destroy(destroyOptions, { children: true })
        return
      }
      pixiApp = app
      ;(window as any).app = app
      await startStage(app)
    })
    const startStage = async (app: PIXI.Application) => {
      // クリア演出が終わったらリザルトへ
      stage = new Stage(app, inputManager, props.id, onClear, equipActions(session.loadout))
      await stage.start()
      if (destroyed) {
        return
      }
      // 読み込みが終わってから幕を開ける
      openCurtain()
      ready.value = true
    }
    const onRetry = async () => {
      if (!ready.value || ended.value || destroyed || !pixiApp) return
      ready.value = false
      stage?.dispose()
      await startStage(pixiApp)
    }
    // クリア演出と手動クリアが重なっても報酬は一度だけ
    const onClear = () => {
      if (!ready.value || ended.value || destroyed) return
      ended.value = true
      session.gold += (STAGES.find(stage => stage.id === Number(props.id)) ?? STAGES[0]).reward
      session.currentStage = session.currentStage + 1
      if (session.currentStage > 3) {
        session.result = 'clear'
        changeScene('result')
      } else {
        changeScene('camp')
      }
    }
    const onGameOver = () => {
      if (!ready.value || ended.value || destroyed) return
      ended.value = true
      session.result = 'gameOver'
      changeScene('result')
    }
    return {
      pixiArea,
      ready,
      ended,
      onRetry,
      onClear,
      onGameOver
    }
  }
})
</script>
