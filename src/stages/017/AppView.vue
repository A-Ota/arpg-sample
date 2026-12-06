<style lang="scss">
.app-root {
  position: relative;
  width: 640px;
  height: 480px;
  >.message-window {
    position: absolute;
    bottom: 8px;
    left: 0;
    right: 0;
    margin: auto;
  }
}
</style>
<template>
  <div class="app-root">
    <GameArea @onEvent="handleEvent" />
    <MessageWindow
      class="message-window"
      v-if="messageInfos != null"
      :messageInfos="messageInfos"
      @complete="messageInfos = null"
    />
  </div>
</template>

<script lang="ts">
import { defineComponent, onMounted, onUnmounted, reactive, ref, toRefs } from '@vue/composition-api'
import * as PIXI from "pixi.js"
import MessageWindow, { MessageInfo } from './MessageWindow.vue'
import GameArea from './GameArea.vue'
import { Event } from './Util'
import InputManager from '../014/InputManager';

interface StateType {
  messageInfos: MessageInfo[] | null;
} 

export default defineComponent({
  props: {
  },
  components: {
    GameArea,
    MessageWindow
  },
  setup (props: any, context: any) {
    PIXI.Ticker.shared.maxFPS = 60
    PIXI.Ticker.shared.minFPS = 60
    // キー入力管理
    const inputManager = (window as any).inputManager = new InputManager()
    const onKeyDown = (event: KeyboardEvent) => {
      inputManager.onKeyDown(event.keyCode)
    }
    const onKeyUp = (event: KeyboardEvent) => {
      inputManager.onKeyUp(event.keyCode)
    }
    window.onkeydown = onKeyDown
    window.onkeyup = onKeyUp
    // state
    const state = reactive<StateType>({
      messageInfos: null
    })
    // 毎フレーム 'update' イベントを送り、受け手（GameArea / MessageWindow）の処理後に入力のターンを終える
    const updateEvent = new CustomEvent('update')
    const tick = () => {
      dispatchEvent(updateEvent)
      inputManager.endTurn()
    }
    onMounted(() => {
      PIXI.Ticker.shared.add(tick)
    })
    // 再訪時に tick やキー入力が重複して登録されないよう、ルートを離れるときに外す
    onUnmounted(() => {
      PIXI.Ticker.shared.remove(tick)
      window.onkeydown = null
      window.onkeyup = null
    })
    const handleEvent = (event: Event) => {
      if (event.type === 'message') {
        state.messageInfos = event.messages.map((text: string) => ({ text }))
      }
    }
    return {
      ...toRefs(state),
      handleEvent
    }
  }
})
</script>