<style scoped lang="scss">
.button {
  margin: 4px;
}
.root {
  display: flex;
  flex-direction: row;
}
.left-pane {
  width: 200px;
  height: 480px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.add-button-area {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  height: 48px;
}
.character-area {
  height: 100%;
  overflow-y: auto;
}
</style>
<template>
  <div class="root">
    <div class="left-pane">
      <div class="add-button-area">
        <b-button @click="generateCharacter(0)" style="margin: 4px;"><img src="/arpg-sample/images/stages/013/chara1-icon.png"></b-button>
        <b-button @click="generateCharacter(1)" style="margin: 4px;"><img src="/arpg-sample/images/stages/013/chara2-icon.png"></b-button>
      </div>
      <div class="character-area">
        <div v-for="(character, index) in characters" :key="index">
          <CharacterCell
            :character="character" 
            @click="onClickCharacterCell(character)"
            @delete="onClickDeleteCharacter(character)"
            :focused="isFocusedCharacter(character)" />
        </div>
      </div>
    </div>
    <div style="position: relative;">
      <div style="width: 640px; height: 480px;" ref="pixi_area">
      </div>
      <div v-if="true" style="position: absolute; left: 4px; top: 4px; color: #fff;">{{ (1000 / fpsCounter.averageMs).toFixed(2) }} fps</div>
    </div>
  </div>
</template>

<script lang="ts">
// 高速歩きで壁にぶつかった場合、移動しないのではなくx, yについて移動できるところまで戻してあげる。
import Vue from "vue"
import * as PIXI from "pixi.js"
import { createPixiApp } from "@/common/createPixiApp"
import { Character, PlayerRoutine, UroUroRoutine } from '@/stages/013/Character'
import { Field } from '@/stages/013/Field'
import CharacterCell from '@/stages/013/components/CharacterCell.vue'

class FpsCounter {
  private ms = 0
  private counter = 0
  public averageMs = 0
  constructor(private oldNow = performance.now()) {}
  public checkPoint() {
    const now = performance.now()
    this.ms += (now - this.oldNow)
    this.oldNow = now
    ++this.counter
    if (this.counter >= 60) {
      this.averageMs = this.ms / this.counter
      this.counter = 0
      this.ms = 0
    }
  }
}

export default Vue.extend({
  data(): {
    renderTexture: PIXI.RenderTexture | null;
    field: Field | null;
    pressedKeyCodeSet: Set<number>;
    fpsCounter: FpsCounter;
    characters: Array<Character>;
    isDebugMode: boolean;
    } {
    return {
      renderTexture: null,
      field: null,
      pressedKeyCodeSet: new Set(),
      fpsCounter: new FpsCounter(),
      characters: [],
      isDebugMode: false
    }
  },
  async mounted() {
    // ルートを離れたら Pixi アプリとキー入力を片付ける。
    // init の完了前に離れた場合に備え、フラグで後続処理を止める。
    let destroyed = false
    let pixiApp: PIXI.Application | null = null
    this.$once("hook:beforeDestroy", () => {
      destroyed = true
      window.onkeydown = null
      window.onkeyup = null
      this.field = null
      this.characters = []
      this.renderTexture = null
      pixiApp?.destroy(true, { children: true })
      pixiApp = null
    })

    window.onkeydown = this.onKeyDown
    window.onkeyup = this.onKeyUp

    const app = await createPixiApp(this.$refs["pixi_area"] as HTMLElement, { width: 640, height: 480 })
    if (destroyed) {
      app.destroy(true, { children: true })
      return
    }
    pixiApp = app
    app.ticker.maxFPS = 60
    app.ticker.minFPS = 60

    // 背景色
    const bg = new PIXI.Sprite(PIXI.Texture.WHITE)
    bg.width = 320
    bg.height = 240
    bg.tint = 0xcccccc
    app.stage.addChild(bg)

    // 画像は Texture、Tiled の JSON（マップチップ定義とマップ）はオブジェクトとして読み込まれる
    const [textures, json] = await Promise.all([
      PIXI.Assets.load<PIXI.Texture>([
        "/arpg-sample/images/stages/009/chara01.png",
        "/arpg-sample/images/stages/009/chara02.png",
        "/arpg-sample/images/stages/013/mapchip.png"
      ]),
      PIXI.Assets.load([
        "/arpg-sample/images/stages/013/mapchip.json",
        "/arpg-sample/images/stages/013/map01.json"
      ])
    ])
    if (destroyed) {
      return
    }

    // RenderTextureに必要な画像すべてを描き込む
    this.renderTexture = PIXI.RenderTexture.create({ width: 1024, height: 1024 })

    // mapchipを描き込む
    const spriteMapChip = new PIXI.Sprite(textures["/arpg-sample/images/stages/013/mapchip.png"])
    app.renderer.render({ container: spriteMapChip, target: this.renderTexture, clear: false })
    // chara01を書き込む
    const sprite01 = new PIXI.Sprite(textures["/arpg-sample/images/stages/009/chara01.png"])
    sprite01.position.set(256, 0)
    app.renderer.render({ container: sprite01, target: this.renderTexture, clear: false })
    // chara02を書き込む
    const sprite02 = new PIXI.Sprite(textures["/arpg-sample/images/stages/009/chara02.png"])
    sprite02.position.set(256 + 192, 0)
    app.renderer.render({ container: sprite02, target: this.renderTexture, clear: false })
    // 描き込み用のスプライトは不要になるので破棄する（元のテクスチャは Assets のキャッシュに残す）
    spriteMapChip.destroy()
    sprite01.destroy()
    sprite02.destroy()


    // フィールド
    this.field = new Field(
      this.renderTexture,
      json["/arpg-sample/images/stages/013/mapchip.json"],
      json["/arpg-sample/images/stages/013/map01.json"])
    app.stage.addChild(this.field)

    // NPC
    for (let i = 0; i < 4; ++i) {
      this.generateCharacter(i % 2)
    }
    this.field!.setTargetCharacter(this.characters[0])

    // メインループ
    app.ticker.add(this.update)
  },
  methods: {
    onKeyDown(event: KeyboardEvent) {
      this.pressedKeyCodeSet.add(event.keyCode)
    },
    onKeyUp(event: any) {
      this.pressedKeyCodeSet.delete(event.keyCode)
    },
    update() {
      this.fpsCounter.checkPoint()
      if (this.field != null) {
        this.field.update()
      }
    },
    onClickToggleDebugMode() {
      this.isDebugMode = !this.isDebugMode
      this.field!.setDebugMode(this.isDebugMode)
    },
    isFocusedCharacter(character: Character) {
      return this.field!.targetCharacter === character
    },
    onClickCharacterCell(character: Character) {
      this.field!.setTargetCharacter(character)
    },
    onClickDeleteCharacter(character: Character) {
      this.characters = this.characters.filter(v => v !== character)
      this.field!.removeCharacter(character)
    },
    generateCharacter(type: number) {
      const textureOffset = (type === 0) ? new PIXI.Point(256, 0) : new PIXI.Point(256 + 192, 0)
      const character = new Character(this.renderTexture!, textureOffset, new UroUroRoutine())
      character.currentDirection = 4
      for(;;) {
        character.x = 32 + 16 * Math.floor(Math.random() * (this.field!.horizontalGridNum - 4))
        character.y = 32 + 16 * Math.floor(Math.random() * (this.field!.verticalGridNum - 4))
        this.field!.addCharacter(character, false)
        const [hit, x, y] = this.field!.hitWall(character, 0, 0)
        if (!hit) {
          break;
        } else {
          this.field!.removeCharacter(character)
          console.log(hit)
        }
      }
      this.characters.push(character)
      ;(character as any).type = type
    }
  },
  components: {
    CharacterCell
  },
  computed: {},
  props: []
})
</script>