<template>
  <CampPanel shop>
    <section class="shop">
      <div class="tabs">
        <button :aria-pressed="String(!itemsTab)" @click="itemsTab = false">武装</button>
        <button :aria-pressed="String(itemsTab)" @click="itemsTab = true">道具</button>
      </div>
      <ul v-if="!itemsTab">
        <li v-for="offer in offers" :key="offer.id">
          <div>
            <strong>{{ offer.name }}</strong>
            <small>{{ offer.upgrade }}</small>
          </div>
          <span v-if="offer.max" class="max">取得済み</span>
          <button v-else :disabled="session.gold < offer.price" :aria-label="offer.name + 'を購入 ' + offer.price + ' G'"
                  @click="purchase(offer.id)">{{ offer.owned ? '強化' : '購入' }} {{ offer.price }} G</button>
        </li>
      </ul>
      <ul v-else>
        <li v-for="item in items" :key="item.id">
          <div>{{ item.name }}<small>所持数 {{ session.items[item.id] || 0 }}</small></div>
          <button :disabled="session.gold < item.price" @click="onClickBuy(item)">購入 {{ item.price }} G</button>
        </li>
      </ul>
    </section>
    <template #hint>
      <span role="status">{{ message || '同じ武装を購入すると強化されます。新しい武装は左の欄で装備できます。' }}</span>
    </template>
  </CampPanel>
</template>
<script lang="ts">
import Vue from 'vue'
import { computed, defineComponent, ref } from '@vue/composition-api'
import { ACTION_CATALOG, ACTION_IDS, ActionId, buyAction } from '../action/Loadout'
import CampPanel from './CampPanel.vue'
import { SHOP_ITEMS, ShopItem, session } from './Scene'

export default defineComponent({
  components: { CampPanel },
  setup () {
    const message = ref('')
    const offers = computed(() => ACTION_IDS.map(id => {
      const { name, price, levels } = ACTION_CATALOG[id]
      const level = session.loadout.levels[id] ?? 0
      const max = level === levels.length
      const rank = max ? level : level + 1
      return { id, name, price, max, owned: level > 0, upgrade: 'Lv.' + rank + ' ' + levels[rank - 1] }
    }))
    const purchase = (id: ActionId) => {
      if (!buyAction(session, id)) return
      const level = session.loadout.levels[id]
      message.value = ACTION_CATALOG[id].name + (level === 1
        ? 'を入手しました。左の欄で装備できます。'
        : 'を Lv.' + level + ' に強化しました。')
    }
    const onClickBuy = (item: ShopItem) => {
      if (session.gold < item.price) return
      session.gold -= item.price
      Vue.set(session.items, item.id, (session.items[item.id] || 0) + 1)
      message.value = item.name + 'を購入しました。'
    }
    return { session, items: SHOP_ITEMS, itemsTab: ref(false), offers, message, purchase, onClickBuy }
  }
})
</script>
<style scoped lang="scss">
.tabs { display: flex; gap: 8px; align-items: center; height: 55px; }
button {
  font: bold 14px sans-serif;
  color: #ffdc80;
  border: 1px solid #548379;
  background: #163e36;
  border-radius: 6px;
  min-width: 92px;
  height: 34px;
  &:enabled { cursor: pointer; }
  &:enabled:hover, &:focus-visible { border-color: #a6eed0; background: #215447; }
  &:disabled { opacity: 0.65; }
}
.tabs button {
  flex: 1;
  color: #f6fff9;
  &[aria-pressed=true] { background: #a6eed0; color: #092823; }
}
ul { padding: 0 4px 0 0; margin: 0; max-height: 302px; overflow-y: auto; }
li {
  list-style: none;
  display: flex;
  height: 49px;
  border-top: 1px solid #305149;
  align-items: center;
  justify-content: space-between;
}
li small { display: block; padding-left: 0; color: #b3cec7; font-size: 12px; }
.max { width: 92px; text-align: center; color: #a6eed0; font-size: 13px; }
</style>
