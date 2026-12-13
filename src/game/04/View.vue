<style scoped lang="scss">
.root {
  >.canvas {
    max-width: 100%;
    max-height: 100vh;
    vertical-align: bottom;
  }
}
</style>
<template>
  <div class="root">
    <canvas class="canvas" width="640" height="480" ref="canvasRef"></canvas>
  </div>
</template>
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import useInputManager from './useInputManager'
import { Game, RESOURCE_URLS } from './Game'
import { Actor } from './actor/Actor'
import { SimpleAppearance } from './appearance/SimpleAppearance'
import { Dir8Appearance } from './appearance/Dir8Appearance'
import { PlayerRoutine } from './routine/PlayerRoutine'
import { StgZikiRoutine } from './routine/StgZikiRoutine'
import { UroUroRoutine } from './routine/UroUroRoutine'
// import TitleScene from './TitleScene'
// import StageScene from './StageScene'

export default defineComponent({
  props: {
  },
  components: {
  },
  setup (props: any, context: any) {
    let gamePads: any = null
    const canvasRef = ref()
    const inputManager = useInputManager()
    let game: Game | null = null
    // v8 の ticker のコールバックは Ticker を受け取る。経過フレーム数は ticker.deltaTime
    const update = (ticker: PIXI.Ticker) => {
      if (game == null) {
        return
      }
      inputManager.enterUpdate()
      game.update(ticker.deltaTime)
      inputManager.leaveUpdate()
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
      game = null
      pixiApp?.destroy(false, { children: true })
      pixiApp = null
    })
    onMounted(async () => {
      gamePads = navigator.getGamepads()
      // テンプレートの canvas に描画する（v8 では view ではなく canvas で渡す）
      const app = new PIXI.Application()
      await app.init({
        width: 640,
        height: 480,
        canvas: canvasRef.value,
        // transparent: true,
        autoStart: true,
        preserveDrawingBuffer: true,
        backgroundColor: 0x004400,
        preference: 'webgl'
      })
      if (destroyed) {
        app.destroy(false, { children: true })
        return
      }
      pixiApp = app
      app.ticker.maxFPS = 60
      app.ticker.minFPS = 60

      await PIXI.Assets.load(RESOURCE_URLS)
      if (destroyed) {
        return
      }
      game = new Game()
      game.stage = app.stage
      /*
      const player = new Actor(new SimpleAppearance('/arpg-sample/images/game/02/fighter_a.png'), new StgZikiRoutine(inputManager), game)
      player.position.set(320, 400)
      game.addActor(player, 'player')
      */
      {
        const dir8State = { direction: 2 }
        const player = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/alre.json', dir8State), new PlayerRoutine(inputManager, dir8State), game)
        player.position.set(320, 400)
        game.addActor(player, 'player')
      }
      const enemy = new Actor(new SimpleAppearance('https://pixijs.io/examples/examples/assets/bunny.png'), null, game)
      enemy.position.set(320, 100)
      game.addActor(enemy, 'enemy')
      {
        const dir8State = { direction: 2 }
        const witch = new Actor(new Dir8Appearance('/arpg-sample/images/game/04/actor/witch.json', dir8State), new UroUroRoutine(dir8State), game)
        witch.position.set(200, 200)
        game.addActor(witch, 'enemy') 
      }
      // const scene = new TitleScene()
      // app.stage.addChild(scene)
      (window as any).app = app
      // メインループ
      app.ticker.add(update)
    })
    return {
      canvasRef
    }
  }
})
</script>
