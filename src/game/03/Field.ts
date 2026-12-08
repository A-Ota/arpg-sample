import * as PIXI from 'pixi.js'
import { Character } from '@/game/03/Character'
import { CharacterAppearance } from '@/game/03/CharacterAppearance'
import { World } from '@/game/03/World'
import { Camera, Size } from '@/game/03/Camera'
import { buildStage } from '@/game/03/buildStage'

// フィールド画面。World（ゲームの世界）と、その見た目・カメラ・デバッグ表示をつなぐ
export class Field extends PIXI.Container {
  private readonly backgroundLayer = new PIXI.Container()
  private readonly sortedLayer = new PIXI.Container()
  private readonly debugLayer = new PIXI.Container()
  private readonly world: World
  private readonly camera: Camera
  private readonly appearances: CharacterAppearance[] = []
  private cameraTarget: Character | null = null

  // screen: 表示領域の大きさ
  constructor(texture: PIXI.Texture, screen: Size) {
    super()
    // キャラはスプライトシート（別テクスチャ）を使うため、ParticleContainer ではなく通常の Container で zIndex ソートする
    this.sortedLayer.sortableChildren = true
    this.debugLayer.visible = false
    this.addChild(this.backgroundLayer, this.sortedLayer, this.debugLayer)

    const stage = buildStage(texture, { background: this.backgroundLayer, sorted: this.sortedLayer })
    this.world = new World(stage.walls)
    this.camera = new Camera(screen, stage)
    stage.walls.forEach(wall => {
      const graphic = new PIXI.Graphics()
        .rect(wall.x + 1, wall.y + 1, wall.width - 2, wall.height - 2)
        .stroke({ width: 2, color: 0x5555FF, alpha: 1 })
      this.debugLayer.addChild(graphic)
    })
  }

  // キャラを配置する。cameraTarget ならカメラが追従する
  public addCharacter(character: Character, appearance: CharacterAppearance, cameraTarget = false) {
    this.world.addCharacter(character)
    this.appearances.push(appearance)
    this.sortedLayer.addChild(appearance.body, appearance.shadow)
    this.debugLayer.addChild(appearance.debug)
    if (cameraTarget) {
      this.cameraTarget = character
    }
  }

  public update() {
    this.world.step()
    this.appearances.forEach(appearance => appearance.update())
    this.camera.follow(this.cameraTarget)
    this.position.set(this.camera.offsetX, this.camera.offsetY)
  }

  public setDebugMode(flag: boolean) {
    this.debugLayer.visible = flag
  }
}
