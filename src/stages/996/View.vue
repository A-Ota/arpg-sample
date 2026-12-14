<style scoped lang="scss">

</style>
<template>
  <div style="position: relative;">
    <div style="position: absolute; width: 640px; height: 480px;" ref="pixi_area" >
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, onMounted, onBeforeUnmount, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { createPixiApp } from '@/common/createPixiApp'

export default defineComponent({
  setup() {
    let app: PIXI.Application | null = null
    const pixi_area = ref<HTMLElement | null>(null)

    // Pixi オブジェクトはリアクティブにしない
    let pixiApp: PIXI.Application | null = null
    // init の完了前にルートを離れた場合に備え、フラグで後続処理を止める
    let destroyed = false

    const update = (ticker: PIXI.Ticker) => {
    }

    onMounted(async () => {
      await PIXI.Assets.load([
        '/arpg-sample/images/game/01/bubble-r.png',
        '/arpg-sample/images/game/01/bubble-b.png',
        '/arpg-sample/images/game/01/bubble-g.png'
      ])
      app = await createPixiApp(pixi_area.value as HTMLElement, { width: 640, height: 480 })
      if (destroyed) {
        app.destroy(true, { children: true })
        return
      }
      pixiApp = app

      app.ticker.add(update)

      // app.stageに何かを入れる
      const renderLayer = new PIXI.RenderLayer()
      renderLayer.sortableChildren = true
      // renderLayer.sortFunction = (a, b) => a.y - b.y
      app.stage.addChild(renderLayer)
      {
        const sprite = PIXI.Sprite.from('/arpg-sample/images/game/01/bubble-b.png')
        sprite.position.set(320, 240)
        app.stage.addChild(sprite)
        renderLayer.attach(sprite)
        sprite.zIndex = 10
      }
      {
        const sprite = PIXI.Sprite.from('/arpg-sample/images/game/01/bubble-r.png')
        sprite.position.set(320, 260)
        app.stage.addChild(sprite)
        renderLayer.attach(sprite)
        sprite.zIndex = 20
      }
      {
        const container = new PIXI.Container()
        container.position.set(320, 200)
        app.stage.addChild(container)
        const sprite = PIXI.Sprite.from('/arpg-sample/images/game/01/bubble-r.png')
        container.addChild(sprite)
        renderLayer.attach(sprite)
        sprite.zIndex = 5
        const subSprite = PIXI.Sprite.from('/arpg-sample/images/game/01/bubble-g.png')
        subSprite.position.set(20, 0)
        subSprite.zIndex = 1
        container.addChild(subSprite)
        renderLayer.attach(subSprite)
      }
    })

    onBeforeUnmount(() => {
      destroyed = true
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })

    return {
      pixi_area
    }
  }
})
</script>
