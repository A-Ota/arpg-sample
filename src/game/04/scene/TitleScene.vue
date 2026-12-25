<style scoped lang="scss">
.title {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 640px;
  height: 480px;
  background: #092823;
  color: #ffffff;
  font-family: sans-serif;
  > h1 {
    margin: 0 0 16px;
  }
  > button {
    width: 200px;
    padding: 10px;
    border: 1px solid #548379;
    border-radius: 6px;
    background: #163e36;
    color: inherit;
    font: bold 16px sans-serif;
    cursor: pointer;
    &:hover, &:focus-visible {
      background: #a6eed0;
      color: #092823;
    }
  }
}
</style>
<template>
  <div class="title">
    <h1>タイトル</h1>
    <button @click="onClickStart">スタート</button>
    <button @click="onClickController">コントローラー</button>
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
      changeScene('camp')
    }
    return {
      onClickStart,
      onClickController: () => changeScene('controller')
    }
  }
})
</script>
