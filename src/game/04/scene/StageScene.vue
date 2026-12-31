<style scoped lang="scss">
.stage {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 20px;
  padding: 20px;
  height: 100%;
  box-sizing: border-box;
  background: repeating-linear-gradient(135deg, #141833 0 3px, #0c1026 3px 6px);
}
.field { line-height: 0; }
.survival {
  position: absolute;
  top: 16px;
  left: 18px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  color: #ffdf8f;
  background: #101430e6;
  box-shadow: 0 0 0 2px #eac27a, 0 0 0 4px #100c23;
  font: bold 14px sans-serif;
  text-shadow: 0 2px #05051a;
  pointer-events: none;
  b {
    min-width: 2ch;
    text-align: center;
    color: #fff7dc;
    font: 900 28px/1 'Courier New', monospace;
  }
  &.last b { color: #ff9478; }
}
.stage-buttons {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  gap: 4px;
  opacity: .65;
  &:hover, &:focus-within { opacity: 1; }
  button {
    cursor: pointer;
    color: #fff;
    font: 12px sans-serif;
    padding: 4px 8px;
    border: 1px solid #b6bed4;
    background: #101430;
    &:enabled:hover, &:focus-visible { background: #354373; }
    &:disabled { opacity: .55; }
  }
}
</style>
<template>
  <div class="stage">
    <HudFrame>
      <div class="field" ref="pixiArea"></div>
      <div v-if="battle && battle.survivalCount != null" class="survival" role="timer"
           :class="{ last: battle.survivalCount <= 10 }">
        <svg viewBox="0 0 10 12" width="20" height="24" shape-rendering="crispEdges" aria-hidden="true">
          <path fill="currentColor" d="M0 0h10v2H0zM0 10h10v2H0z"/>
          <path fill="#fff7dc" d="M1 2h8v2H8v1H7v2h1v1h1v2H1V8h1V7h1V5H2V4H1z"/>
          <path fill="#bc7438" d="M3 3h4v1H6v1H4V4H3zM4 7h2v1h1v1H3V8h1z"/>
        </svg>
        残り <b>{{ battle.survivalCount }}</b> 秒
      </div>
      <div class="stage-buttons" role="group" aria-label="デバッグ操作">
        <button :disabled="!ready || ended" @click="onClear">クリア</button>
        <button :disabled="!ready || ended" @click="onGameOver">ゲームオーバー</button>
        <button :disabled="!ready || ended" title="リトライ (F5)" aria-keyshortcuts="F5" @click="onRetry">リトライ</button>
      </div>
    </HudFrame>
    <HudFrame>
      <StageHud v-if="battle" :battle="battle" :loadout="session.loadout" />
    </HudFrame>
  </div>
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { createPixiApp } from '@/common/createPixiApp'
import useInputManager from '../useInputManager'
import { changeScene, openCurtain, session, STAGES } from './Scene'
import { equipActions } from '../action/Loadout'
import StageHud from './StageHud.vue'
import HudFrame from './HudFrame.vue'
import { FIELD_HEIGHT, FIELD_WIDTH } from '../stage/Field'
import { BattleStatus, Stage } from '../stage/Stage'
import { stopStageSounds } from '../stage/StageSounds'

export default defineComponent({
  components: { HudFrame, StageHud },
  props: {
    // ルートの :id。文字列で渡ってくる
    id: { type: String, required: true }
  },
  setup (props) {
    const pixiArea = ref<HTMLElement>()
    const battle = ref<BattleStatus | null>(null)
    const ready = ref(false)
    const ended = ref(false)
    // キー入力の登録と解除は Vue のライフサイクルに合わせるため View 側で作る
    const inputManager = useInputManager(() => onRetry())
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
        width: FIELD_WIDTH,
        height: FIELD_HEIGHT,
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
      battle.value = stage.battle
      // 読み込みが終わってから幕を開ける
      openCurtain()
      ready.value = true
    }
    const onRetry = async () => {
      if (!ready.value || ended.value || destroyed || !pixiApp) return
      ready.value = false
      stopStageSounds()
      stage?.dispose()
      await startStage(pixiApp)
    }
    // クリア演出と手動クリアが重なっても報酬は一度だけ
    const onClear = () => {
      if (!ready.value || ended.value || destroyed) return
      ended.value = true
      stage?.markCleared()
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
      battle,
      session,
      ready,
      ended,
      onRetry,
      onClear,
      onGameOver
    }
  }
})
</script>
