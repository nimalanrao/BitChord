import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  cachedBackdropTrio,
  cachedMeshPalette,
  FALLBACK_TRIO,
  loadBackdropTrio,
  trioFromCells,
  trioFromVideo,
  type BackdropTrio,
  type Vec3,
} from '@/lib/meshPalette';
import { useBackdropDev, type BackdropParams } from '@/state/backdropDev';

const MAX_BACKING_DIM = 1440;

const reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      reducedMotion?.addEventListener('change', onChange);
      return () => reducedMotion?.removeEventListener('change', onChange);
    },
    () => reducedMotion?.matches ?? false,
  );
}

function cssRgb([r, g, b]: Vec3, a: number): string {
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${a})`;
}

/** Static multi-stop CSS gradient matching the Apple TV trio while the pill expands. */
function cssBaseGradient(trio: BackdropTrio): string {
  return [
    `radial-gradient(circle at 22% 28%, ${cssRgb(trio.prim, 0.9)} 0%, transparent 68%)`,
    `radial-gradient(circle at 78% 72%, ${cssRgb(trio.acc, 0.68)} 0%, transparent 64%)`,
    `linear-gradient(${cssRgb(trio.deep, 1)}, ${cssRgb(trio.deep, 1)})`,
  ].join(', ');
}

function lerpVec3(cur: Vec3, dst: Vec3, k: number): Vec3 {
  return [cur[0] + (dst[0] - cur[0]) * k, cur[1] + (dst[1] - cur[1]) * k, cur[2] + (dst[2] - cur[2]) * k];
}

function trioDist(a: BackdropTrio, b: BackdropTrio): number {
  let max = 0;
  for (let i = 0; i < 3; i++) {
    max = Math.max(
      max,
      Math.abs(a.deep[i]! - b.deep[i]!),
      Math.abs(a.prim[i]! - b.prim[i]!),
      Math.abs(a.acc[i]! - b.acc[i]!),
    );
  }
  return max;
}

const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uPrim;
uniform vec3 uAcc;
uniform vec4 uOrbit;
uniform vec2 uRot;
uniform vec2 uGrain;
uniform vec4 uColorCtrl; // brightness, saturation, contrast, maxLuma
uniform vec4 uLineCtrl;  // intensity, sharpness, bend, freq
uniform vec4 uPoolCtrl;  // poolBlur, poolStrength, accentStrength, vignette
uniform vec4 uNoiseCtrl; // noiseAmount, lineCount, 0, 0

vec2 rotVec(vec2 cs, vec2 v) {
  return vec2(cs.x * v.x - cs.y * v.y, cs.y * v.x + cs.x * v.y);
}

// Uncorrelated 2D hash returning triangular-distributed noise in [-1, 1], zero striping.
float grainNoise(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  vec2 r = fract((q.xx + q.yz) * q.zy);
  return r.x - r.y;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  uv.y = 1.0 - uv.y;
  float aspect = clamp(uRes.x / max(uRes.y, 1.0), 0.7, 2.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float t = uTime;
  float poolK = uPoolCtrl.x;

  // Massive, heavily blurred Apple TV-style ambient colour pools drifting slowly.
  vec2 d1 = p - uOrbit.xy;
  vec2 d2 = p - uOrbit.zw;
  vec2 d3 = p + uOrbit.xy * 0.65;
  float pool1 = exp(-dot(d1, d1) * poolK);
  float pool2 = exp(-dot(d2, d2) * (poolK * 1.25));
  float pool3 = exp(-dot(d3, d3) * (poolK * 0.85));

  vec3 color = uDeep;
  color = mix(color, uPrim, clamp((pool1 * 0.78 + pool3 * 0.34) * uPoolCtrl.y, 0.0, 0.94));
  color = mix(color, uAcc, clamp(pool2 * 0.62 * uPoolCtrl.z, 0.0, 0.78));

  // Curved luminous ribbon(s) arching smoothly across the frame (1 by default).
  float lineIntensity = uLineCtrl.x;
  if (lineIntensity > 0.001) {
    vec2 rp = rotVec(uRot, p);
    float sharp = uLineCtrl.y;
    float bend = uLineCtrl.z;
    float freq = uLineCtrl.w;
    float lineCount = uNoiseCtrl.y;
    vec3 lineTint = mix(uPrim, uAcc, 0.72);

    float c1 = bend * sin(rp.x * freq + t * 0.085) + bend * 0.36 * cos(rp.x * (freq * 0.6) - t * 0.06);
    float dist1 = rp.y - c1;
    float halo = exp(-dist1 * dist1 * (sharp * 0.36));
    float core = exp(-dist1 * dist1 * sharp);

    if (lineCount >= 1.5) {
      float c2 = bend * 0.9 * cos(rp.x * (freq * 0.85) - t * 0.07 + 1.2) - 0.24;
      float dist2 = rp.y - c2;
      halo = max(halo, exp(-dist2 * dist2 * (sharp * 0.42)) * 0.8);
      core = max(core, exp(-dist2 * dist2 * (sharp * 1.15)) * 0.85);
    }
    if (lineCount >= 2.5) {
      float c3 = bend * 0.85 * sin(rp.x * (freq * 1.1) + t * 0.065 + 2.4) + 0.24;
      float dist3 = rp.y - c3;
      halo = max(halo, exp(-dist3 * dist3 * (sharp * 0.45)) * 0.72);
      core = max(core, exp(-dist3 * dist3 * (sharp * 1.2)) * 0.75);
    }

    color = mix(color, lineTint, clamp(halo * lineIntensity * 0.9, 0.0, 0.78));
    color += lineTint * (core * lineIntensity * 0.68);
  }

  // Live brightness, saturation, contrast, and soft luminance ceiling.
  color *= uColorCtrl.x;
  float satLuma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(satLuma), color, uColorCtrl.y);
  color = clamp(color, 0.0, 1.0);
  color = mix(color, color * color * (3.0 - 2.0 * color), uColorCtrl.z);

  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float maxL = uColorCtrl.w;
  if (luma > maxL) {
    float target = maxL + (luma - maxL) * 0.35;
    color *= target / luma;
  }

  // Gentle Apple TV vignette for depth.
  float vig = 1.0 - uPoolCtrl.w * dot(uv - 0.5, uv - 0.5) * 2.2;
  color *= clamp(vig, 0.55, 1.0);

  // Organic randomized film grain (breaks up 8-bit gradient banding).
  float noiseAmt = uNoiseCtrl.x;
  if (noiseAmt > 0.0005) {
    float l2 = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color += grainNoise(gl_FragCoord.xy + uGrain) * noiseAmt * (0.72 + 0.56 * l2);
  }

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

interface ShaderRenderer {
  draw: (seconds: number, trio: BackdropTrio, params: BackdropParams) => void;
  resize: (width: number, height: number, resScale: number) => void;
  dispose: () => void;
}

function webglRenderer(canvas: HTMLCanvasElement): ShaderRenderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const compile = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vertex || !fragment) return null;

  const program = gl.createProgram()!;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, 'uRes');
  const uTime = gl.getUniformLocation(program, 'uTime');
  const uDeep = gl.getUniformLocation(program, 'uDeep');
  const uPrim = gl.getUniformLocation(program, 'uPrim');
  const uAcc = gl.getUniformLocation(program, 'uAcc');
  const uOrbit = gl.getUniformLocation(program, 'uOrbit');
  const uRot = gl.getUniformLocation(program, 'uRot');
  const uGrain = gl.getUniformLocation(program, 'uGrain');
  const uColorCtrl = gl.getUniformLocation(program, 'uColorCtrl');
  const uLineCtrl = gl.getUniformLocation(program, 'uLineCtrl');
  const uPoolCtrl = gl.getUniformLocation(program, 'uPoolCtrl');
  const uNoiseCtrl = gl.getUniformLocation(program, 'uNoiseCtrl');

  let width = 1280;
  let height = 720;
  let grainStep = -1;
  let grainX = Math.random() * 100;
  let grainY = Math.random() * 100;

  const resize = (cssW: number, cssH: number, resScale: number) => {
    const cap = MAX_BACKING_DIM / Math.max(cssW, cssH, MAX_BACKING_DIM);
    const scale = Math.min(window.devicePixelRatio || 1, 1) * cap * Math.max(0.25, Math.min(1, resScale));
    width = Math.max(1, Math.round(cssW * scale));
    height = Math.max(1, Math.round(cssH * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
  };
  resize(
    canvas.clientWidth || window.innerWidth,
    canvas.clientHeight || window.innerHeight,
    useBackdropDev.getState().params.resScale,
  );

  return {
    draw(seconds, trio, params) {
      const baseAngle = (params.lineAngle * Math.PI) / 180;
      const angle = baseAngle + 0.14 * Math.sin(seconds * 0.032);
      if (params.randomizeNoise && params.noiseFps > 0) {
        const step = Math.floor(seconds * params.noiseFps);
        if (step !== grainStep) {
          grainStep = step;
          grainX = Math.random() * 100;
          grainY = Math.random() * 100;
        }
      }

      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, seconds);
      gl.uniform3f(uDeep, trio.deep[0], trio.deep[1], trio.deep[2]);
      gl.uniform3f(uPrim, trio.prim[0], trio.prim[1], trio.prim[2]);
      gl.uniform3f(uAcc, trio.acc[0], trio.acc[1], trio.acc[2]);
      gl.uniform4f(
        uOrbit,
        -0.42 + 0.18 * Math.sin(seconds * 0.036),
        -0.18 + 0.14 * Math.cos(seconds * 0.028),
        0.44 + 0.16 * Math.cos(seconds * 0.031),
        0.16 + 0.15 * Math.sin(seconds * 0.025),
      );
      gl.uniform2f(uRot, Math.cos(angle), Math.sin(angle));
      gl.uniform2f(uGrain, grainX, grainY);
      gl.uniform4f(uColorCtrl, params.brightness, params.saturation, params.contrast, params.maxLuma);
      gl.uniform4f(
        uLineCtrl,
        params.showLine ? params.lineIntensity : 0,
        params.lineBlur,
        params.lineBend,
        params.lineFreq,
      );
      gl.uniform4f(uPoolCtrl, params.poolBlur, params.poolStrength, params.accentStrength, params.vignette);
      gl.uniform4f(uNoiseCtrl, params.noiseAmount, params.lineCount, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    resize,
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    },
  };
}

interface SharedShader {
  canvas: HTMLCanvasElement;
  renderer: ShaderRenderer;
  seconds: number;
  lastWidth: number;
  lastHeight: number;
  lastResScale: number;
}

/** Kept alive across mounts so the shader only compiles once per tab. */
let shared: SharedShader | null = null;

function ensureSharedShader(): SharedShader | null {
  if (shared) return shared;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'absolute inset-0 size-full';
  const w = Math.max(1, window.innerWidth || 1280);
  const h = Math.max(1, window.innerHeight || 720);
  const resScale = useBackdropDev.getState().params.resScale;
  const renderer = webglRenderer(canvas);
  if (!renderer) return null;
  renderer.resize(w, h, resScale);
  shared = { canvas, renderer, seconds: 0, lastWidth: w, lastHeight: h, lastResScale: resScale };
  return shared;
}

/** Pre-compiles the shader and caches the reduced cover trio on idle before the player opens. */
export function warmMeshBackdrop(artworkUrl?: string | null): void {
  const run = () => {
    ensureSharedShader();
    const threshold = useBackdropDev.getState().params.pastelThreshold;
    if (artworkUrl) void loadBackdropTrio(artworkUrl, threshold).catch(() => undefined);
  };
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(run, { timeout: 600 });
  } else {
    setTimeout(run, 120);
  }
}

function initialTrioFor(artworkUrl: string | null, threshold: number): BackdropTrio {
  return cachedBackdropTrio(artworkUrl, threshold) ?? trioFromCells(cachedMeshPalette(artworkUrl));
}

/**
 * The full-screen player's background: a lightweight CSS gradient while the
 * pill expands, then a slow, deeply blurred Apple TV-style WebGL backdrop that
 * tracks either the static cover or the live moving Canvas video, tunable via DevMenu.
 */
export function MeshBackdrop({
  artworkUrl,
  motionVideo = null,
  playing,
  active = true,
  paused = false,
}: {
  artworkUrl: string | null;
  /** Playing Motion Artwork (Canvas) video element to sample live colours from. */
  motionVideo?: HTMLVideoElement | null;
  playing: boolean;
  /** Activates the WebGL shader and fades it in (defer until after expand settles). */
  active?: boolean;
  paused?: boolean;
}) {
  const shaderHostRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const animate = active && playing && !still && !paused;
  const animateRef = useRef(animate);
  animateRef.current = animate;

  const motionVideoRef = useRef<HTMLVideoElement | null>(motionVideo);
  motionVideoRef.current = motionVideo;

  const pastelThreshold = useBackdropDev((s) => s.params.pastelThreshold);
  const [cssTrio, setCssTrio] = useState<BackdropTrio>(() => initialTrioFor(artworkUrl, pastelThreshold));
  const [generation, setGeneration] = useState(0);
  const [shaderVisible, setShaderVisible] = useState(false);

  const initialTrio = initialTrioFor(artworkUrl, pastelThreshold);
  const state = useRef<{
    current: BackdropTrio;
    target: BackdropTrio;
    cover: BackdropTrio;
    source: 'cover' | 'canvas';
    hasTrack: boolean;
    wake: () => void;
    dirty: boolean;
  }>({
    current: initialTrio,
    target: initialTrio,
    cover: initialTrio,
    source: 'cover',
    hasTrack: cachedBackdropTrio(artworkUrl, pastelThreshold) !== null,
    wake: () => {},
    dirty: false,
  });

  // Extract the reduced, properly saturated Apple TV trio for the static cover.
  useEffect(() => {
    if (!artworkUrl) {
      setCssTrio(FALLBACK_TRIO);
      state.current.cover = FALLBACK_TRIO;
      state.current.target = FALLBACK_TRIO;
      state.current.source = 'cover';
      useBackdropDev.getState().setLiveStatus(FALLBACK_TRIO, 'cover');
      state.current.wake();
      return;
    }
    let live = true;
    const apply = (next: BackdropTrio) => {
      if (!live) return;
      setCssTrio(next);
      const s = state.current;
      s.cover = next;
      if (!s.hasTrack) {
        s.current = next;
        s.hasTrack = true;
      }
      if (s.source !== 'canvas' || !motionVideoRef.current || !useBackdropDev.getState().params.followCanvas) {
        s.target = next;
        s.source = 'cover';
        useBackdropDev.getState().setLiveStatus(next, 'cover');
      }
      s.dirty = true;
      s.wake();
    };
    const cached = cachedBackdropTrio(artworkUrl, pastelThreshold);
    if (cached) {
      apply(cached);
    } else {
      void loadBackdropTrio(artworkUrl, pastelThreshold)
        .then(apply)
        .catch(() => {
          if (live) apply(trioFromCells(cachedMeshPalette(artworkUrl)));
        });
    }
    return () => {
      live = false;
    };
  }, [artworkUrl, pastelThreshold]);

  // Wake immediately when a Canvas video attaches/detaches or playback resumes.
  useEffect(() => {
    if (!motionVideo) {
      const s = state.current;
      if (s.source === 'canvas') {
        s.source = 'cover';
        s.target = s.cover;
        useBackdropDev.getState().setLiveStatus(s.cover, 'cover');
      }
    }
    state.current.dirty = true;
    state.current.wake();
  }, [animate, motionVideo]);

  // Attach and fade in the WebGL shader only once `active` becomes true (after expand settles).
  useLayoutEffect(() => {
    if (!active) {
      setShaderVisible(false);
      return;
    }
    const host = shaderHostRef.current;
    if (!host) return;
    const gpu = ensureSharedShader();
    if (!gpu) return;
    if (gpu.canvas.parentElement !== host) host.append(gpu.canvas);

    const scratch = document.createElement('canvas');
    const syncSize = (w: number, h: number, resScale: number) => {
      if (w <= 0 || h <= 0) return;
      if (w === gpu.lastWidth && h === gpu.lastHeight && resScale === gpu.lastResScale) return;
      gpu.renderer.resize(w, h, resScale);
      gpu.lastWidth = w;
      gpu.lastHeight = h;
      gpu.lastResScale = resScale;
    };

    const s = state.current;
    const initParams = useBackdropDev.getState().params;
    syncSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight, initParams.resScale);
    gpu.renderer.draw(gpu.seconds, s.current, initParams);

    let revealRaf = requestAnimationFrame(() => setShaderVisible(true));
    let frame = 0;
    let last = performance.now();
    let drawn = -Infinity;
    let lastSample = -Infinity;

    const tick = (now: number) => {
      frame = 0;
      if (document.hidden) return;
      const params = useBackdropDev.getState().params;
      const running = animateRef.current;
      const dt = Math.min(now - last, 100) / 1000;
      last = now;
      if (running) gpu.seconds += dt * params.speed;

      // Sample live moving album cover (Canvas video) colour when available & enabled.
      const vid = motionVideoRef.current;
      if (params.followCanvas && vid && vid.readyState >= 2 && vid.videoWidth > 0) {
        if (now - lastSample >= params.canvasSampleMs) {
          lastSample = now;
          const sampled = trioFromVideo(vid, scratch, params.pastelThreshold);
          if (sampled) {
            s.target = sampled;
            s.source = 'canvas';
            useBackdropDev.getState().setLiveStatus(sampled, 'canvas');
          }
        }
      } else if (s.source === 'canvas') {
        s.source = 'cover';
        s.target = s.cover;
        useBackdropDev.getState().setLiveStatus(s.cover, 'cover');
      }

      // Smooth exponential colour glide between static covers or live Canvas frames.
      const dist = trioDist(s.current, s.target);
      if (dist > 0.0015) {
        const k = Math.min(1, 1 - Math.exp(-Math.max(dt, 0.016) * params.colorSmooth));
        s.current = {
          deep: lerpVec3(s.current.deep, s.target.deep, k),
          prim: lerpVec3(s.current.prim, s.target.prim, k),
          acc: lerpVec3(s.current.acc, s.target.acc, k),
        };
      } else if (dist > 0) {
        s.current = s.target;
      }

      const frameMs = 1000 / Math.max(10, params.fpsCap);
      const needsMore = running || dist > 0.0015 || (params.followCanvas && !!vid && running);
      if (s.dirty || now - drawn >= frameMs - 1) {
        s.dirty = false;
        drawn = now;
        syncSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight, params.resScale);
        gpu.renderer.draw(gpu.seconds, s.current, params);
      }
      if (needsMore) frame = requestAnimationFrame(tick);
    };

    s.wake = () => {
      if (!frame && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    // React immediately to any DevMenu slider or toggle change without re-rendering React.
    const unsubDev = useBackdropDev.subscribe((next, prev) => {
      if (next.params !== prev.params) {
        if (!next.params.followCanvas && s.source === 'canvas') {
          s.source = 'cover';
          s.target = s.cover;
          useBackdropDev.getState().setLiveStatus(s.cover, 'cover');
        }
        s.dirty = true;
        s.wake();
      }
    });

    const onVisibility = () => {
      if (!document.hidden && (animateRef.current || trioDist(s.current, s.target) > 0.0015)) s.wake();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const resized = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box || box.width <= 0 || box.height <= 0) return;
      const params = useBackdropDev.getState().params;
      syncSize(Math.round(box.width), Math.round(box.height), params.resScale);
      gpu.renderer.draw(gpu.seconds, s.current, params);
    });
    resized.observe(host);

    const lost = (e: Event) => {
      e.preventDefault();
      if (shared === gpu) {
        gpu.renderer.dispose();
        shared = null;
      }
      setGeneration((g) => g + 1);
    };
    gpu.canvas.addEventListener('webglcontextlost', lost);
    s.wake();

    return () => {
      cancelAnimationFrame(revealRaf);
      cancelAnimationFrame(frame);
      unsubDev();
      document.removeEventListener('visibilitychange', onVisibility);
      resized.disconnect();
      gpu.canvas.removeEventListener('webglcontextlost', lost);
      if (gpu.canvas.parentElement === host) gpu.canvas.remove();
      s.wake = () => {};
    };
  }, [active, generation]);

  return (
    <div
      className="absolute inset-0 -z-1 overflow-hidden bg-[#18181f]"
      style={{ background: cssBaseGradient(cssTrio) }}
      aria-hidden="true"
    >
      <div
        ref={shaderHostRef}
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${shaderVisible ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
