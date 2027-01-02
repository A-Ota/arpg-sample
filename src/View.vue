<style scoped lang="scss">
.viewport {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  overflow: hidden;
  background: #08091a;
}
.root {
  position: relative;
  flex: none;
  > .overlay {
    position: absolute;
    top: 0;
    left: 0;
  }
}
</style>
<template>
  <div class="viewport">
    <div class="root" :style="{ width: width + 'px', height: height + 'px', transform: 'scale(' + scale + ')' }">
      <router-view :key="$route.path" />
      <Overlay class="overlay" :width="width" :height="height" />
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref, watch } from '@vue/composition-api'
import { loadDebugLoadout, saveDebugLoadout } from './action/DebugLoadout'
import Overlay from './scene/Overlay.vue'
import { session } from './scene/Scene'
import { resumeStageAudio, stopStageSounds } from './stage/StageSounds'

// 各シーンは子ルート（src/router/index.ts）。幕の Overlay はシーンをまたいで残す
export default defineComponent({
  components: {
    Overlay
  },
  setup () {
    const width = 1280
    const height = 720
    const scale = ref(1)
    const resize = () => {
      scale.value = Math.min(1, window.innerWidth / width, window.innerHeight / height)
    }
    onMounted(() => {
      resize()
      window.addEventListener('resize', resize)
      window.addEventListener('keydown', resumeStageAudio)
    })
    onUnmounted(() => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', resumeStageAudio)
      stopStageSounds()
    })
    // ホットリロード後もステージの生成前に装備を戻す。タイトルからの再スタートも保存対象。
    if (process.env.NODE_ENV === 'development') {
      const saved = loadDebugLoadout()
      if (saved) session.loadout = saved
      watch(() => session.loadout, saveDebugLoadout, { deep: true })
    }
    return { width, height, scale }
  }
})
</script>
