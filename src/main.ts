import Vue from 'vue'
import VueCompositionAPI from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import App from './App.vue'
import router from './router'

Vue.use(VueCompositionAPI)
Vue.config.productionTip = false

window.PIXI = PIXI
const app = new Vue({
  router,
  render: h => h(App)
}).$mount('#app')

Object.assign(window, { $vue: app })
