import Vue from 'vue'
import VueRouter from 'vue-router'

Vue.use(VueRouter)

export default new VueRouter({
  routes: [
    {
      path: '/',
      component: () => import('../View.vue'),
      redirect: '/title',
      children: [
        { path: 'title', component: () => import('../scene/TitleScene.vue') },
        { path: 'controller', component: () => import('../scene/ControllerScene.vue') },
        { path: 'camp', component: () => import('../scene/CampScene.vue') },
        { path: 'shop', component: () => import('../scene/ShopScene.vue') },
        { path: 'stage/:id', component: () => import('../scene/StageScene.vue'), props: true },
        { path: 'result', component: () => import('../scene/ResultScene.vue') }
      ]
    }
  ]
})
