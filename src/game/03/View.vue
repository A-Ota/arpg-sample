<style scoped lang="scss">
</style>
<template>
  <div style="position: relative;">
    <div style="position: absolute; width: 320px; height: 240px;" ref="pixiArea">
      <div
        style="position: absolute; left: 8px; top: 8px; background-color: #0000ff66; color: #fff;"
      >矢印キーで移動 / Shift でダッシュ</div>
      <b-button
        style="position: absolute; bottom: 8px; right: 8px;"
        tabindex="-1"
        @click="onClickToggleDebugMode"
      >{{ isDebugMode ? 'デバッグ非表示' : 'デバッグ表示' }}</b-button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import * as PIXI from 'pixi.js'
import { createPixiApp } from '@/common/createPixiApp'
import { FpsText } from '@/common/FpsText'
import { Character } from '@/game/03/Character'
import { CharacterAppearance } from '@/game/03/CharacterAppearance'
import { Field } from '@/game/03/Field'
import { KEY_CODE, KeyboardInput } from '@/game/03/input'
import { playerRoutine, uroUroRoutine } from '@/game/03/routine'

const SCREEN = { width: 320, height: 240 }

export default defineComponent({
  setup() {
    const pixiArea = ref<HTMLElement>()
    const isDebugMode = ref(false)
    // Pixi のオブジェクトはリアクティブにしないよう、setup 内のローカル変数で持つ
    let pixiApp: PIXI.Application | null = null
    let field: Field | null = null
    let fpsText: FpsText | null = null
    // ルートを離れたら後続の処理を止める（init や読み込みの完了前に離れた場合に備える）
    let destroyed = false
    // 矢印キーでボタンへフォーカスが移ったりページがスクロールしたりしないようにする
    const input = new KeyboardInput([KEY_CODE.LEFT, KEY_CODE.UP, KEY_CODE.RIGHT, KEY_CODE.DOWN])

    const applyDebugMode = () => {
      field?.setDebugMode(isDebugMode.value)
      if (fpsText != null) {
        fpsText.visible = isDebugMode.value
      }
    }

    // メインループ。入力の状態は、ゲームの更新が終わってから次のフレームへ送る
    const update = () => {
      field?.update()
      input.endFrame()
    }

    onMounted(async () => {
      input.attach(window)
      const app = await createPixiApp(pixiArea.value!, SCREEN)
      if (destroyed) {
        app.destroy(true, { children: true })
        return
      }
      pixiApp = app

      // 背景色
      const bg = new PIXI.Sprite(PIXI.Texture.WHITE)
      bg.width = SCREEN.width
      bg.height = SCREEN.height
      bg.tint = 0xcccccc
      app.stage.addChild(bg)

      const [allTexture, alreSheet, witchSheet, studentSheet] = await Promise.all([
        PIXI.Assets.load<PIXI.Texture>('/arpg-sample/images/stages/007/all.png'),
        PIXI.Assets.load<PIXI.Spritesheet>('/arpg-sample/images/game/03/actor/alre.json'),
        PIXI.Assets.load<PIXI.Spritesheet>('/arpg-sample/images/game/03/actor/witch.json'),
        PIXI.Assets.load<PIXI.Spritesheet>('/arpg-sample/images/game/03/actor/student.json')
      ])
      if (destroyed) {
        return
      }

      field = new Field(allTexture, SCREEN)
      app.stage.addChild(field)

      fpsText = new FpsText(app.ticker)
      fpsText.position.set(4, 220)
      app.stage.addChild(fpsText)
      applyDebugMode()

      // キャラの影
      const shadowTexture = new PIXI.Texture({ source: allTexture.source, frame: new PIXI.Rectangle(0, 224, 32, 32) })
      // プレイヤー
      const player = new Character(200, 160, playerRoutine(input))
      field.addCharacter(player, new CharacterAppearance(player, alreSheet, shadowTexture), true)
      // NPC
      const npc1 = new Character(240, 180, uroUroRoutine())
      field.addCharacter(npc1, new CharacterAppearance(npc1, witchSheet, shadowTexture))
      const npc2 = new Character(240, 200, uroUroRoutine())
      field.addCharacter(npc2, new CharacterAppearance(npc2, studentSheet, shadowTexture))

      app.ticker.add(update)
    })

    onUnmounted(() => {
      destroyed = true
      input.detach()
      field = null
      fpsText = null
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })

    const onClickToggleDebugMode = (event?: MouseEvent) => {
      // クリック後にボタンがフォーカスを持ち続けないようにする
      const target = event?.currentTarget as HTMLElement | null
      target?.blur()
      isDebugMode.value = !isDebugMode.value
      applyDebugMode()
    }

    return {
      pixiArea,
      isDebugMode,
      onClickToggleDebugMode
    }
  }
})
</script>
