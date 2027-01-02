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
          <g v-else>
            <path fill="#9eb6db" d="M2 18V8h2V6h3V4h10v2h3v2h2v10h-5v-8h-2V8H9v2H7v8z"/>
            <path stroke="#496c88" d="M12 4v4M2 12h5m10 0h5M2 16h5m10 0h5"/>
            <path fill="#62cbdb" d="M2 19h5v-2h6v2h4v-2h5v4H2z"/>
          </g>
        </svg>
        <span>{{ stage.name }}<small>クリア報酬 {{ stage.reward }} G</small></span>
        <span class="arrow" aria-hidden="true">›</span>
      </button>
      <h2>トレーニング <small>{{ survivalCount }}秒間生き残ろう</small></h2>
      <div class="training">
        <button v-for="map in trainingMaps" :key="map.id" @click="onClickStage(map.id)">
          <svg viewBox="0 0 48 44" width="60" height="55" aria-hidden="true">
            <rect x="1" y="1" width="46" height="42" rx="3" fill="#dce8f5" stroke="#7693c4" stroke-width="2"/>
            <g fill="none" stroke="#e95852" stroke-width="2">
              <path v-if="map.no === '00'" d="M24 0V22H48"/>
              <g v-else-if="map.no === '03'">
                <path d="M0 22H48M24 0V44"/>
                <path fill="#142a49" stroke="none" d="M30 5h4v8h12v4H30z"/>
                <path fill="#809de7" stroke="#4563ae" d="M8 27h11v10h-4v-5H8z"/>
              </g>
              <g v-else>
                <path d="M0 14H6V36H24V8H42V30H48"/>
                <path v-if="map.no === '01'" fill="#809de7" stroke="#4563ae" d="M11 2h5v27h-5zM32 15h5v27h-5z"/>
                <path v-else fill="#142a49" stroke="none" d="M10 2h7v28h-7zM31 14h7v28h-7z"/>
              </g>
              <circle cx="24" cy="22" r="3" fill="#fff"/>
            </g>
          </svg>
          <span>{{ map.no }} {{ map.name }}<small>{{ map.hint }}</small></span>
          <span class="arrow" aria-hidden="true">›</span>
        </button>
      </div>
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
import { SURVIVAL_COUNT, TRAINING_MAPS } from '../stage/master/TrainingMaps'
import CampPanel from './CampPanel.vue'
import { STAGES, changeScene, session } from './Scene'

export default defineComponent({
  components: { CampPanel },
  setup () {
    return {
      stages: STAGES.filter(stage => stage.map !== 'training'),
      trainingMaps: TRAINING_MAPS,
      survivalCount: SURVIVAL_COUNT,
      allMax: computed(() => ACTION_IDS.every(id => session.loadout.levels[id] === ACTION_CATALOG[id].levels.length)),
      onMax: () => maxOutActions(session.loadout),
      onClickStage: (stageId: number) => changeScene('stage', stageId)
    }
  }
})
</script>
<style scoped lang="scss">
h2 { font-size: 16px; margin: 0; line-height: 55px; }
h2 small { display: inline; margin-left: 10px; }
.select > button + button { margin-top: 12px; }
.select button {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 0 15px;
  height: 93px;
  background: #163e36;
  border: 1px solid #477568;
  border-radius: 8px;
  color: inherit;
  font: bold 16px sans-serif;
  text-align: left;
  cursor: pointer;
  &:hover, &:focus-visible { background: #215447; border-color: #a6eed0; }
}
.training {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  small { color: #b3cec7; }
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
