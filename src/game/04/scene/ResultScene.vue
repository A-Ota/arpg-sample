<style scoped lang="scss">
.result {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  width: 640px;
  height: 480px;
  background: #220022;
  color: #ffffff;
  > h1 {
    margin: 0;
  }
}
</style>
<template>
  <div class="result">
    <h1>{{ session.result === 'clear' ? 'ゲームクリア' : 'ゲームオーバー' }}</h1>
    <div>クリアしたステージ: {{ session.clearedStageIds.length }} / {{ stageCount }}</div>
    <div>所持金: {{ session.gold }} G</div>
    <button @click="onClickTitle">タイトルへ</button>
  </div>
</template>
<script lang="ts">
import { defineComponent, onMounted } from '@vue/composition-api'
import { STAGES, changeScene, openCurtain, session } from './Scene'

export default defineComponent({
  setup () {
    onMounted(() => {
      openCurtain()
    })
    return {
      session,
      stageCount: STAGES.length,
      onClickTitle: () => changeScene('title')
    }
  }
})
</script>
