import { Color, ColorSource, defaultFilterVert, Filter, FilterSystem, GlProgram, RenderSurface, Texture } from 'pixi.js'

// PixiJS v8 のフィルター形式（in / out / finalColor / texture）で書く。
// `#version 300 es` を書かなければ、WebGL1 でも v8 側のマクロで動く。
const fragment = `in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputClamp;

uniform vec2 uThickness;
uniform vec4 uColor;

const float DOUBLE_PI = 3.14159265358979323846264 * 2.;

void main(void) {
    vec4 ownColor = texture(uTexture, vTextureCoord);
    vec4 curColor;
    float maxAlpha = 0.;
    vec2 displaced;
    for (float angle = 0.; angle <= DOUBLE_PI; angle += {{angleStep}}) {
        displaced.x = vTextureCoord.x + uThickness.x * cos(angle);
        displaced.y = vTextureCoord.y + uThickness.y * sin(angle);
        curColor = texture(uTexture, clamp(displaced, uInputClamp.xy, uInputClamp.zw));
        maxAlpha = max(maxAlpha, curColor.a);
    }
    float resultAlpha = max(maxAlpha, ownColor.a);
    finalColor = vec4((ownColor.rgb + uColor.rgb * (1. - ownColor.a)) * resultAlpha, resultAlpha);
}
`

/** The minimum number of samples for rendering outline. */
const MIN_SAMPLES = 1
/** The maximum number of samples for rendering outline. */
const MAX_SAMPLES = 100

const toFragmentSrc = (quality: number) => {
  const samples = Math.max(quality * MAX_SAMPLES, MIN_SAMPLES)
  const angleStep = (Math.PI * 2 / samples).toFixed(7)
  return fragment.replace(/\{\{angleStep\}\}/, angleStep)
}

/**
 * OutlineFilter, originally by mishaa
 * http://www.html5gamedevs.com/topic/10640-outline-a-sprite-change-certain-colors/?p=69966
 * http://codepen.io/mishaa/pen/emGNRB
 * pixi-filters の OutlineFilter（v5 版）を PixiJS v8 向けに書き直したもの。
 *
 * @param {number} [thickness=1] The tickness of the outline. Make it 2 times more for resolution 2
 * @param {number} [color=0x000000] The color of the outline.
 * @param {number} [quality=0.1] The quality of the outline from `0` to `1`, using a higher quality
 *        setting will result in slower performance and more accuracy.
 *
 * @example
 *  someSprite.filters = [new OutlineFilter(2, 0x99ff99)];
 */
class OutlineFilter extends Filter {
  static MIN_SAMPLES = MIN_SAMPLES
  static MAX_SAMPLES = MAX_SAMPLES

  private _thickness = 1

  constructor (thickness = 1, color: ColorSource = 0x000000, quality = 0.1) {
    super({
      // quality ごとにフラグメントシェーダーが変わる。GlProgram.from は同じソースならキャッシュを返す
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: toFragmentSrc(quality), name: 'mikan-outline-filter' }),
      resources: {
        outlineUniforms: {
          uThickness: { value: new Float32Array(2), type: 'vec2<f32>' },
          uColor: { value: new Float32Array([0, 0, 0, 1]), type: 'vec4<f32>' }
        }
      }
    })
    this.thickness = thickness
    this.color = color
  }

  private get uniforms () {
    return this.resources.outlineUniforms.uniforms
  }

  apply (filterManager: FilterSystem, input: Texture, output: RenderSurface, clearMode: boolean) {
    // v5 版と同じく、フィルター領域（frame）のサイズで割る
    this.uniforms.uThickness[0] = this._thickness / input.frame.width
    this.uniforms.uThickness[1] = this._thickness / input.frame.height

    filterManager.applyFilter(this, input, output, clearMode)
  }

  /** The color of the outline. */
  get color (): number {
    return Color.shared.setValue(this.uniforms.uColor).toNumber()
  }
  set color (value: ColorSource) {
    const [r, g, b, a] = Color.shared.setValue(value).toArray()
    this.uniforms.uColor[0] = r
    this.uniforms.uColor[1] = g
    this.uniforms.uColor[2] = b
    this.uniforms.uColor[3] = a
  }

  /** The thickness of the outline. */
  get thickness (): number {
    return this._thickness
  }
  set thickness (value: number) {
    this._thickness = value
    this.padding = value
  }
}

export { OutlineFilter }
