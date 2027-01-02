<template>
  <section class="frames" aria-label="フレーム情報">
    <div class="status">
      <span :class="{ paused: info.paused }">{{ info.paused ? '一時停止' : info.slow ? 'スロー ×0.2' : '再生中' }}</span>
      <b>{{ info.frame }} F</b>
    </div>
    <div class="motion">
      <strong>{{ action ? action.label : '行動なし' }}</strong>
      <b>{{ action ? action.motion : '—' }}<small v-if="action && action.total"> / {{ action.total }}</small> F</b>
    </div>
    <div class="track">
      <i v-if="action && action.total" :style="{ width: (100 * action.motion / action.total) + '%' }"></i>
    </div>
    <dl>
      <dt>武器コマ</dt><dd>{{ (action && action.sprite) || '—' }}</dd>
      <dt>近接判定</dt><dd :class="{ active: action && action.circles }">{{ action ? action.circles : 0 }} 個</dd>
      <dt>{{ action && action.charging ? '発動停止' : 'ヒットストップ' }}</dt>
      <dd :class="{ active: info.hitStop }">{{ info.hitStop }} F</dd>
      <dt>命中</dt><dd :class="{ active: action && action.hit }">{{ action && action.hit ? 'あり' : 'なし' }}</dd>
      <dt>キャンセル受付</dt><dd :class="{ active: action && action.cancelable }">{{ action && action.cancelable ? '可' : '不可' }}</dd>
    </dl>
    <footer>
      <kbd>F3</kbd> {{ info.paused ? '再開' : '一時停止' }}
      <template v-if="info.paused"><kbd>F4</kbd> 1F 進む</template>
      <template v-else><kbd>F1</kbd> 装備表示に戻る</template>
    </footer>
  </section>
</template>
<script lang="ts">
import { computed, defineComponent, PropType } from '@vue/composition-api'
import type { FrameInfo } from '../stage/Stage'

export default defineComponent({
  props: { info: { type: Object as PropType<FrameInfo>, required: true } },
  setup (props) {
    return { action: computed(() => props.info.action) }
  }
})
</script>
<style scoped lang="scss">
.frames {
  box-sizing: border-box;
  height: 100%;
  padding: 12px 18px;
  background: #0b0f2b;
  box-shadow: inset 0 0 0 2px #594a44, inset 0 0 0 4px #07091c;
  color: #c9d2ed;
  font-size: 14px;
}
.status, .motion, footer { display: flex; align-items: center; justify-content: space-between; }
.status { color: #8fffe6; }
.paused, strong, kbd { color: #ffdb83; }
.motion { margin: 10px 0 6px; font-size: 17px; }
b, dd, kbd { font: bold 17px 'Courier New', monospace; }
.motion b { color: #fff7dc; font-size: 22px; }
small { color: #a6b3d8; font-size: 16px; }
.track {
  background: #273154;
  height: 6px;
  i { display: block; height: 100%; background: #70eced; }
}
dl { display: grid; grid-template-columns: 1fr auto; margin: 10px 0; }
dt, dd { line-height: 32px; border-bottom: 1px solid #20294d; }
dd { text-align: right; margin: 0; color: #fff7dc; }
.active { color: #7affcf; }
footer { justify-content: center; gap: 8px; font-size: 13px; }
kbd { font-size: 14px; background: #222c50; border: 1px solid #67749c; padding: 2px 6px; }
kbd + kbd { margin-left: 16px; }
</style>
