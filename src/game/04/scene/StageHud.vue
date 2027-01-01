<template>
  <aside class="hud">
    <section v-if="battle.player" class="player">
      <div class="life">
        <div class="readout">
          <svg viewBox="0 0 13 12" width="39" height="36" shape-rendering="crispEdges" aria-hidden="true">
            <path fill="#8c173e" d="M0 2h2V0h3v1h1v1h1V1h1V0h3v2h2v4L7 12H6L0 6z"/>
            <path fill="#ff4759" d="M0 2h2V0h3v1h1v1h1V1h1V0h3v2h1v3l-6 6-6-6z"/>
            <path fill="#ff8580" d="M1 2h1V1h3v1H3v1H2v2H1zm7-1h3v1H8z"/>
            <path fill="#fff4c2" d="M2 2h2v1H3v1H2z"/>
          </svg>
          <b>HP</b>
          <span>{{ battle.player.hp }} <small>/ {{ battle.player.maxHp }}</small></span>
        </div>
        <div class="meter" role="meter" aria-label="プレイヤーのHP"
             :aria-valuenow="battle.player.hp" :aria-valuemax="battle.player.maxHp">
          <i v-for="n in battle.player.maxHp" :key="n" :class="{ full: n <= battle.player.hp }"></i>
        </div>
      </div>
      <div class="portrait alre" aria-hidden="true"></div>
    </section>

    <h2>{{ battle.frameInfo ? 'FRAME DATA' : 'EQUIPMENT' }}</h2>
    <FrameHud v-if="battle.frameInfo" :info="battle.frameInfo" />
    <section v-else class="equipment" aria-label="装備と必殺技">
      <svg class="compass" viewBox="0 0 340 340" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="170" cy="170" r="156"/>
          <circle cx="170" cy="170" r="146" stroke-width="6" stroke-dasharray="2 6"/>
          <circle cx="170" cy="170" r="136"/>
          <path d="M170 14L326 170 170 326 14 170zM60 60h220v220H60z"/>
        </g>
        <path fill="#94704b" d="M130 170l33-7 7-16 7 16 33 7-33 7-7 16-7-16z"/>
        <path fill="#ffdf87" d="M136 170l29-5 5-14 5 14 29 5-29 5-5 14-5-14z"/>
        <path fill="#183774" d="M162 170l8-9 8 9-8 9z"/>
        <path fill="#7ffbff" d="M165 170l5-6 5 6-5 4z"/>
      </svg>
      <div v-for="slot in slots" :key="slot.button" class="slot" :class="slot.button">
        <div class="item" :class="{ ready: slot.unlocked && battle.cooldowns[slot.button] === 0 }">
          <strong>{{ slot.button }}</strong>
          <ActionIcon class="icon" :class="slot.id" :action="slot.id" />
          <span v-if="slot.level" class="level">Lv.{{ slot.level }}</span>
          <div class="name">{{ slot.name }}</div>
        </div>
        <div v-if="slot.unlocked" class="special" role="meter"
             :aria-label="slot.name + 'の必殺技'" :aria-valuemax="cooldown"
             :aria-valuenow="cooldown - battle.cooldowns[slot.button]">
          <span>SP</span>
          <div class="track"><i :style="{ width: (1 - battle.cooldowns[slot.button] / cooldown) * 100 + '%' }"></i></div>
        </div>
        <div v-else-if="slot.specialLevel" class="locked">
          <svg width="12" height="14" viewBox="0 0 6 7" fill="currentColor" aria-hidden="true">
            <path d="M1 1h1V0h2v1h1v2h1v4H0V3h1zm1 0v2h2V1z" fill-rule="evenodd"/>
          </svg>
          SP Lv.{{ slot.specialLevel }}で解放
        </div>
      </div>
    </section>

    <h2>TARGET</h2>
    <section v-for="(target, index) in [battle.targets[0], battle.targets[1]]" :key="index"
             class="target" :class="{ empty: !target }">
      <div class="portrait" :class="target && target.enemy" aria-hidden="true">
        <svg v-if="!target" viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="8"/>
          <path d="M12 0v8m0 8v8M0 12h8m8 0h8"/>
        </svg>
      </div>
      <div class="life">
        <div class="readout">
          <b>{{ target ? enemyNames[target.enemy] : '—' }}<template v-if="target && target.level"> Lv.{{ target.level }}</template></b>
          <span v-if="target">{{ target.hp }} <small>/ {{ target.maxHp }}</small></span>
        </div>
        <div v-if="target" class="meter" role="meter" aria-label="敵のHP"
             :aria-valuenow="target.hp" :aria-valuemax="target.maxHp">
          <i v-for="n in target.maxHp" :key="n" :class="{ full: n <= target.hp }"></i>
        </div>
        <div v-else class="meter"></div>
      </div>
    </section>
  </aside>
</template>

<script lang="ts">
import { computed, defineComponent, PropType } from '@vue/composition-api'
import { ACTION_CATALOG, Loadout } from '../action/Loadout'
import { ACTION_BUTTONS } from '../GamepadSettings'
import { BattleStatus, SPECIAL_COOLDOWN_FRAMES } from '../stage/Stage'
import type { EnemyType } from '../stage/master/StageMasterBase'
import ActionIcon from './ActionIcon.vue'
import FrameHud from './FrameHud.vue'

const enemyNames: Record<EnemyType, string> = { witch: 'ウィッチ', student: '学生', slime: 'スライム', bat: 'コウモリ' }

export default defineComponent({
  components: { ActionIcon, FrameHud },
  props: {
    battle: { type: Object as PropType<BattleStatus>, required: true },
    loadout: { type: Object as PropType<Loadout>, required: true }
  },
  setup (props) {
    const slots = computed(() => ACTION_BUTTONS.map(button => {
      const id = props.loadout.slots[button]
      const level = (id && props.loadout.levels[id]) || 0
      const action = id && ACTION_CATALOG[id]
      const specialLevel = action ? action.levels.findIndex((_, i) => action.build(i + 1).special) + 1 : 0
      return {
        button, id, level, name: action ? action.name : '装備なし',
        specialLevel, unlocked: specialLevel > 0 && level >= specialLevel
      }
    }))
    return { slots, enemyNames, cooldown: SPECIAL_COOLDOWN_FRAMES }
  }
})
</script>

<style scoped lang="scss">
.hud {
  box-sizing: border-box;
  display: grid;
  grid-template-rows: 92px 46px 320px 38px repeat(2, 72px);
  align-items: center;
  align-content: space-between;
  height: 100%;
  padding: 20px 22px;
  background-color: #101430;
  background-image: radial-gradient(ellipse at center, #28366566 0%, #0a0e2466 70%),
    linear-gradient(45deg, #202649 25%, transparent 25%, transparent 75%, #202649 75%),
    linear-gradient(45deg, #202649 25%, transparent 25%, transparent 75%, #202649 75%);
  background-position: center, 0 0, 3px 3px;
  background-size: cover, 6px 6px, 6px 6px;
  box-shadow: inset 0 0 0 6px #141637, inset 0 0 0 8px #624736, inset 0 0 0 10px #080b21;
  color: #fff7dc;
  font: bold 16px/1.2 "Hiragino Kaku Gothic ProN", sans-serif;
  text-shadow: 0 2px #05051a;
}
.player, .target, .readout, h2, .locked, .special {
  display: flex;
  align-items: center;
}
.player, .target { gap: 26px; padding: 0 10px; }
.portrait {
  width: 84px;
  height: 84px;
  display: grid;
  place-items: center;
  background: linear-gradient(#13183d, #374888);
  box-shadow: 0 0 0 2px #100c23, 0 0 0 4px #ffe19c, 0 0 0 6px #975e3c, 0 0 0 8px #0e0c24;
  image-rendering: pixelated;
  &::before {
    content: '';
    width: 100%;
    height: 100%;
    background-repeat: no-repeat;
  }
  &.alre::before {
    background-image: url('/arpg-sample/images/game/04/actor/alre.png');
    background-size: 384px auto;
    background-position: -102px -621px;
  }
}
.life { flex: 1; }
.readout {
  font: 900 32px/1 'Courier New', monospace;
  text-shadow: 2px 3px #04051a;
  gap: 12px;
  b { color: #ffdb83; font-size: 34px; text-shadow: 0 3px #6a392c, 2px 5px #06061c; }
  span { margin-left: auto; white-space: nowrap; }
  small { font-size: .8em; color: #dadff8; }
}
.meter {
  display: flex;
  gap: 3px;
  margin-top: 14px;
  height: 20px;
  padding: 3px;
  background: #060920;
  box-shadow: 0 0 0 2px #ebc781, 0 2px 0 2px #885337, 0 0 0 4px #06071a;
  i { flex: 1; background: #36324a; }
  .full { background: linear-gradient(#ffc0a0 15%, #ff6161 15%, #ff6161 40%, #ed354f 40%, #ed354f 80%, #ac1841 80%); }
}
h2 {
  margin: 0;
  gap: 18px;
  color: #ffde94;
  font: bold 18px Georgia, serif;
  letter-spacing: 4px;
  text-shadow: 0 2px #793920, 0 4px #080a1e;
  &::before, &::after {
    content: '';
    flex: 1;
    height: 12px;
    background: linear-gradient(#fff7b4, #c99752 60%, #855033);
    clip-path: polygon(0 50%, 6px 0, 12px 42%, calc(100% - 14px) 42%, calc(100% - 7px) 0, 100% 50%, calc(100% - 7px) 100%, calc(100% - 14px) 58%, 12px 58%, 6px 100%);
  }
}
.equipment {
  position: relative;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(3, 124px);
  grid-template-rows: 1fr 1fr;
  justify-content: space-between;
  padding: 0 6px;
}
.compass {
  position: absolute;
  left: 50%;
  height: 100%;
  transform: translateX(-50%);
  color: #465286;
}
.slot {
  position: relative;
  height: 134px;
  text-align: center;
  &.X { grid-area: 1 / 2; color: #83c6ff; }
  &.Y { grid-area: 1 / 1 / 3; align-self: center; color: #7aefba; }
  &.A { grid-area: 1 / 3 / 3; align-self: center; color: #ff8780; }
  &.B { grid-area: 2 / 2; align-self: end; color: #ffdb63; }
}
.item {
  position: relative;
  height: 108px;
  background: radial-gradient(ellipse at center, #303e76, #101739 75%);
  box-shadow: 0 0 0 2px #120f28, 0 0 0 4px #c69350, 0 0 0 6px #0b0a20, inset 0 2px #576399;
  &::before {
    content: '';
    position: absolute;
    inset: -4px;
    border: 4px solid #ffe099;
    clip-path: polygon(0 0, 100% 0, 100% 14px, calc(100% - 14px) 14px, calc(100% - 14px) calc(100% - 14px), 100% calc(100% - 14px), 100% 100%, 0 100%, 0 calc(100% - 14px), 14px calc(100% - 14px), 14px 14px, 0 14px);
  }
  strong {
    position: absolute;
    top: 4px;
    left: 4px;
    display: grid;
    place-items: center;
    width: 27px;
    height: 27px;
    background: currentColor;
    border-radius: 50%;
    box-shadow: inset 0 3px #ffffff70, inset 0 -4px #17091c44, 0 2px 0 2px #090b20;
    font: 900 20px Arial, sans-serif;
    -webkit-text-fill-color: #151433;
    text-shadow: none;
  }
  &.ready::after {
    content: '';
    position: absolute;
    inset: 0;
    background: white;
    box-shadow: 0 0 10px 3px #bcffff;
    pointer-events: none;
    animation: sp-ready 1.8s ease-in-out infinite;
    @media (prefers-reduced-motion: reduce) {
      animation: none;
      opacity: .1;
    }
  }
}
@keyframes sp-ready {
  0%, 100% { opacity: 0; }
  50% { opacity: .17; }
}
.icon { margin-top: 6px; width: 64px; height: 64px; filter: drop-shadow(2px 4px 0 #070922); }
.dash { margin-top: 3px; }
.level {
  color: #ffdf8c;
  position: absolute;
  right: 5px;
  bottom: 30px;
  font: bold 14px 'Courier New', monospace;
}
.name {
  position: absolute;
  bottom: 0;
  width: 100%;
  font-size: 14px;
  line-height: 27px;
  color: #fff4d7;
  background: #090e29;
  border-top: 2px solid #384374;
}
.special, .locked {
  justify-content: center;
  gap: 6px;
  margin-top: 9px;
  font-size: 12px;
  min-height: 18px;
  color: #c0c7e3;
}
.special { font: bold 15px monospace; color: #85fffb; }
.locked {
  background: repeating-linear-gradient(-45deg, #141b38 0 4px, #202847 4px 8px);
  box-shadow: inset 0 0 0 1px #4c577a;
}
.track {
  flex: 1;
  background: #07081c;
  border: 2px solid #8896b5;
  padding: 2px;
  i { display: block; height: 8px; background: linear-gradient(#d0fffa 25%, #47e8de 25%, #47e8de 70%, #009fab 70%); }
}
.target {
  padding: 0 14px;
  .portrait {
    width: 54px;
    height: 54px;
    &.witch::before, &.student::before { background-size: 256px auto; background-position: -69px -416px; }
    &.witch::before { background-image: url('/arpg-sample/images/game/04/actor/witch.png'); }
    &.student::before { background-image: url('/arpg-sample/images/game/04/actor/student.png'); background-size: 192px auto; }
    &.slime::before { background-image: url('/arpg-sample/images/game/04/actor/slime.png'); background-size: 192px auto; background-position: -21px -429px; }
    &.bat::before { background-image: url('/arpg-sample/images/game/04/actor/bat.png'); background-size: 192px auto; background-position: -5px -253px; }
  }
  .readout { font-size: 22px; }
  b { font: bold 17px sans-serif; text-shadow: inherit; }
  .meter { margin-top: 9px; height: 12px; }
  .full { background: linear-gradient(#f6d8ff 15%, #de89ff 15%, #de89ff 45%, #a54bd6 45%, #a54bd6 80%, #743297 80%); }
  &.empty {
    color: #8a98bd;
    b { color: inherit; font-size: 15px; }
    .portrait { background: #111735; box-shadow: 0 0 0 2px #58658b, 0 0 0 4px #090b1d; }
    .portrait::before { display: none; }
    .meter { box-shadow: 0 0 0 2px #4c577a; }
  }
}
</style>
