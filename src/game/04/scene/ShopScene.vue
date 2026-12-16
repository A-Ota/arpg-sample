<style scoped lang="scss">
.shop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  width: 640px;
  height: 480px;
  background: #442200;
  color: #ffffff;
  > h1 {
    margin: 0;
  }
  > ul {
    margin: 0;
    padding: 0;
    list-style: none;
    > li {
      margin: 8px 0;
    }
  }
}
</style>
<template>
  <div class="shop">
    <h1>ショップ</h1>
    <div>所持金: {{ session.gold }} G</div>
    <ul>
      <li v-for="item in items" :key="item.id">
        {{ item.name }}（{{ item.price }} G）所持数: {{ session.items[item.id] || 0 }}
        <button :disabled="session.gold < item.price" @click="onClickBuy(item)">買う</button>
      </li>
    </ul>
    <button @click="onClickBack">ステージ選択へ</button>
  </div>
</template>
<script lang="ts">
import Vue from 'vue'
import { defineComponent, onMounted } from '@vue/composition-api'
import { SHOP_ITEMS, ShopItem, changeScene, openCurtain, session } from './Scene'

export default defineComponent({
  setup () {
    onMounted(() => {
      openCurtain()
    })
    const onClickBuy = (item: ShopItem) => {
      session.gold -= item.price
      // 初めて買うアイテムはキーが無いので、Vue.set でリアクティブなプロパティとして追加する
      Vue.set(session.items, item.id, (session.items[item.id] || 0) + 1)
    }
    return {
      session,
      items: SHOP_ITEMS,
      onClickBuy,
      onClickBack: () => changeScene('select')
    }
  }
})
</script>
