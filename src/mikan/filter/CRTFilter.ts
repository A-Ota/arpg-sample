import { defaultFilterVert, Filter, FilterSystem, GlProgram, RenderSurface, Texture } from 'pixi.js';

// PixiJS v8 のフィルター形式（in / out / finalColor / texture）で書く。
// `#version 300 es` を書かなければ、WebGL1 でも v8 側のマクロで動く。
const fragment = `in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;

uniform vec2 uDimensions;

const float SQRT_2 = 1.414213;

const float light = 1.0;

uniform float uCurvature;
uniform float uLineWidth;
uniform float uLineContrast;
uniform float uVerticalLine;
uniform float uNoise;
uniform float uNoiseSize;

uniform float uVignetting;
uniform float uVignettingAlpha;
uniform float uVignettingBlur;

uniform float uSeed;
uniform float uTime;

float rand(vec2 co) {
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

void main(void)
{
    vec2 pixelCoord = vTextureCoord.xy * uInputSize.xy;
    vec2 dir = vec2(vTextureCoord.xy - vec2(0.5, 0.5)) * uInputSize.xy / uDimensions;
    bool verticalLine = uVerticalLine > 0.5;

    vec4 color = texture(uTexture, vTextureCoord);
    vec3 rgb = color.rgb;

    if (uNoise > 0.0 && uNoiseSize > 0.0)
    {
        pixelCoord.x = floor(pixelCoord.x / uNoiseSize);
        pixelCoord.y = floor(pixelCoord.y / uNoiseSize);
        float _noise = rand(pixelCoord * uNoiseSize * uSeed) - 0.5;
        rgb += _noise * uNoise;
    }

    if (uLineWidth > 0.0)
    {
        float _c = uCurvature > 0. ? uCurvature : 1.;
        float k = uCurvature > 0. ?(length(dir * dir) * 0.25 * _c * _c + 0.935 * _c) : 1.;
        vec2 uv = dir * k;

        float v = (verticalLine ? uv.x * uDimensions.x : uv.y * uDimensions.y) * min(1.0, 2.0 / uLineWidth ) / _c;
        float j = 1. + cos(v * 1.2 - uTime) * 0.5 * uLineContrast;
        rgb *= j;
        float segment = verticalLine ? mod((dir.x + .5) * uDimensions.x, 4.) : mod((dir.y + .5) * uDimensions.y, 4.);
        rgb *= 0.99 + ceil(segment) * 0.015;
    }

    if (uVignetting > 0.0)
    {
        float outter = SQRT_2 - uVignetting * SQRT_2;
        float darker = clamp((outter - length(dir) * SQRT_2) / ( 0.00001 + uVignettingBlur * SQRT_2), 0.0, 1.0);
        rgb *= darker + (1.0 - darker) * (1.0 - uVignettingAlpha);
    }

    finalColor = vec4(rgb, color.a);
}
`

export type CRTFilterOptions = {
  curvature?: number;
  lineWidth?: number;
  lineContrast?: number;
  verticalLine?: boolean;
  noise?: number;
  noiseSize?: number;
  seed?: number;
  vignetting?: number;
  vignettingAlpha?: number;
  vignettingBlur?: number;
  time?: number;
}

/**
 * The CRTFilter applies a CRT effect to an object.
 * pixi-filters の CRTFilter（v5 版）を PixiJS v8 向けに書き直したもの。
 *
 * @param {object} [options] - The optional parameters of CRT effect
 * @param {number} [options.curvature=1.0] - Bent of interlaced lines, higher value means more bend
 * @param {number} [options.lineWidth=1.0] - Width of the interlaced lines
 * @param {number} [options.lineContrast=0.25] - Contrast of interlaced lines
 * @param {number} [options.verticalLine=false] - `true` is vertical lines, `false` is horizontal
 * @param {number} [options.noise=0.0] - Opacity/intensity of the noise effect between `0` and `1`
 * @param {number} [options.noiseSize=1.0] - The size of the noise particles
 * @param {number} [options.seed=0] - A seed value to apply to the random noise generation
 * @param {number} [options.vignetting=0.3] - The radius of the vignette effect, smaller
 *        values produces a smaller vignette
 * @param {number} [options.vignettingAlpha=1.0] - Amount of opacity of vignette
 * @param {number} [options.vignettingBlur=0.3] - Blur intensity of the vignette
 * @param {number} [options.time=0] - For animating interlaced lines
 */
class CRTFilter extends Filter {
  /** For animating interlaced lines */
  public time = 0
  /** A seed value to apply to the random noise generation */
  public seed = 0

  constructor (options: CRTFilterOptions = {}) {
    const opts = {
      curvature: 1.0,
      lineWidth: 1.0,
      lineContrast: 0.25,
      verticalLine: false,
      noise: 0.0,
      noiseSize: 1.0,
      seed: 0.0,
      vignetting: 0.3,
      vignettingAlpha: 1.0,
      vignettingBlur: 0.3,
      time: 0.0,
      ...options
    }
    super({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'mikan-crt-filter' }),
      resources: {
        crtUniforms: {
          uDimensions: { value: new Float32Array(2), type: 'vec2<f32>' },
          uCurvature: { value: opts.curvature, type: 'f32' },
          uLineWidth: { value: opts.lineWidth, type: 'f32' },
          uLineContrast: { value: opts.lineContrast, type: 'f32' },
          uVerticalLine: { value: opts.verticalLine ? 1 : 0, type: 'f32' },
          uNoise: { value: opts.noise, type: 'f32' },
          uNoiseSize: { value: opts.noiseSize, type: 'f32' },
          uVignetting: { value: opts.vignetting, type: 'f32' },
          uVignettingAlpha: { value: opts.vignettingAlpha, type: 'f32' },
          uVignettingBlur: { value: opts.vignettingBlur, type: 'f32' },
          uSeed: { value: opts.seed, type: 'f32' },
          uTime: { value: opts.time, type: 'f32' }
        }
      }
    })
    this.time = opts.time
    this.seed = opts.seed
  }

  private get uniforms () {
    return this.resources.crtUniforms.uniforms
  }

  /**
   * Override existing apply method in Filter
   * @private
   */
  apply (filterManager: FilterSystem, input: Texture, output: RenderSurface, clearMode: boolean) {
    this.uniforms.uDimensions[0] = input.frame.width
    this.uniforms.uDimensions[1] = input.frame.height
    this.uniforms.uSeed = this.seed
    this.uniforms.uTime = this.time

    filterManager.applyFilter(this, input, output, clearMode)
  }

  /** Bent of interlaced lines, higher value means more bend */
  set curvature (value: number) { this.uniforms.uCurvature = value }
  get curvature (): number { return this.uniforms.uCurvature }

  /** Width of interlaced lines */
  set lineWidth (value: number) { this.uniforms.uLineWidth = value }
  get lineWidth (): number { return this.uniforms.uLineWidth }

  /** Contrast of interlaced lines */
  set lineContrast (value: number) { this.uniforms.uLineContrast = value }
  get lineContrast (): number { return this.uniforms.uLineContrast }

  /** `true` for vertical lines, `false` for horizontal lines */
  set verticalLine (value: boolean) { this.uniforms.uVerticalLine = value ? 1 : 0 }
  get verticalLine (): boolean { return this.uniforms.uVerticalLine > 0.5 }

  /** Opacity/intensity of the noise effect between `0` and `1` */
  set noise (value: number) { this.uniforms.uNoise = value }
  get noise (): number { return this.uniforms.uNoise }

  /** The size of the noise particles */
  set noiseSize (value: number) { this.uniforms.uNoiseSize = value }
  get noiseSize (): number { return this.uniforms.uNoiseSize }

  /** The radius of the vignette effect, smaller values produces a smaller vignette */
  set vignetting (value: number) { this.uniforms.uVignetting = value }
  get vignetting (): number { return this.uniforms.uVignetting }

  /** Amount of opacity of vignette */
  set vignettingAlpha (value: number) { this.uniforms.uVignettingAlpha = value }
  get vignettingAlpha (): number { return this.uniforms.uVignettingAlpha }

  /** Blur intensity of the vignette */
  set vignettingBlur (value: number) { this.uniforms.uVignettingBlur = value }
  get vignettingBlur (): number { return this.uniforms.uVignettingBlur }
}

export { CRTFilter };
