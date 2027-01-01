<template>
  <div class="stamina" :class="{ burnout: stamina.burnout, low: remaining < 1 }">
    <div class="label">
      <svg width="16" height="20" viewBox="0 0 8 10" shape-rendering="crispEdges" aria-hidden="true">
        <path fill="currentColor" d="M3 0h5L5 4h3l-6 6 1-4H0z"/>
        <path fill="#fffbe0" d="M3 0h2L2 5H1z"/>
      </svg>
      <b>{{ stamina.burnout ? 'BURNOUT' : 'STAMINA' }}</b>
      <span v-if="locked" class="locked">回復停止</span>
      <span v-else-if="stamina.burnout">移動のみ</span>
      <strong>{{ display }} <small>/ {{ segments }}</small></strong>
    </div>
    <div class="bar" role="meter" aria-label="スタミナ" aria-valuemin="0" :aria-valuemax="segments"
         :aria-valuenow="display" :aria-valuetext="(stamina.burnout ? 'バーンアウト中、移動のみ ' : '') + display + '目盛り'">
      <div v-for="n in segments" :key="n" class="segment">
        <i :style="{ width: Math.min(1, Math.max(0, remaining - n + 1)) * 100 + '%' }"></i>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, PropType } from '@vue/composition-api'
import { Stamina, STAMINA_PER_SEGMENT, STAMINA_SEGMENTS } from '../system/Stamina'

export default defineComponent({
  props: {
    stamina: { type: Object as PropType<Stamina>, required: true },
    locked: { type: Boolean, required: true }
  },
  setup (props) {
    const remaining = computed(() => props.stamina.points / STAMINA_PER_SEGMENT)
    // 四捨五入で満タンや次の目盛りを先に表示しない
    const display = computed(() => (Math.floor(remaining.value * 10) / 10).toFixed(1))
    return { segments: STAMINA_SEGMENTS, remaining, display }
  }
})
</script>

<style scoped lang="scss">
.stamina {
  margin-top: 10px;
  color: #74ffe0;
}
.label {
  display: flex;
  align-items: center;
  gap: 6px;
  font: bold 18px/1 'Courier New', monospace;
  letter-spacing: 1px;
  span { font: bold 12px sans-serif; }
  .locked { color: #ffbb63; }
  strong { margin-left: auto; color: #fff7dc; font-size: 20px; letter-spacing: 0; }
  small { font-size: 16px; color: #cbd5ef; }
}
.bar {
  display: flex;
  gap: 4px;
  margin-top: 6px;
  padding: 3px;
  background: #060920;
  box-shadow: 0 0 0 2px currentColor, 0 2px 0 2px #11718a, 0 0 0 4px #06071a;
}
.segment {
  flex: 1;
  height: 12px;
  background: #273450;
  i {
    display: block;
    height: 100%;
    background: linear-gradient(#ccfff2 18%, #51f8c7 18%, #51f8c7 46%, #19ccad 46%, #19ccad 80%, #0b848e 80%);
  }
}
.low, .burnout {
  color: #ffbb63;
  .bar { box-shadow: 0 0 0 2px currentColor, 0 2px 0 2px #98384b, 0 0 0 4px #06071a; }
  .segment i { background: linear-gradient(#fff2b3 18%, #ffbf57 18%, #ffbf57 46%, #ed753f 46%, #ed753f 80%, #b13b3a 80%); }
}
.burnout {
  color: #ff8966;
  .segment { background: repeating-linear-gradient(-45deg, #3f273c 0 4px, #271c33 4px 8px); }
}
</style>
