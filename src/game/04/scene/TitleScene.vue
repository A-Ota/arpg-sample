<style scoped lang="scss">
.title {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  width: 640px;
  height: 480px;
  background: #002200;
  color: #ffffff;
  > h1 {
    margin: 0;
  }
}
</style>
<template>
  <div class="title">
    <h1>タイトル</h1>
    <button @click="onClickStart">スタート</button>
  </div>
</template>
<script lang="ts">
import { defineComponent, onMounted } from '@vue/composition-api'
import { changeScene, openCurtain, resetSession } from './Scene'

export default defineComponent({
  setup () {
    onMounted(() => {
      openCurtain()
    })
    const onClickStart = () => {
      resetSession()
      changeScene('select')
    }
    return {
      onClickStart
    }
  }
})
</script>
