<template>
  <div ref="pixiArea"></div>
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { createPixiApp } from '@/common/createPixiApp'
import useInputManager from './useInputManager'
import { Game, RESOURCE_URLS } from './Game'
import { Actor } from './actor/Actor'
import { Dir8Appearance } from './appearance/Dir8Appearance'
import { PlayerRoutine } from './routine/PlayerRoutine'
import { UroUroRoutine } from './routine/UroUroRoutine'
import { EmptyRoutine } from './routine/EmptyRoutine'
import { SpriteSheetAppearance } from './appearance/SpriteSheetAppearance'
// キャラ同士の当たり判定に使う円（Actor の中心に半径 12）
const CHARACTER_HIT_CIRCLES = [{ x: 0, y: 0, radius: 12 }]
// import TitleScene from './TitleScene'
// import StageScene from './StageScene'

export default defineComponent({
  props: {
  },
  components: {
  },
  setup (props: any, context: any) {
    let gamePads: any = null
    const pixiArea = ref<HTMLElement>()
    const inputManager = useInputManager()
    let game: Game | null = null
    // 内部処理は 60FPS（1フレーム 1000/60 ms）固定。
    // モニタのリフレッシュレートに関わらず、経過時間を貯めて必要な回数だけ更新する。
    // 入力の押した瞬間・離した瞬間の判定も 1 回の更新ごとに行う
    const STEP_MS = 1000 / 60
    let accumulator = 0
    const update = (ticker: PIXI.Ticker) => {
      if (game == null) {
        return
      }
      accumulator += ticker.elapsedMS
      while (accumulator >= STEP_MS) {
        accumulator -= STEP_MS
        inputManager.enterUpdate()
        game.update()
        inputManager.leaveUpdate()
      }
      /*
      const debugGamePad = gamePads![0]!
      debugGamePad.buttons.forEach((button: any) => {
        buttonStatus += `${button.pressed ? 1 : 0} `
      })
      console.log(buttonStatus)
      */
      // console.log(navigator.getGamepads()![0]!.buttons[0])
    }
    // アンマウント時に Pixi アプリを片付ける。
    // init や読み込みの完了前に離れた場合に備え、フラグで後続処理を止める。
    let destroyed = false
    let pixiApp: PIXI.Application | null = null
    onUnmounted(() => {
      destroyed = true
      game?.dispose()
      game = null
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })
    onMounted(async () => {
      gamePads = navigator.getGamepads()
      // ドット絵をぼかさずに拡大する（テクスチャは nearest、解像度は devicePixelRatio）
      const app = await createPixiApp(pixiArea.value!, {
        width: 640,
        height: 480,
        preserveDrawingBuffer: true,
        backgroundColor: 0x004400
      })
      if (destroyed) {
        app.destroy(true, { children: true })
        return
      }
      pixiApp = app
      app.stage.scale.set(2.0)

      await PIXI.Assets.load(RESOURCE_URLS)
      if (destroyed) {
        return
      }
      game = new Game(app.stage, inputManager)
      /*
      const player = new Actor(new SimpleAppearance('/arpg-sample/images/game/02/fighter_a.png'), new StgZikiRoutine())
      player.position.set(320, 400)
      game.addActor(player, 'player')
      */
      {
        const dir8State = { direction: 2 }
        const player = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/alre.json', dir8State), new PlayerRoutine(dir8State), CHARACTER_HIT_CIRCLES)
        player.position.set(200, 160)
        game.addActor(player, 'player')
      }
      {
        const dir8State = { direction: 2 }
        const witch = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/witch.json', dir8State), new UroUroRoutine(dir8State), CHARACTER_HIT_CIRCLES)
        witch.position.set(240, 180)
        game.addActor(witch, 'enemy') 
      }
      {
        const hitMark = new Actor(new SpriteSheetAppearance('/arpg-sample/images/game/04/effect/hit_mark.json', 2), new EmptyRoutine(16))
        hitMark.position.set(300, 200)
        hitMark.scale.set(0.6)
        game.addActor(hitMark, 'effect')
      }
      // const scene = new TitleScene()
      // app.stage.addChild(scene)
      (window as any).app = app
      // メインループ
      app.ticker.add(update)
    })
    return {
      pixiArea
    }
  }
})
</script>
