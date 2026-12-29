<template>
  <CampPanel>
    <section class="select">
      <h2>ステージ選択</h2>
      <button v-for="stage in stages" :key="stage.id" @click="onClickStage(stage.id)">
        <svg viewBox="0 0 24 24" width="42" height="42" aria-hidden="true">
          <g v-if="stage.map === 'forest'">
            <path fill="#c68048" d="M10 14h4v8h-4z"/>
            <path fill="#47ad78" d="M11 2h2v3h2v3h2v3h-2v1h3v3h2v3H4v-3h2v-3h3v-1H7V8h2V5h2z"/>
            <path fill="#a6ec8c" d="M11 2h2v3h-2zm-2 3h2v3H9zm-2 3h2v3H7zM6 12h3v3H6zm-2 3h2v3H4z"/>
          </g>
          <g v-else-if="stage.map === 'sewers'">
            <path fill="#9eb6db" d="M2 18V8h2V6h3V4h10v2h3v2h2v10h-5v-8h-2V8H9v2H7v8z"/>
            <path stroke="#496c88" d="M12 4v4M2 12h5m10 0h5M2 16h5m10 0h5"/>
            <path fill="#62cbdb" d="M2 19h5v-2h6v2h4v-2h5v4H2z"/>
          </g>
          <g v-else>
            <path fill="#ad7842" d="M10 14h4v8h-4z"/>
            <circle cx="12" cy="10" r="9" fill="#fff1c9"/>
            <circle cx="12" cy="10" r="6" fill="none" stroke="#ed725e" stroke-width="2.8"/>
            <circle cx="12" cy="10" r="2" fill="#ed725e"/>
          </g>
        </svg>
        <span>{{ stage.name }}<small>クリア報酬 {{ stage.reward }} G</small></span>
        <span class="arrow" aria-hidden="true">›</span>
      </button>
    </section>
    <template #hint>
      <span>移動 I・J・K・L</span>
      <span>必殺技（強化で解放） Space ＋ 割り当てキー</span>
      <button type="button" class="debug-max" :disabled="allMax" @click="onMax">
        DEBUG {{ allMax ? '全行動MAX済み' : '全行動をMAXに' }}
      </button>
    </template>
  </CampPanel>
</template>
<script lang="ts">
import { computed, defineComponent } from '@vue/composition-api'
import { ACTION_CATALOG, ACTION_IDS, maxOutActions } from '../action/Loadout'
import CampPanel from './CampPanel.vue'
import { STAGES, changeScene, session } from './Scene'

export default defineComponent({
  components: { CampPanel },
  setup () {
    return {
      stages: STAGES,
      allMax: computed(() => ACTION_IDS.every(id => session.loadout.levels[id] === ACTION_CATALOG[id].levels.length)),
      onMax: () => maxOutActions(session.loadout),
      onClickStage: (stageId: number) => changeScene('stage', stageId)
    }
  }
})
</script>
<style scoped lang="scss">
h2 { font-size: 16px; margin: 0; line-height: 55px; }
.select button {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 0 15px;
  height: 128px;
  margin-bottom: 16px;
  background: #163e36;
  border: 1px solid #477568;
  border-radius: 8px;
  color: inherit;
  font: bold 16px sans-serif;
  text-align: left;
  cursor: pointer;
  &:hover, &:focus-visible { background: #215447; border-color: #a6eed0; }
}
.debug-max {
  margin-left: auto;
  padding: 5px 10px;
  border: 1px dashed #b49a60;
  border-radius: 6px;
  color: #ffdc80;
  background: transparent;
  font: bold 12px sans-serif;
  cursor: pointer;
  &:enabled:hover, &:focus-visible { background: #215447; border-color: #ffdc80; }
  &:disabled { cursor: default; border-color: transparent; color: #b3cec7; }
}
small { display: block; margin-top: 4px; color: #ffdc80; font: 12px sans-serif; }
.arrow { color: #a6eed0; font-size: 23px; margin-left: auto; }
</style>
