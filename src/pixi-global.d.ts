// PixiJS DevTools などから参照できるよう、main.ts で window.PIXI に代入している
import * as PIXI from 'pixi.js'

declare global {
  interface Window {
    PIXI: typeof PIXI;
  }
}
