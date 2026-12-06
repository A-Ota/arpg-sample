<style scoped lang="scss">
.button {
  margin: 4px;
}
.root {
  display: flex;
  flex-direction: row;
}
</style>
<template>
  <div style="position: relative;">
    <div style="width: 640px; height: 480px;" ref="pixi_area">
    </div>
    <div v-if="true" style="position: absolute; left: 4px; top: 4px; color: #fff;">{{ (1000 / fpsCounter.averageMs).toFixed(2) }} fps</div>
  </div>
</template>
<script lang="ts">
// 高速歩きで壁にぶつかった場合、移動しないのではなくx, yについて移動できるところまで戻してあげる。
import Vue from "vue"
import * as PIXI from "pixi.js"
import { createPixiApp } from "@/common/createPixiApp"
import { Character, PlayerRoutine, UroUroRoutine, TextureInfo, Weapon } from '@/stages/015/Character'
import { Field } from '@/stages/015/Field'
import InputManager from '@/stages/014/InputManager'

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
    inputManager: InputManager;
    fpsCounter: FpsCounter;
    characters: Array<Character>;
    isDebugMode: boolean;
    } {
    return {
      renderTexture: null,
      field: null,
      inputManager: new InputManager(),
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
        "/arpg-sample/images/stages/014/chara01.png",
        "/arpg-sample/images/stages/014/chara02.png",
        "/arpg-sample/images/stages/014/slime-blue.png",
        "/arpg-sample/images/stages/014/slime-red.png",
        "/arpg-sample/images/stages/014/slime-yellow.png",
        "/arpg-sample/images/stages/015/sword.png",
        "/arpg-sample/images/stages/015/knife.png",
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
    const sprite01 = new PIXI.Sprite(textures["/arpg-sample/images/stages/014/chara01.png"])
    sprite01.position.set(256, 0)
    app.renderer.render({ container: sprite01, target: this.renderTexture, clear: false })
    // chara02を書き込む
    const sprite02 = new PIXI.Sprite(textures["/arpg-sample/images/stages/014/chara02.png"])
    sprite02.position.set(256 + 192, 0)
    app.renderer.render({ container: sprite02, target: this.renderTexture, clear: false })
    // slimeを書き込む
    const sprite03 = new PIXI.Sprite(textures["/arpg-sample/images/stages/014/slime-blue.png"])
    sprite03.position.set(256 + 192 * 2, 0)
    app.renderer.render({ container: sprite03, target: this.renderTexture, clear: false })

    const sprite04 = new PIXI.Sprite(textures["/arpg-sample/images/stages/014/slime-red.png"])
    sprite04.position.set(256 + 192 * 2, 32)
    app.renderer.render({ container: sprite04, target: this.renderTexture, clear: false })

    const sprite05 = new PIXI.Sprite(textures["/arpg-sample/images/stages/014/slime-yellow.png"])
    sprite05.position.set(256 + 192 * 2, 64)
    app.renderer.render({ container: sprite05, target: this.renderTexture, clear: false })

    // Knifeを書き込む
    const spriteKnife = new PIXI.Sprite(textures["/arpg-sample/images/stages/015/knife.png"])
    spriteKnife.position.set(256 + 192 * 2, 96)
    app.renderer.render({ container: spriteKnife, target: this.renderTexture, clear: false })

    const spriteSword = new PIXI.Sprite(textures["/arpg-sample/images/stages/015/sword.png"])
    spriteSword.position.set(256 + 192 * 2, 96 + 64)
    app.renderer.render({ container: spriteSword, target: this.renderTexture, clear: false })
    // 描き込み用のスプライトは不要になるので破棄する（元のテクスチャは Assets のキャッシュに残す）
    spriteMapChip.destroy()
    sprite01.destroy()
    sprite02.destroy()
    sprite03.destroy()
    sprite04.destroy()
    sprite05.destroy()
    spriteKnife.destroy()
    spriteSword.destroy()

    // フィールド
    this.field = new Field(
      this.renderTexture,
      json["/arpg-sample/images/stages/013/mapchip.json"],
      json["/arpg-sample/images/stages/013/map01.json"])
    app.stage.addChild(this.field)

    // NPC
    this.generateCharacter(0)
    this.generateCharacter(1)
    this.generateCharacter(2)
    this.generateCharacter(3)
    this.generateCharacter(4)
    this.field!.setTargetCharacter(this.characters[0])
    // this.characters[0].weapon = new Weapon(new TextureInfo(this.renderTexture, new PIXI.Point(256 + 192 * 2, 96), 64, 64, 1))
    this.characters[0].weapon = new Weapon(new TextureInfo(this.renderTexture, new PIXI.Point(256 + 192 * 2, 96), 64, 64, 1))
    this.characters[1].weapon = new Weapon(new TextureInfo(this.renderTexture, new PIXI.Point(256 + 192 * 2, 96 + 64), 64, 64, 1))

    // メインループ
    app.ticker.add(this.update)
  },
  methods: {
    onKeyDown(event: KeyboardEvent) {
      this.inputManager.onKeyDown(event.keyCode)
    },
    onKeyUp(event: any) {
      this.inputManager.onKeyUp(event.keyCode)
    },
    update() {
      this.fpsCounter.checkPoint()
      // Spaceキーでキャラ切り替え
      if (this.inputManager.isReleased(32)) {
        this.toggleCharacter()
      }
      // 1キーでデバッグ表示切り替え
      if (this.inputManager.isReleased(49)) {
        this.onClickToggleDebugMode()
      }
      // DELキーでキャラ削除
      if (this.inputManager.isReleased(46)) {
        this.characters = this.characters.filter(character => character !== this.field!.targetCharacter!)
        this.field!.removeCharacter(this.field!.targetCharacter!)
        if (this.characters.length > 0) {
          this.toggleCharacter()
        }
      }
      if (this.field != null) {
        this.field.update()
      }
      this.inputManager.endTurn()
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
      let textureOffset: PIXI.Point | null = null
      let [width, height, directionNum] = [0, 0, 0]
      switch(type) {
        case 0:
        case 1:
          width = 32
          height = 64
          directionNum = 8
          break;
        case 2:
        case 3:
        case 4:
          width = 32
          height = 32
          directionNum = 1
          break;
      }
      switch(type) {
        case 0:
          textureOffset = new PIXI.Point(256, 0)
          break;
        case 1:
          textureOffset = new PIXI.Point(256 + 192, 0)
          break;
        case 2:
          textureOffset = new PIXI.Point(256 + 192 * 2, 0)
          break;
        case 3:
          textureOffset = new PIXI.Point(256 + 192 * 2, 32)
          break;
        case 4:
          textureOffset = new PIXI.Point(256 + 192 * 2, 64)
          break;
      }

      const character = new Character(new TextureInfo(this.renderTexture!, textureOffset!, width, height, directionNum), this.field!)
      character.routine = (type === 0) ? new PlayerRoutine(this.inputManager) : new UroUroRoutine()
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
    },
    toggleCharacter() {
        let index = 0
        this.characters.forEach((v, i) => {
          if (v === this.field!.targetCharacter) {
            index = i
          }
        })
        const nextIndex = (index + 1) % this.characters.length
        const oldCharacter = this.characters[index]
        const newCharacter = this.characters[nextIndex]
        oldCharacter.routine = new UroUroRoutine()
        newCharacter.routine = new PlayerRoutine(this.inputManager)
        this.field!.setTargetCharacter(newCharacter)
    }
  },
  components: {
  },
  computed: {},
  props: []
})
</script>