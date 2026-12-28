<style scoped lang="scss">
.stage {
  position: relative;
  width: 640px;
  height: 480px;
}
.debug-buttons {
  position: absolute;
  top: 8px;
  right: 8px;
}
</style>
<template>
  <div class="stage">
    <div ref="pixiArea"></div>
    <!-- ステージの終了条件ができるまでの仮のボタン -->
    <div class="debug-buttons">
      <button @click="onClear">クリア</button>
      <button @click="onGameOver">ゲームオーバー</button>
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
      // クリア演出が終わったらリザルトへ
      stage = new Stage(app, inputManager, props.id, onClear, equipActions(session.loadout));
      (window as any).app = app
      await stage.start()
      if (destroyed) {
        return
      }
      // 読み込みが終わってから幕を開ける
      openCurtain()
    })
    // クリア演出と手動クリアが重なっても報酬は一度だけ
    let ended = false
    const onClear = () => {
      if (ended || destroyed) return
      ended = true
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
      if (ended || destroyed) return
      ended = true
      session.result = 'gameOver'
      changeScene('result')
    }
    return {
      pixiArea,
      onClear,
      onGameOver
    }
  }
})
</script>
