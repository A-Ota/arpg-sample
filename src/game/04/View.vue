<style scoped lang="scss">
.root {
  position: relative;
  width: 640px;
  height: 480px;
  > .overlay {
    position: absolute;
    top: 0;
    left: 0;
  }
}
</style>
<template>
  <div class="root">
    <router-view />
    <Overlay class="overlay" :width="640" :height="480" />
  </div>
</template>
<script lang="ts">
import { defineComponent } from '@vue/composition-api'
import Overlay from './scene/Overlay.vue'

// 各シーンは子ルート（src/router/index.ts）。幕の Overlay はシーンをまたいで残す
export default defineComponent({
  components: {
    Overlay
  }
})
</script>
