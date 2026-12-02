/**
 * WebGL Liquid Glass renderer for the floating miniplayer pill.
 *
 * Shaders and optical model adapted from @ybouane/liquidglass (MIT License,
 * https://github.com/ybouane/liquidglass): rounded-rect SDF with biconvex
 * bevel height field, dual-surface refraction, chromatic aberration,
 * Fresnel reflection, multi-light Blinn-Phong specular, inner rim stroke,
 * and drop shadow.
 *
 * Optimised for a scrolling music app:
 *   - Renders directly into the pill's own WebGL canvas (no offscreen copy).
 *   - Half-resolution separable 9-tap Gaussian blur (4 passes).
 *   - Targeted backdrop capture of only the narrow strip behind the pill
 *     with a bounded CORS-safe image cache (never taints WebGL textures).
 *   - Event-driven dirty rendering: 0% CPU/GPU work when idle.
 */

export interface LiquidGlassConfig {
  blurAmount: number;
  refraction: number;
  chromAberration: number;
  edgeHighlight: number;
  specular: number;
  fresnel: number;
  distortion: number;
  cornerRadius: number;
  zRadius: number;
  opacity: number;
  saturation: number;
  tintStrength: number;
  brightness: number;
  shadowOpacity: number;
  shadowSpread: number;
  shadowOffsetY: number;
  bevelMode: number;
}

/** Extra padding around the pill for the drop shadow halo (CSS px). */
export const SHADOW_PAD = 20;

const BLUR_ITERATIONS = 4;

export const LIQUID_GLASS_DARK: Omit<LiquidGlassConfig, 'cornerRadius'> = {
  blurAmount: 0.34,
  refraction: 0.78,
  chromAberration: 0.28,
  edgeHighlight: 0.24,
  specular: 0.38,
  fresnel: 0.85,
  distortion: 0.0,
  zRadius: 24,
  opacity: 1.0,
  saturation: 0.28,
  tintStrength: 0.08,
  brightness: -0.22,
  shadowOpacity: 0.38,
  shadowSpread: 16,
  shadowOffsetY: 4,
  bevelMode: 0,
};

export const LIQUID_GLASS_LIGHT: Omit<LiquidGlassConfig, 'cornerRadius'> = {
  blurAmount: 0.34,
  refraction: 0.78,
  chromAberration: 0.26,
  edgeHighlight: 0.32,
  specular: 0.45,
  fresnel: 0.9,
  distortion: 0.0,
  zRadius: 24,
  opacity: 1.0,
  saturation: 0.22,
  tintStrength: 0.12,
  brightness: 0.08,
  shadowOpacity: 0.22,
  shadowSpread: 16,
  shadowOffsetY: 4,
  bevelMode: 0,
};

// ──────────────────────────────────────────────
// GLSL ES 1.0 Shaders (from @ybouane/liquidglass)
// ──────────────────────────────────────────────

const VS_QUAD = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FS_BLIT = `
precision mediump float;
uniform sampler2D u_tex;
uniform vec2 u_scale;
uniform vec2 u_offset;
varying vec2 v_uv;
void main() {
  gl_FragColor = texture2D(u_tex, v_uv * u_scale + u_offset);
}`;

const FS_BLUR = `
precision mediump float;
uniform sampler2D u_tex;
uniform vec2 u_dir;
varying vec2 v_uv;
void main() {
  vec4 s  = texture2D(u_tex, v_uv) * 0.227027;
  s += texture2D(u_tex, v_uv + u_dir * 1.0) * 0.194594;
  s += texture2D(u_tex, v_uv - u_dir * 1.0) * 0.194594;
  s += texture2D(u_tex, v_uv + u_dir * 2.0) * 0.121622;
  s += texture2D(u_tex, v_uv - u_dir * 2.0) * 0.121622;
  s += texture2D(u_tex, v_uv + u_dir * 3.0) * 0.054054;
  s += texture2D(u_tex, v_uv - u_dir * 3.0) * 0.054054;
  s += texture2D(u_tex, v_uv + u_dir * 4.0) * 0.016216;
  s += texture2D(u_tex, v_uv - u_dir * 4.0) * 0.016216;
  gl_FragColor = s;
}`;

const VS_GLASS = `
attribute vec2 a_pos;
uniform vec2 u_center;
uniform vec2 u_size;
uniform vec2 u_res;
uniform float u_pad;
varying vec2 v_localPx;
varying vec2 v_screenUV;

void main() {
  vec2 total = u_size + vec2(u_pad * 2.0);
  v_localPx = a_pos * total;
  vec2 px = u_center + a_pos * total;
  v_screenUV = vec2(px.x / u_res.x, 1.0 - px.y / u_res.y);
  vec2 ndc = (px / u_res) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

const FS_GLASS = `
precision highp float;

uniform sampler2D u_bgTex;
uniform sampler2D u_blurTex;
uniform vec2 u_size;
uniform float u_radius;
uniform vec2 u_res;

uniform float u_refract;
uniform float u_chroma;
uniform float u_edgeHL;
uniform float u_spec;
uniform float u_fresnel;
uniform float u_distort;
uniform float u_alpha;
uniform float u_sat;
uniform float u_tint;
uniform float u_zRadius;
uniform float u_brightness;
uniform float u_shadowAlpha;
uniform float u_shadowSpread;
uniform float u_shadowOffY;
uniform float u_bevelMode;

varying vec2 v_localPx;
varying vec2 v_screenUV;

float rrSDF(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, vec2(0.0))) - r;
}

float bevelHeight(float d, float zR) {
  if (d <= 0.0) return 0.0;
  if (d >= zR) return zR;
  return sqrt(d * (2.0 * zR - d));
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 half_ = u_size * 0.5;
  float r = min(u_radius, min(half_.x, half_.y));
  float sdf = rrSDF(v_localPx, half_, r);

  if (sdf > 0.0) {
    float sdfShadow = rrSDF(v_localPx - vec2(0.0, u_shadowOffY), half_, r);
    float d = max(sdfShadow - 1.0, 0.0);
    float spread = max(u_shadowSpread, 1.0);
    float falloff = 1.0 / (spread * spread);
    float outerShadow = exp(-d * d * falloff) * 0.65;
    float contactShadow = exp(-d * 0.08 / max(spread * 0.04, 0.01)) * 0.35;
    float shadow = (outerShadow + contactShadow) * u_shadowAlpha;
    gl_FragColor = vec4(0.0, 0.0, 0.0, shadow);
    return;
  }

  float mask = 1.0 - smoothstep(-1.5, 0.5, sdf);

  float maxD = min(half_.x, half_.y);
  float inside = -sdf;
  float edge = smoothstep(maxD * 0.35, 0.0, inside);

  float zR = u_zRadius;
  float e = 2.0;
  float dC = inside;
  float dR = -rrSDF(v_localPx + vec2(e, 0.0), half_, r);
  float dL = -rrSDF(v_localPx - vec2(e, 0.0), half_, r);
  float dU = -rrSDF(v_localPx + vec2(0.0, e), half_, r);
  float dD = -rrSDF(v_localPx - vec2(0.0, e), half_, r);
  float hC = bevelHeight(dC, zR);
  float hR = bevelHeight(dR, zR);
  float hL = bevelHeight(dL, zR);
  float hU = bevelHeight(dU, zR);
  float hD = bevelHeight(dD, zR);
  vec2 hGrad = vec2(hR - hL, hU - hD) / (2.0 * e);
  vec3 N = normalize(vec3(-hGrad, 1.0));

  float depth = smoothstep(0.0, zR, inside);

  vec2 pxToUV = vec2(1.0, -1.0) / u_res;
  float ior = 1.5;
  float refrPow = 1.0 - 1.0 / ior;
  float thickness = hC * 2.0;
  float thickNorm = thickness / max(zR * 2.0, 1.0);
  vec2 refrPx;
  if (u_bevelMode < 0.5) {
    vec2 exitRefr = hGrad * refrPow;
    vec2 entryRefr = hGrad * refrPow;
    vec2 throughRefr = entryRefr * thickNorm * 0.5;
    refrPx = (exitRefr + entryRefr + throughRefr) * u_refract * 30.0;
    vec2 centerDir = -v_localPx / max(half_, vec2(1.0));
    refrPx += centerDir * u_refract * 4.0 * depth;
  } else {
    refrPx = -v_localPx * u_refract * depth * 0.35;
  }
  vec2 refr = refrPx * pxToUV;

  vec2 ns = v_localPx * 0.08;
  vec2 absPxToUV = vec2(1.0) / u_res;
  vec2 micro = (vec2(hash(ns), hash(ns + vec2(37.0))) - 0.5) * u_distort * 4.0 * absPxToUV;

  // Chromatic aberration (RGB dispersion stronger along the curved rim)
  float caS = u_chroma * 18.0 * (edge * 0.7 + 0.3) * 2.0;
  vec2 caD = N.xy * caS * pxToUV;
  vec2 base = v_screenUV + refr + micro;

  vec3 sharp = vec3(
    texture2D(u_bgTex,  base + caD).r,
    texture2D(u_bgTex,  base).g,
    texture2D(u_bgTex,  base - caD).b
  );
  vec3 blur = vec3(
    texture2D(u_blurTex, base + caD).r,
    texture2D(u_blurTex, base).g,
    texture2D(u_blurTex, base - caD).b
  );
  float edgeMix = (1.0 - edge * 0.18);
  vec3 col = mix(sharp, blur, edgeMix);

  col *= 1.0 + u_brightness;

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum), col, 1.0 + u_sat);

  col = mix(col, col * vec3(0.92, 0.95, 1.05), u_tint);
  col *= 1.0 + 0.06 * depth;

  float fres = pow(1.0 - abs(N.z), 4.0) * u_fresnel;

  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L1 = normalize(vec3(0.4, 0.7, 1.0));
  vec3 H1 = normalize(L1 + V);
  float sp1 = pow(max(dot(N, H1), 0.0), 90.0);
  vec3 L2 = normalize(vec3(-0.3, -0.5, 1.0));
  vec3 H2 = normalize(L2 + V);
  float sp2 = pow(max(dot(N, H2), 0.0), 50.0) * 0.3;
  vec3 L3 = normalize(vec3(0.1, 0.3, 1.0));
  float spB = pow(max(dot(N, L3), 0.0), 6.0) * 0.1;
  vec3 L4 = normalize(vec3(0.0, 0.9, 0.4));
  vec3 H4 = normalize(L4 + V);
  float sp4 = pow(max(dot(N, H4), 0.0), 120.0) * 0.6;
  float totalSpec = (sp1 + sp2 + spB + sp4) * u_spec;

  float borderWidth = 1.5;
  float innerStroke = smoothstep(-borderWidth - 1.0, -borderWidth, sdf)
                    * (1.0 - smoothstep(-1.0, 0.0, sdf));
  float topBias = 0.5 + 0.5 * (-v_localPx.y / half_.y);
  innerStroke *= (0.4 + 0.6 * topBias);

  float rim = edge * u_edgeHL * 0.22;
  float innerGlow = smoothstep(5.0, 0.0, -sdf) * u_edgeHL * 0.15;
  float envRefl = (N.y * 0.5 + 0.5) * fres * 0.08;

  vec3 fin = col;
  fin += vec3(totalSpec);
  fin += vec3(rim + innerGlow);
  fin += vec3(innerStroke * u_edgeHL * 0.55);
  fin += vec3(envRefl);
  fin = mix(fin, vec3(1.0), fres * 0.2);

  gl_FragColor = vec4(fin, mask * u_alpha);
}`;

// ──────────────────────────────────────────────
// Bounded CORS-safe image cache (prevents WebGL canvas tainting)
// ──────────────────────────────────────────────

type CorsEntry = HTMLImageElement | 'loading' | 'failed';
const corsImageCache = new Map<string, CorsEntry>();
const MAX_CORS_CACHE = 48;

function getCorsSafeImage(img: HTMLImageElement, onReady: () => void): HTMLImageElement | null {
  if (!img.complete || img.naturalWidth === 0) return null;
  const src = img.currentSrc || img.src;
  if (!src) return null;

  // Same-origin or data/blob URLs or already CORS-loaded images can be drawn directly.
  if (
    src.startsWith('data:') ||
    src.startsWith('blob:') ||
    src.startsWith(window.location.origin) ||
    img.crossOrigin === 'anonymous'
  ) {
    return img;
  }

  const cached = corsImageCache.get(src);
  if (cached === 'loading' || cached === 'failed') return null;
  if (cached) return cached;

  if (corsImageCache.size >= MAX_CORS_CACHE) {
    const oldest = corsImageCache.keys().next().value;
    if (oldest !== undefined) corsImageCache.delete(oldest);
  }
  corsImageCache.set(src, 'loading');

  const clone = new Image();
  clone.crossOrigin = 'anonymous';
  clone.referrerPolicy = 'no-referrer';
  clone.decoding = 'async';
  clone.onload = () => {
    corsImageCache.set(src, clone);
    onReady();
  };
  clone.onerror = () => {
    corsImageCache.set(src, 'failed');
  };
  clone.src = src;
  return null;
}

/** Draws an image with CSS `object-fit: cover` and rounded-rect clipping. */
function drawCoverRounded(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  radius: number,
): void {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (nw <= 0 || nh <= 0 || dw <= 0 || dh <= 0) return;

  const srcAspect = nw / nh;
  const dstAspect = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = nw;
  let sh = nh;
  if (srcAspect > dstAspect) {
    sw = nh * dstAspect;
    sx = (nw - sw) * 0.5;
  } else {
    sh = nw / dstAspect;
    sy = (nh - sh) * 0.5;
  }

  ctx.save();
  if (radius > 0.5) {
    const r = Math.min(radius, dw * 0.5, dh * 0.5);
    ctx.beginPath();
    ctx.roundRect(dx, dy, dw, dh, r);
    ctx.clip();
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * Composites only the narrow strip of `#scrollable-page` directly behind the pill
 * into `target` (typically ~708×96 CSS px). Runs in <0.4ms.
 */
export function capturePillBackdrop(
  target: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  pillRect: DOMRect,
  dpr: number,
  onImageReady: () => void,
): void {
  const cssW = pillRect.width + SHADOW_PAD * 2;
  const cssH = pillRect.height + SHADOW_PAD * 2;
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  if (target.width !== w || target.height !== h) {
    target.width = w;
    target.height = h;
  }

  const originX = pillRect.left - SHADOW_PAD;
  const originY = pillRect.top - SHADOW_PAD;
  const right = originX + cssW;
  const bottom = originY + cssH;

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Base page background (respects dark/light theme and album --page-tint).
  const main = document.getElementById('scrollable-page');
  const mainBg = main ? getComputedStyle(main).backgroundColor : '';
  const rootBg = getComputedStyle(document.documentElement).getPropertyValue('--pageBG').trim() || '#1f1f1f';
  const fill = mainBg && mainBg !== 'rgba(0, 0, 0, 0)' && mainBg !== 'transparent' ? mainBg : rootBg;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, cssW, cssH);

  if (!main) {
    ctx.restore();
    return;
  }

  // 2. Subtle tinted shelf / card surfaces intersecting the pill (visible on text-heavy pages).
  const dark = document.documentElement.dataset.theme === 'dark';
  const surfaces = main.querySelectorAll<HTMLElement>('section, [data-track-row]');
  ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)';
  for (let i = 0; i < surfaces.length; i++) {
    const el = surfaces[i]!;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.bottom < originY || r.top > bottom || r.right < originX || r.left > right) continue;
    if (el.tagName === 'SECTION' && r.height > 260) continue;
    ctx.beginPath();
    ctx.roundRect(r.left - originX, r.top - originY, r.width, r.height, 8);
    ctx.fill();
  }

  // 3. Draw every intersecting <img> inside #scrollable-page with CORS safety.
  const imgs = main.getElementsByTagName('img');
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i]!;
    const r = img.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.bottom < originY || r.top > bottom || r.right < originX || r.left > right) continue;
    const safe = getCorsSafeImage(img, onImageReady);
    if (!safe) continue;
    const cs = getComputedStyle(img);
    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
    const opacity = parseFloat(cs.opacity);
    if (opacity < 0.01) continue;
    if (opacity < 0.99) {
      ctx.save();
      ctx.globalAlpha = opacity;
      drawCoverRounded(ctx, safe, r.left - originX, r.top - originY, r.width, r.height, radius);
      ctx.restore();
    } else {
      drawCoverRounded(ctx, safe, r.left - originX, r.top - originY, r.width, r.height, radius);
    }
  }

  ctx.restore();
}

// ──────────────────────────────────────────────
// Direct-to-canvas WebGL Renderer
// ──────────────────────────────────────────────

interface FBO {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

const BLIT_UNIFORMS = ['u_tex', 'u_scale', 'u_offset'] as const;
const BLUR_UNIFORMS = ['u_tex', 'u_dir'] as const;
const GLASS_UNIFORMS = [
  'u_bgTex', 'u_blurTex', 'u_center', 'u_size', 'u_radius',
  'u_res', 'u_pad', 'u_refract', 'u_chroma',
  'u_edgeHL', 'u_spec', 'u_fresnel', 'u_distort', 'u_alpha',
  'u_sat', 'u_tint', 'u_zRadius', 'u_brightness',
  'u_shadowAlpha', 'u_shadowSpread', 'u_shadowOffY', 'u_bevelMode',
] as const;

type UniformMap<K extends string> = Record<K, WebGLUniformLocation | null>;

export class LiquidGlassPillRenderer {
  private readonly gl: WebGLRenderingContext;
  private readonly canvas: HTMLCanvasElement;
  private blitP!: WebGLProgram;
  private blitU!: UniformMap<(typeof BLIT_UNIFORMS)[number]>;
  private blurP!: WebGLProgram;
  private blurU!: UniformMap<(typeof BLUR_UNIFORMS)[number]>;
  private glassP!: WebGLProgram;
  private glassU!: UniformMap<(typeof GLASS_UNIFORMS)[number]>;
  private quadBuf!: WebGLBuffer;
  private panelBuf!: WebGLBuffer;
  private bgTex: WebGLTexture | null = null;
  private bgFbo: FBO | null = null;
  private blurA: FBO | null = null;
  private blurB: FBO | null = null;
  private contextLost = false;
  private readonly onLost: (e: Event) => void;
  private readonly onRestored: () => void;

  constructor(canvas: HTMLCanvasElement, onContextRestored?: () => void) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('LiquidGlass: WebGL not supported');
    this.gl = gl;

    this.initPrograms();
    this.initBuffers();

    this.onLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onRestored = () => {
      this.contextLost = false;
      this.bgTex = null;
      this.bgFbo = null;
      this.blurA = null;
      this.blurB = null;
      this.initPrograms();
      this.initBuffers();
      onContextRestored?.();
    };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  render(backdrop: HTMLCanvasElement, pillWidth: number, pillHeight: number, dpr: number, config: LiquidGlassConfig): void {
    if (this.contextLost) return;
    const gl = this.gl;
    const W = backdrop.width;
    const H = backdrop.height;
    if (W <= 0 || H <= 0) return;

    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }

    this.ensureFBOs(W, H);
    const bgFbo = this.bgFbo!;
    const blurA = this.blurA!;
    const blurB = this.blurB!;

    // Upload backdrop canvas into WebGL texture.
    if (!this.bgTex) this.bgTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, backdrop);
    } catch {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      return;
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    // 1. Blit → bgFbo
    gl.bindFramebuffer(gl.FRAMEBUFFER, bgFbo.fbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.blitP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.uniform1i(this.blitU.u_tex, 0);
    gl.uniform2f(this.blitU.u_scale, 1, 1);
    gl.uniform2f(this.blitU.u_offset, 0, 0);
    this.drawQuad(this.blitP, this.quadBuf);

    // 2. Downsample bgFbo → blurA (half-res)
    const bw = blurA.w;
    const bh = blurA.h;
    gl.bindFramebuffer(gl.FRAMEBUFFER, blurA.fbo);
    gl.viewport(0, 0, bw, bh);
    gl.bindTexture(gl.TEXTURE_2D, bgFbo.tex);
    this.drawQuad(this.blitP, this.quadBuf);

    // 3. Separable 9-tap Gaussian blur passes
    if (config.blurAmount > 0) {
      const spread = config.blurAmount * 2.4;
      gl.useProgram(this.blurP);
      gl.uniform1i(this.blurU.u_tex, 0);
      for (let i = 0; i < BLUR_ITERATIONS; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, blurB.fbo);
        gl.viewport(0, 0, bw, bh);
        gl.bindTexture(gl.TEXTURE_2D, blurA.tex);
        gl.uniform2f(this.blurU.u_dir, spread / bw, 0);
        this.drawQuad(this.blurP, this.quadBuf);

        gl.bindFramebuffer(gl.FRAMEBUFFER, blurA.fbo);
        gl.bindTexture(gl.TEXTURE_2D, blurB.tex);
        gl.uniform2f(this.blurU.u_dir, 0, spread / bh);
        this.drawQuad(this.blurP, this.quadBuf);
      }
    }

    // 4. Composite liquid glass directly to the visible pill canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.glassP);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, bgFbo.tex);
    gl.uniform1i(this.glassU.u_bgTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, blurA.tex);
    gl.uniform1i(this.glassU.u_blurTex, 1);

    gl.uniform2f(this.glassU.u_res, W, H);
    gl.uniform2f(this.glassU.u_center, W * 0.5, H * 0.5);
    gl.uniform2f(this.glassU.u_size, pillWidth * dpr, pillHeight * dpr);
    gl.uniform1f(this.glassU.u_radius, config.cornerRadius * dpr);
    gl.uniform1f(this.glassU.u_pad, SHADOW_PAD * dpr);
    gl.uniform1f(this.glassU.u_refract, config.refraction);
    gl.uniform1f(this.glassU.u_chroma, config.chromAberration);
    gl.uniform1f(this.glassU.u_edgeHL, config.edgeHighlight);
    gl.uniform1f(this.glassU.u_spec, config.specular);
    gl.uniform1f(this.glassU.u_fresnel, config.fresnel);
    gl.uniform1f(this.glassU.u_distort, config.distortion);
    gl.uniform1f(this.glassU.u_alpha, config.opacity);
    gl.uniform1f(this.glassU.u_sat, config.saturation);
    gl.uniform1f(this.glassU.u_tint, config.tintStrength);
    gl.uniform1f(this.glassU.u_zRadius, config.zRadius * dpr);
    gl.uniform1f(this.glassU.u_brightness, config.brightness);
    gl.uniform1f(this.glassU.u_shadowAlpha, config.shadowOpacity);
    gl.uniform1f(this.glassU.u_shadowSpread, config.shadowSpread * dpr);
    gl.uniform1f(this.glassU.u_shadowOffY, config.shadowOffsetY * dpr);
    gl.uniform1f(this.glassU.u_bevelMode, config.bevelMode);

    this.drawQuad(this.glassP, this.panelBuf);
    gl.disable(gl.BLEND);
  }

  destroy(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    if (!this.contextLost) {
      const gl = this.gl;
      this.freeFBO(this.bgFbo);
      this.freeFBO(this.blurA);
      this.freeFBO(this.blurB);
      if (this.bgTex) gl.deleteTexture(this.bgTex);
      gl.deleteBuffer(this.quadBuf);
      gl.deleteBuffer(this.panelBuf);
      gl.deleteProgram(this.blitP);
      gl.deleteProgram(this.blurP);
      gl.deleteProgram(this.glassP);
    }
  }

  private ensureFBOs(w: number, h: number): void {
    if (this.bgFbo && this.bgFbo.w === w && this.bgFbo.h === h) return;
    this.freeFBO(this.bgFbo);
    this.freeFBO(this.blurA);
    this.freeFBO(this.blurB);
    const bw = Math.max(1, Math.round(w * 0.5));
    const bh = Math.max(1, Math.round(h * 0.5));
    this.bgFbo = this.makeFBO(w, h);
    this.blurA = this.makeFBO(bw, bh);
    this.blurB = this.makeFBO(bw, bh);
  }

  private makeFBO(w: number, h: number): FBO {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }

  private freeFBO(fbo: FBO | null): void {
    if (!fbo) return;
    this.gl.deleteFramebuffer(fbo.fbo);
    this.gl.deleteTexture(fbo.tex);
  }

  private initPrograms(): void {
    this.blitP = this.link(VS_QUAD, FS_BLIT);
    this.blitU = this.uloc(this.blitP, BLIT_UNIFORMS);

    this.blurP = this.link(VS_QUAD, FS_BLUR);
    this.blurU = this.uloc(this.blurP, BLUR_UNIFORMS);

    this.glassP = this.link(VS_GLASS, FS_GLASS);
    this.glassU = this.uloc(this.glassP, GLASS_UNIFORMS);
  }

  private initBuffers(): void {
    const gl = this.gl;
    this.quadBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    this.panelBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.panelBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  }

  private compile(src: string, type: number): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      throw new Error(`LiquidGlass shader compile error: ${log}`);
    }
    return shader;
  }

  private link(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, this.compile(vsSrc, gl.VERTEX_SHADER));
    gl.attachShader(prog, this.compile(fsSrc, gl.FRAGMENT_SHADER));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`LiquidGlass link error: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
  }

  private uloc<K extends string>(prog: WebGLProgram, names: readonly K[]): UniformMap<K> {
    const map = {} as UniformMap<K>;
    for (const name of names) map[name] = this.gl.getUniformLocation(prog, name);
    return map;
  }

  private drawQuad(prog: WebGLProgram, buf: WebGLBuffer): void {
    const gl = this.gl;
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
