// vue-virtual-scroller 1.x は型定義を同梱していないため、main.ts の import 用に宣言する
declare module 'vue-virtual-scroller' {
  import { PluginObject } from 'vue'
  const VueVirtualScroller: PluginObject<unknown>
  export default VueVirtualScroller
}
