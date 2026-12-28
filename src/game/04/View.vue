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
import { defineComponent, watch } from '@vue/composition-api'
import { loadDebugLoadout, saveDebugLoadout } from './action/DebugLoadout'
import Overlay from './scene/Overlay.vue'
import { session } from './scene/Scene'

// 各シーンは子ルート（src/router/index.ts）。幕の Overlay はシーンをまたいで残す
export default defineComponent({
  components: {
    Overlay
  },
  setup () {
    // ホットリロード後もステージの生成前に装備を戻す。タイトルからの再スタートも保存対象。
    if (process.env.NODE_ENV === 'development') {
      const saved = loadDebugLoadout()
      if (saved) session.loadout = saved
      watch(() => session.loadout, saveDebugLoadout, { deep: true })
    }
  }
})
</script>
