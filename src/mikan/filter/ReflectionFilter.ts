import { defaultFilterVert, Filter, FilterSystem, GlProgram, RenderSurface, Texture } from 'pixi.js';

// PixiJS v8 のフィルター形式（in / out / finalColor / texture）で書く。
// `#version 300 es` を書かなければ、WebGL1 でも v8 側のマクロで動く。
const fragment = `in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;

uniform vec2 uDimensions;
uniform float uMirror;
uniform float uBoundary;
uniform vec2 uAmplitude;
uniform vec2 uWaveLength;
uniform vec2 uAlpha;
uniform float uTime;

float rand(vec2 co) {
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

void main(void)
{
    vec2 pixelCoord = vTextureCoord.xy * uInputSize.xy;
    vec2 coord = pixelCoord / uDimensions;

    if (coord.y < uBoundary) {
        finalColor = texture(uTexture, vTextureCoord);
        return;
    }

    float k = 0.4;
    float areaY = uBoundary * uDimensions.y / uInputSize.y;
    float v = areaY + areaY - vTextureCoord.y;
    float y = uMirror > 0.5 ? v : vTextureCoord.y;

    float _amplitude = ((uAmplitude.y - uAmplitude.x) * k + uAmplitude.x ) / uInputSize.x;
    float _waveLength = ((uWaveLength.y - uWaveLength.x) * k + uWaveLength.x) / uInputSize.y;
    float _alpha = (uAlpha.y - uAlpha.x) * k + uAlpha.x;

    float x = vTextureCoord.x + cos(v * 6.28 / _waveLength - uTime) * _amplitude;
    x = clamp(x, uInputClamp.x, uInputClamp.z);

    vec4 color = texture(uTexture, vec2(x, y));

    finalColor = color * _alpha;
}
`

export type ReflectionFilterOptions = {
  mirror?: boolean;
  boundary?: number;
  amplitude?: Array<number>;
  waveLength?: Array<number>;
  alpha?: Array<number>;
  time?: number;
}

/**
 * Applies a reflection effect to simulate the reflection on water with waves.
 * pixi-filters の ReflectionFilter（v5 版）を PixiJS v8 向けに書き直したもの。
 *
 * @param {object} [options] - The optional parameters of Reflection effect.
 * @param {number} [options.mirror=true] - `true` to reflect the image, `false` for waves-only
 * @param {number} [options.boundary=0.5] - Vertical position of the reflection point, default is 50% (middle)
 *                 smaller numbers produce a larger reflection, larger numbers produce a smaller reflection.
 * @param {number} [options.amplitude=[0, 20]] - Starting and ending amplitude of waves
 * @param {number} [options.waveLength=[30, 100]] - Starting and ending length of waves
 * @param {number} [options.alpha=[1, 1]] - Starting and ending alpha values
 * @param {number} [options.time=0] - Time for animating position of waves
 */
class ReflectionFilter extends Filter {
  /** Time for animating position of waves */
  public time = 0

  constructor (options: ReflectionFilterOptions = {}) {
    const opts = {
      mirror: true,
      boundary: 0.5,
      amplitude: [0, 20],
      waveLength: [30, 100],
      alpha: [1, 1],
      time: 0,
      ...options
    }
    super({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'mikan-reflection-filter' }),
      resources: {
        reflectionUniforms: {
          uDimensions: { value: new Float32Array(2), type: 'vec2<f32>' },
          uMirror: { value: opts.mirror ? 1 : 0, type: 'f32' },
          uBoundary: { value: opts.boundary, type: 'f32' },
          uAmplitude: { value: new Float32Array(opts.amplitude), type: 'vec2<f32>' },
          uWaveLength: { value: new Float32Array(opts.waveLength), type: 'vec2<f32>' },
          uAlpha: { value: new Float32Array(opts.alpha), type: 'vec2<f32>' },
          uTime: { value: opts.time, type: 'f32' }
        }
      }
    })
    this.time = opts.time
  }

  private get uniforms () {
    return this.resources.reflectionUniforms.uniforms
  }

  /**
   * Override existing apply method in Filter
   * @private
   */
  apply (filterManager: FilterSystem, input: Texture, output: RenderSurface, clearMode: boolean) {
    this.uniforms.uDimensions[0] = input.frame.width
    this.uniforms.uDimensions[1] = input.frame.height
    this.uniforms.uTime = this.time

    filterManager.applyFilter(this, input, output, clearMode)
  }

  /** `true` to reflect the image, `false` for waves-only */
  set mirror (value: boolean) { this.uniforms.uMirror = value ? 1 : 0 }
  get mirror (): boolean { return this.uniforms.uMirror > 0.5 }

  /**
   * Vertical position of the reflection point, default is 50% (middle)
   * smaller numbers produce a larger reflection, larger numbers produce a smaller reflection.
   */
  set boundary (value: number) { this.uniforms.uBoundary = value }
  get boundary (): number { return this.uniforms.uBoundary }

  /** Starting and ending amplitude of waves */
  set amplitude (value: ArrayLike<number>) {
    this.uniforms.uAmplitude[0] = value[0]
    this.uniforms.uAmplitude[1] = value[1]
  }
  get amplitude (): ArrayLike<number> { return this.uniforms.uAmplitude }

  /** Starting and ending length of waves */
  set waveLength (value: ArrayLike<number>) {
    this.uniforms.uWaveLength[0] = value[0]
    this.uniforms.uWaveLength[1] = value[1]
  }
  get waveLength (): ArrayLike<number> { return this.uniforms.uWaveLength }

  /** Starting and ending alpha values */
  set alpha (value: ArrayLike<number>) {
    this.uniforms.uAlpha[0] = value[0]
    this.uniforms.uAlpha[1] = value[1]
  }
  get alpha (): ArrayLike<number> { return this.uniforms.uAlpha }
}

export { ReflectionFilter };
