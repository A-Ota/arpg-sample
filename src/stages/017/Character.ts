import * as PIXI from "pixi.js"

import InputManager from '@/stages/014/InputManager'
import { Field } from '@/stages/017/Field'

// 次フレームで行動したい内容
type PreUpdateInfo = {
  type: 'move',
  moveX: number
  moveY: number
  nextDirection: number
} | {
  type: 'action'
}

export class TextureInfo {
  constructor(
    public texture: PIXI.Texture,
    public offset: PIXI.Point,
    public width: number,
    public height: number,
    public directionNum: number
  ) {}
}

// キャラクター
export class Character {
  public name: string = '名称未設定'
  public x: number = 0
  public y: number = 0
  public hitCircle: PIXI.Circle = new PIXI.Circle(0, 0, 12)
  public hitRect: PIXI.Rectangle = new PIXI.Rectangle(-12, -12, 24, 24)
  private animationFrame = 0
  private _currentDirection = 2
  public preUpdateInfo: PreUpdateInfo | null = null
  public bodySprite!: PIXI.Sprite
  public shadowSprite!: PIXI.Sprite
  public debugCircle!: PIXI.Graphics
  public debugFrontNearCircle!: PIXI.Graphics
  public debugRect!: PIXI.Graphics
  private _routine!: BaseRoutine
  set currentDirection(value: number) {
    this._currentDirection = value
    this.syncTexture()
  }
  get currentDirection() {
    return this._currentDirection
  }
  set routine(value: BaseRoutine) {
    this._routine = value
    this._routine.character = this
  }
  private animationStep = 0
  constructor(private textureInfo: TextureInfo) {
    // 体
    // フレームを書き換えてアニメーションするので dynamic にする（v8 では Texture.frame に代入できない）
    this.bodySprite = new PIXI.Sprite(new PIXI.Texture({
      source: textureInfo.texture.source,
      frame: new PIXI.Rectangle(textureInfo.offset.x, textureInfo.offset.y, textureInfo.width, textureInfo.height),
      dynamic: true
    }))
    this.bodySprite.anchor.set(0.5, 1)

    // 影
    const shadowTexture = new PIXI.Texture({ source: textureInfo.texture.source, frame: new PIXI.Rectangle(224, 0, 32, 32) })
    this.shadowSprite = PIXI.Sprite.from(shadowTexture)
    this.shadowSprite.alpha = 0.5
    this.shadowSprite.anchor.set(0.5, 0.5)

    // 当たり判定
    this.debugCircle = new PIXI.Graphics()
    this.debugCircle.alpha = 0.7
    this.debugCircle.circle(0, 0, 11).stroke({ width: 2, color: 0xFF5555, alpha: 1 })
    
    this.debugRect = new PIXI.Graphics()
    this.debugRect.alpha = 0.7
    this.debugRect.rect(this.hitRect.x, this.hitRect.y, this.hitRect.width, this.hitRect.height).stroke({ width: 2, color: 0x5555FF, alpha: 1 })
    // 円弧
    this.debugFrontNearCircle = new PIXI.Graphics()
    this.debugFrontNearCircle.alpha = 0.7
    this.debugFrontNearCircle.arc(0, 0, 20, (Math.PI / 180) * 0, (Math.PI / 180) * 180).stroke({ width: 1, color: 0x55FF55, alpha: 1 })
  }
  public onAddToField(field: Field) {
      field.debugLayerContainer.addChild(this.debugCircle)
      field.debugLayerContainer.addChild(this.debugRect)
      field.debugLayerContainer.addChild(this.debugFrontNearCircle)
      field.layerContainer.addChild(this.shadowSprite)
      field.layerContainer.addChild(this.bodySprite)
  }
  public onRemoveFromField(field: Field) {
    field.debugLayerContainer.removeChild(this.debugCircle)
    field.debugLayerContainer.removeChild(this.debugRect)
    field.debugLayerContainer.removeChild(this.debugFrontNearCircle)
    field.layerContainer.removeChild(this.shadowSprite)
    field.layerContainer.removeChild(this.bodySprite)
  }
  private syncTexture() {
    let offsetX = 0
    let offsetY = 0
    if (this.textureInfo.directionNum === 8) {
      switch(this.currentDirection) {
        case 1:
          offsetX = 96
          break;
        case 2:
          break;
        case 3:
          offsetX = 96
          offsetY = 64
          break;
        case 4:
          offsetY = 64
          break;
        case 6:
          offsetY = 128
          break;
        case 7:
          offsetX = 96
          offsetY = 128
          break;
        case 8:
          offsetY = 192
          break;
        case 9:
          offsetX = 96
          offsetY = 192
          break;
      }
    }
    offsetX += (this.animationStep === 3 ? 1 : this.animationStep) * this.textureInfo.width
    const frame = new PIXI.Rectangle(
      this.textureInfo.offset.x + offsetX,
      this.textureInfo.offset.y + offsetY,
      this.textureInfo.width,
      this.textureInfo.height
    )
    this.bodySprite.texture.frame.copyFrom(frame)
    this.bodySprite.texture.update()
  }
  public preUpdate() {
    this._routine.preUpdate()
  }
  public update() {
    ;[this.bodySprite.x, this.bodySprite.y] = [this.x, this.y + 8]
    ;[this.shadowSprite.x, this.shadowSprite.y] = [this.x, this.y]
    ;[this.hitCircle.x, this.hitCircle.y] = [this.x, this.y]
    ;[this.debugRect.x, this.debugRect.y] = [this.x, this.y]
    ;[this.debugCircle.x, this.debugCircle.y] = [this.x, this.y]
    ;[this.debugFrontNearCircle.x, this.debugFrontNearCircle.y] = [this.x, this.y]
    ;[this.hitRect.x, this.hitRect.y] = [this.x - 12, this.y - 12]
    this.bodySprite.zIndex = this.shadowSprite.zIndex = this.bodySprite.position.y
    ++this.animationFrame
    if (this.animationFrame > 30) {
      this.animationFrame = 0
      this.animationStep = (this.animationStep + 1) % 4
      this.syncTexture()
    }
  }
}

// ルーチン
abstract class BaseRoutine {
  public character!: Character
  abstract preUpdate(): void
}

const KEY_CODE_LEFT = 37
const KEY_CODE_UP = 38
const KEY_CODE_RIGHT = 39
const KEY_CODE_DOWN = 40
const KEY_CODE_Z = 90

// 方向とスピードからx,yの移動速度算出
const calcMoveXY = function(direction: number, speed: number): [number, number] {
  const slantSpeed = speed * 0.7
  switch (direction) {
    case 1:
      return [-slantSpeed, slantSpeed]
    case 2:
      return [0, speed]
    case 3:
      return [slantSpeed, slantSpeed]
    case 4:
      return [-speed, 0]
    case 6:
      return [speed, 0]
    case 7:
      return [-slantSpeed, -slantSpeed]
    case 8:
      return [0, -speed]
    case 9:
      return [slantSpeed, -slantSpeed]
  }
  return [0, 0]
}

// プレイヤー操作用ルーチン
export class PlayerRoutine extends BaseRoutine {
  constructor(private inputManager: InputManager) {
    super()
  }

  public preUpdate() {
    let direction: number | null = null 
    // 向き取得
    if (this.inputManager.isPressing(KEY_CODE_LEFT)) {
      if (this.inputManager.isPressing(KEY_CODE_DOWN)) {
        direction = 1
      } else if (this.inputManager.isPressing(KEY_CODE_UP)) {
        direction = 7
      } else {
        direction = 4
      }
    } else if (this.inputManager.isPressing(KEY_CODE_RIGHT)) {
      if (this.inputManager.isPressing(KEY_CODE_DOWN)) {
        direction = 3
      } else if (this.inputManager.isPressing(KEY_CODE_UP)) {
        direction = 9
      } else {
        direction = 6
      }
    } else if (this.inputManager.isPressing(KEY_CODE_UP)) {
      direction = 8
    } else if (this.inputManager.isPressing(KEY_CODE_DOWN)) {
      direction = 2
    }
    // 向かせたり歩かせたり
    if (this.inputManager.isPressed(KEY_CODE_Z)) {
      this.character.preUpdateInfo = { type: 'action' }
    }
    else if (direction != null) {
      const [moveX, moveY] = calcMoveXY(direction, 3)
      this.character.preUpdateInfo = { type: 'move', moveX, moveY, nextDirection: direction}
    }
  }
}

// うろうろルーチン
export class UroUroRoutine extends BaseRoutine {
  constructor(
    private isMoving = false,
    private frameCountToWait: number = 0,
    private frameCountToMove: number = 60) {
    super()
  }
  preUpdate() {
    // 移動中
    if (this.isMoving) {
      const [moveX, moveY] = calcMoveXY(this.character.currentDirection, 1)
      this.character.preUpdateInfo = { type: 'move', moveX, moveY, nextDirection: this.character.currentDirection }
      --this.frameCountToWait
      if (this.frameCountToWait <= 0) {
        this.frameCountToWait = 0
        this.frameCountToMove = 60 + 30 * Math.floor(Math.random() * 3)
        this.isMoving = false
      }
    }
    // 待機中
    else {
      --this.frameCountToMove
      if (this.frameCountToMove <= 0) {
        this.frameCountToMove = 0
        this.frameCountToWait = 60
        const direction = [1, 2, 3, 4, 6, 7, 8, 9][Math.floor(Math.random() * 8)]
        this.character.preUpdateInfo = { type: 'move', moveX: 0, moveY: 0, nextDirection: direction }
        this.isMoving = true
      }
    }
  }
}