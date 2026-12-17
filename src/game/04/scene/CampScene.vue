<style scoped lang="scss">
.select {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  width: 640px;
  height: 480px;
  background: #002244;
  color: #ffffff;
  > h1 {
    margin: 0;
  }
  > ul {
    margin: 0;
    padding: 0;
    list-style: none;
    > li {
      margin: 8px 0;
    }
  }
}
</style>
<template>
  <div class="select">
    <div>{{ session.currentStage }} 階</div>
    <h1>ステージ選択</h1>
    <div>所持金: {{ session.gold }} G</div>
    <ul>
      <li v-for="stage in stages" :key="stage.id">
        <button @click="onClickStage(stage.id)">
          {{ stage.name }}
        </button>
      </li>
    </ul>
    <button @click="onClickShop">ショップ</button>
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
      stages: STAGES,
      onClickStage: (stageId: number) => {
        changeScene('stage', stageId)
      },
      onClickShop: () => changeScene('shop')
    }
  }
})
</script>
