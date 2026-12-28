<template>
  <div class="camp">
    <header>
      <span class="hero" aria-hidden="true"></span>
      <h1>{{ shop ? 'ショップ' : 'キャンプ' }}</h1>
      <span class="floor">{{ session.currentStage + 1 }} 階</span>
      <strong class="gold" aria-label="所持金">{{ session.gold }} G</strong>
      <button class="travel" @click="changeScene(shop ? 'camp' : 'shop')">
        {{ shop ? 'ステージ選択へ' : 'ショップ' }}
      </button>
    </header>
    <section class="loadout">
      <div class="caption">
        <h2>ボタン割り当て</h2>
        <button class="reset" @click="reset">初期配置に戻す</button>
      </div>
      <label v-for="slot in slots" :key="slot.button">
        <strong class="button" :class="slot.button">{{ slot.button }}</strong>
        <kbd>{{ slot.key }}</kbd>
        <select :aria-label="slot.button + ' ボタンの武装'" :value="slot.id || ''"
                @change="assign(slot.button, $event.target.value)">
          <option value="">装備なし</option>
          <option v-for="id in owned" :key="id" :value="id">
            {{ catalog[id].name }} Lv.{{ session.loadout.levels[id] }}
          </option>
        </select>
        <small>{{ slot.description }}</small>
      </label>
      <p>使用中の武装を選ぶと入れ替わります。</p>
    </section>
    <slot />
    <footer><slot name="hint" /></footer>
  </div>
</template>
<script lang="ts">
import { computed, defineComponent, onMounted } from '@vue/composition-api'
import { ACTION_CATALOG, ACTION_IDS, ActionId, assignAction, initialLoadout } from '../action/Loadout'
import { ACTION_BUTTONS, ActionButton, BUTTON_CODES } from '../GamepadSettings'
import { changeScene, openCurtain, session } from './Scene'

export default defineComponent({
  props: { shop: Boolean },
  setup () {
    onMounted(() => openCurtain())
    const owned = computed(() => ACTION_IDS.filter(id => session.loadout.levels[id]))
    const slots = computed(() => ACTION_BUTTONS.map(button => {
      const id = session.loadout.slots[button]
      const level = id && session.loadout.levels[id]
      return {
        button, id, key: String.fromCharCode(BUTTON_CODES[button]),
        description: id && level ? ACTION_CATALOG[id].levels[level - 1] : '未設定'
      }
    }))
    return {
      session, changeScene, owned, slots, catalog: ACTION_CATALOG,
      assign: (button: ActionButton, id: ActionId | '') => assignAction(session.loadout, button, id || null),
      reset: () => { session.loadout.slots = initialLoadout().slots }
    }
  }
})
</script>
<style scoped lang="scss">
.camp {
  display: grid;
  grid-template-columns: 290px 1fr;
  grid-template-rows: 66px 1fr 45px;
  column-gap: 24px;
  box-sizing: border-box;
  padding: 0 24px;
  width: 640px;
  height: 480px;
  background: #092823;
  color: #f6fff9;
  font: 14px/1.5 sans-serif;
}
header, footer, .caption {
  display: flex;
  align-items: center;
}
header, footer {
  grid-column: 1 / -1;
  gap: 12px;
}
header { border-bottom: 1px solid #356056; }
.hero {
  width: 32px;
  height: 48px;
  background: url('/arpg-sample/images/game/04/actor/alre.png') -32px -192px;
  margin-top: -10px;
}
h1, h2, p { margin: 0; }
h1 { font-size: 22px; }
h2 { font-size: 16px; }
.floor, footer, p, small { color: #b3cec7; font-size: 13px; }
.gold {
  margin-left: auto;
  color: #ffdc80;
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  &::before {
    display: inline-block;
    content: '';
    width: 10px;
    height: 10px;
    margin-right: 7px;
    background: #e59235;
    border: 3px solid #ffdc80;
    border-radius: 50%;
    vertical-align: -2px;
  }
}
button, select {
  cursor: pointer;
  font: inherit;
  color: inherit;
  border: none;
  border-radius: 6px;
  &:focus-visible { outline: 2px solid #ffdc80; outline-offset: 2px; }
}
.travel {
  padding: 8px 16px;
  margin-left: 8px;
  background: #a6eed0;
  color: #092823;
  font-weight: bold;
  &:hover { background: #cbffe8; }
}
.caption { height: 55px; justify-content: space-between; }
.reset {
  padding: 4px;
  background: none;
  color: #a6eed0;
  font-size: 12px;
  &:hover { text-decoration: underline; }
}
label {
  height: 68px;
  display: grid;
  grid-template-columns: 28px 24px 1fr;
  grid-template-rows: 34px 20px;
  align-content: center;
  align-items: center;
  gap: 2px 8px;
  border-top: 1px solid #305149;
}
.button, kbd {
  text-align: center;
  line-height: 27px;
  border-radius: 50%;
  color: #092823;
}
.A { background: #ff988e; }
.B { background: #ffdc80; }
.X { background: #92beff; }
.Y { background: #91e7b2; }
kbd {
  background: #10352f;
  border: 1px solid #548379;
  border-bottom-width: 3px;
  border-radius: 4px;
  color: #e5f6f2;
  line-height: 20px;
}
select {
  min-width: 0;
  padding: 5px 7px;
  border: 1px solid #548379;
  color-scheme: dark;
  background: #163e36;
  &:hover { background: #215447; }
}
small { grid-column: 3; padding-left: 8px; }
p { margin-top: 8px; }
footer {
  border-top: 1px solid #356056;
  color: #a6eed0;
}
</style>
